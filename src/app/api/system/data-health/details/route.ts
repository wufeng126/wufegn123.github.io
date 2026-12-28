import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requirePermission } from '@/lib/api-auth';
import { apiServerError, apiSuccess, getErrorMessage } from '@/lib/api-utils';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { normalizeSalaryMonth } from '@/lib/salary-payment-rules';
import {
  isStandaloneSalaryPaymentType,
  isTeamSettlementSalary,
  reconcileSalaryPayments,
  salaryDimensionKey,
  type SalaryPaymentRowLike,
  type SalaryRowLike,
} from '@/lib/salary-reconciliation';
import { getWorkerProjectRelations } from '@/lib/worker-project-access';

/**
 * GET /api/system/data-health/details?type=...
 * 数据健康检查的明细下钻：把问题行取出来，供人工确认或一键修复。
 *
 * 支持的类型：
 * - salary-dup / salary-orphan / salary-zero / salary-status（可一键修复）
 * - salary-mismatch：工资单项目 vs 工人花名册/调动归属 对不上（手工/导入的工资单）
 * - salary-unlinked：非预支/借支类、未挂工资单且找不到同工人同项目同月工资单的发放
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission(request, 'system:manage');
    if (!auth.ok) return auth.response;

    const type = new URL(request.url).searchParams.get('type') || '';
    const client = getSupabaseClient();

    const salaries = await fetchAllRows<Record<string, unknown>>((from, to) =>
      client
        .from('worker_salaries')
        .select('id, worker_id, project_id, year_month, gross_pay, net_pay, payment_status, source, created_at')
        .order('id', { ascending: true })
        .range(from, to));

    const workerNameMap = new Map<number, string>();
    const workerProjectIdMap = new Map<number, number>();
    /** 按 id 批量补工人姓名（分页取全量，避免 1000 行截断） */
    const ensureWorkerInfo = async (ids: number[]) => {
      const missing = Array.from(new Set(ids.filter((id) => id > 0 && !workerNameMap.has(id))));
      for (let i = 0; i < missing.length; i += 200) {
        const chunk = missing.slice(i, i + 200);
        const rows = await fetchAllRows<{ id?: unknown; name?: unknown; project_id?: unknown }>((from, to) =>
          client.from('workers').select('id, name, project_id').in('id', chunk).order('id').range(from, to));
        rows.forEach((row) => {
          const id = Number(row.id);
          workerNameMap.set(id, String(row.name || ''));
          workerProjectIdMap.set(id, Number(row.project_id) || 0);
        });
      }
    };
    const projectNameMap = new Map<number, string>();
    /** 按 id 批量补项目名 */
    const ensureProjectNames = async (ids: number[]) => {
      const missing = Array.from(new Set(ids.filter((id) => id > 0 && !projectNameMap.has(id))));
      for (let i = 0; i < missing.length; i += 200) {
        const chunk = missing.slice(i, i + 200);
        const rows = await fetchAllRows<{ id?: unknown; name?: unknown }>((from, to) =>
          client.from('projects').select('id, name').in('id', chunk).order('id').range(from, to));
        rows.forEach((row) => projectNameMap.set(Number(row.id), String(row.name || '')));
      }
    };

    await ensureWorkerInfo(salaries.map((row) => Number(row.worker_id)).filter(Boolean));
    await ensureProjectNames([
      ...salaries.map((row) => Number(row.project_id)).filter(Boolean),
      ...Array.from(workerProjectIdMap.values()),
    ]);

    let validProjectIds: Set<number> | null = null;
    const getValidProjectIds = async () => {
      if (validProjectIds) return validProjectIds;
      const rows = await fetchAllRows<{ id?: unknown }>((from, to) =>
        client.from('projects').select('id').order('id').range(from, to));
      validProjectIds = new Set(rows.map((row) => Number(row.id)));
      return validProjectIds;
    };

    if (type === 'salary-dup') {
      const groups = new Map<string, Array<Record<string, unknown>>>();
      salaries.forEach((row) => {
        const key = `${Number(row.worker_id)}|${Number(row.project_id)}|${normalizeSalaryMonth(row.year_month)}`;
        const list = groups.get(key) || [];
        list.push(row);
        groups.set(key, list);
      });
      const duplicates = Array.from(groups.entries())
        .filter(([, rows]) => rows.length > 1)
        .map(([key, rows]) => ({
          key,
          workerName: workerNameMap.get(Number(rows[0].worker_id)) || `工人#${rows[0].worker_id}`,
          projectName: projectNameMap.get(Number(rows[0].project_id)) || (rows[0].project_id ? `项目#${rows[0].project_id}` : '未分配项目'),
          yearMonth: String(rows[0].year_month || ''),
          rows: rows.map((row) => ({
            id: Number(row.id),
            grossPay: Number(row.gross_pay || 0),
            netPay: Number(row.net_pay || 0),
            paymentStatus: String(row.payment_status || ''),
            source: String(row.source || ''),
            createdAt: String(row.created_at || ''),
          })),
        }));
      return apiSuccess({ type, groups: duplicates, totalRows: duplicates.reduce((sum, g) => sum + g.rows.length, 0) });
    }

    if (type === 'salary-orphan') {
      const ids = await getValidProjectIds();
      const rows = salaries
        .filter((row) => {
          const pid = Number(row.project_id) || 0;
          return !pid || !ids.has(pid);
        })
        .map((row) => ({
          id: Number(row.id),
          workerName: workerNameMap.get(Number(row.worker_id)) || `工人#${row.worker_id}`,
          workerId: Number(row.worker_id),
          projectId: Number(row.project_id) || 0,
          yearMonth: String(row.year_month || ''),
          grossPay: Number(row.gross_pay || 0),
          netPay: Number(row.net_pay || 0),
          paymentStatus: String(row.payment_status || ''),
        }));
      return apiSuccess({ type, rows });
    }

    if (type === 'salary-zero') {
      const rows = salaries
        .filter((row) => Number(row.net_pay || 0) <= 0)
        .map((row) => ({
          id: Number(row.id),
          workerName: workerNameMap.get(Number(row.worker_id)) || `工人#${row.worker_id}`,
          projectName: projectNameMap.get(Number(row.project_id)) || (row.project_id ? `项目#${row.project_id}` : '未分配项目'),
          yearMonth: String(row.year_month || ''),
          grossPay: Number(row.gross_pay || 0),
          netPay: Number(row.net_pay || 0),
          paymentStatus: String(row.payment_status || ''),
        }));
      return apiSuccess({ type, rows });
    }

    if (type === 'salary-status') {
      const payments = await fetchAllRows<SalaryPaymentRowLike>((from, to) =>
        client
          .from('salary_payments')
          .select('id, salary_id, worker_id, project_id, year_month, payment_amount')
          .order('id')
          .range(from, to));
      const reconciliation = reconcileSalaryPayments(salaries as unknown as SalaryRowLike[], payments);
      const rows = salaries.flatMap((row) => {
        const calculated = reconciliation.get(Number(row.id));
        if (!calculated) return [];
        const stored = String(row.payment_status || '').trim().toLowerCase();
        if (stored === calculated.status) return [];
        return [{
          id: Number(row.id),
          workerName: workerNameMap.get(Number(row.worker_id)) || `工人#${row.worker_id}`,
          projectName: projectNameMap.get(Number(row.project_id)) || (row.project_id ? `项目#${row.project_id}` : '未分配项目'),
          yearMonth: String(row.year_month || ''),
          grossPay: Number(row.gross_pay || 0),
          netPay: Number(row.net_pay || 0),
          paymentStatus: `${stored || '空'} → ${calculated.status}（已发 ¥${calculated.paidAmount.toFixed(2)}）`,
        }];
      });
      return apiSuccess({ type, rows });
    }

    // 工资单所属项目与工人花名册归属（含调动记录）对不上。
    // 口径与 /api/system/data-health 的 salary-worker-project-mismatch 检查完全一致：
    // 班组结算分账（source='team_settlement'）按班组项目挂账属正常，不计入；空项目由 orphan 检查负责。
    if (type === 'salary-mismatch') {
      const workerIds = Array.from(new Set(salaries.map((row) => Number(row.worker_id)).filter((id) => id > 0)));
      const relations = await getWorkerProjectRelations(client, workerIds);
      const rows = salaries
        .filter((row) => {
          const pid = Number(row.project_id) || 0;
          if (!pid || pid <= 0) return false;
          if (isTeamSettlementSalary(row)) return false;
          return !relations.get(Number(row.worker_id))?.has(pid);
        })
        .map((row) => {
          const pid = Number(row.project_id) || 0;
          const currentPid = Number(workerProjectIdMap.get(Number(row.worker_id))) || 0;
          const source = String(row.source || '');
          return {
            id: Number(row.id),
            workerName: workerNameMap.get(Number(row.worker_id)) || `工人#${row.worker_id}`,
            projectId: pid,
            projectName: projectNameMap.get(pid) || `项目#${pid}`,
            workerProjectName: currentPid
              ? (projectNameMap.get(currentPid) || `项目#${currentPid}`)
              : '未分配项目',
            yearMonth: String(row.year_month || ''),
            grossPay: Number(row.gross_pay || 0),
            netPay: Number(row.net_pay || 0),
            paymentStatus: String(row.payment_status || ''),
            source: source === 'team_settlement' ? '班组结算分账' : (source || '手工/导入'),
          };
        });
      return apiSuccess({ type, rows, totalRows: rows.length });
    }

    // 未挂工资单的发放：预支/借支/其他三类不需要工资单；其余类型应能按「工人+项目+同月」找到工资单。
    // 这里列出的是既没挂工资单、又找不到对应工资单的发放（与体检 warning 口径一致）。
    if (type === 'salary-unlinked') {
      const salaryKeyCount = new Map<string, number>();
      salaries.forEach((row) => {
        const key = salaryDimensionKey(row as { worker_id?: unknown; project_id?: unknown; year_month?: unknown });
        salaryKeyCount.set(key, (salaryKeyCount.get(key) ?? 0) + 1);
      });
      const payments = await fetchAllRows<Record<string, unknown>>((from, to) =>
        client
          .from('salary_payments')
          .select('id, salary_id, worker_id, project_id, year_month, payment_amount, payment_type, payment_date, remark')
          .order('id')
          .range(from, to));
      const unmatched = payments.filter((payment) => {
        if (Number(payment.salary_id)) return false;
        if (isStandaloneSalaryPaymentType(payment.payment_type)) return false;
        return (salaryKeyCount.get(salaryDimensionKey(payment)) ?? 0) === 0;
      });
      await ensureWorkerInfo(unmatched.map((payment) => Number(payment.worker_id)).filter(Boolean));
      await ensureProjectNames(unmatched.map((payment) => Number(payment.project_id)).filter(Boolean));
      const rows = unmatched.map((payment) => ({
        id: Number(payment.id),
        workerName: workerNameMap.get(Number(payment.worker_id)) || `工人#${payment.worker_id}`,
        projectId: Number(payment.project_id) || 0,
        projectName: projectNameMap.get(Number(payment.project_id))
          || (payment.project_id ? `项目#${payment.project_id}` : '未分配项目'),
        yearMonth: String(payment.year_month || ''),
        paymentAmount: Number(payment.payment_amount || 0),
        paymentType: String(payment.payment_type || ''),
        paymentDate: String(payment.payment_date || ''),
        remark: String(payment.remark || ''),
      }));
      return apiSuccess({ type, rows, totalRows: rows.length });
    }

    return apiSuccess({ type, rows: [] });
  } catch (error: unknown) {
    return apiServerError(getErrorMessage(error, '查询数据问题明细失败'));
  }
}
