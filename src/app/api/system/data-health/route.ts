import { NextRequest } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requirePermission } from '@/lib/api-auth';
import { apiServerError, apiSuccess, getErrorMessage } from '@/lib/api-utils';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { isReviewedStatus, isEffectiveSupplierPaymentStatus } from '@/lib/review-status';
import { normalizeSalaryMonth } from '@/lib/salary-payment-rules';
import {
  isStandaloneSalaryPaymentType,
  reconcileSalaryPayments,
  salaryDimensionKey,
  type SalaryPaymentRowLike,
  type SalaryRowLike,
} from '@/lib/salary-reconciliation';
import { getWorkerProjectRelations } from '@/lib/worker-project-access';

/**
 * GET /api/system/data-health
 * 数据健康检查：一次性把「数据层」的问题扫出来，而不是靠人工翻代码。
 * 覆盖：行数上限风险、状态脏数据、重复数据、孤儿数据、金额异常、关键指标对账。
 */

type CheckLevel = 'pass' | 'warn' | 'fail';
type CheckItem = {
  id: string;
  title: string;
  level: CheckLevel;
  detail: string;
  metrics?: Record<string, number | string>;
  suggestion?: string;
};

const BIG_TABLE_WARN = 900; // 接近 PostgREST 单次 1000 行上限

export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission(request, 'system:manage');
    if (!auth.ok) return auth.response;

    const client = getSupabaseClient();
    const checks: CheckItem[] = [];

    const countOf = async (table: string, apply?: (q: any) => any): Promise<number> => {
      let q = client.from(table).select('id', { count: 'exact', head: true });
      if (apply) q = apply(q);
      const { count } = await q;
      return count || 0;
    };

    // ---------- 1. 大表行数（分页截断风险）----------
    const bigTables: Array<{ table: string; label: string }> = [
      { table: 'client_reports', label: '甲方报量' },
      { table: 'client_payments', label: '甲方回款' },
      { table: 'worker_salaries', label: '工人工资' },
      { table: 'salary_payments', label: '工资发放' },
      { table: 'workers', label: '花名册工人' },
      { table: 'supplier_settlements', label: '供应商结算' },
      { table: 'supplier_payments', label: '供应商付款' },
      { table: 'team_settlements', label: '班组结算' },
      { table: 'team_settlement_items', label: '班组结算明细' },
      { table: 'miscellaneous_materials', label: '零星材料' },
      { table: 'comprehensive_expenses', label: '综合费用' },
      { table: 'construction_logs', label: '施工日志' },
      { table: 'visas', label: '签证' },
    ];
    const rowCounts: Record<string, number> = {};
    for (const item of bigTables) {
      rowCounts[item.label] = await countOf(item.table);
    }
    const overLimit = Object.entries(rowCounts).filter(([, count]) => count >= BIG_TABLE_WARN);
    checks.push({
      id: 'table-size',
      title: '大表行数（分页截断风险）',
      level: overLimit.length > 0 ? 'warn' : 'pass',
      detail: overLimit.length > 0
        ? `${overLimit.map(([label, count]) => `${label} ${count} 行`).join('、')} 已接近或超过 1000 行，相关统计必须分页取全量`
        : '各核心表行数都在安全范围内',
      metrics: rowCounts,
      suggestion: overLimit.length > 0 ? '检查这些表相关的统计接口是否使用 fetchAllRows 分页' : undefined,
    });

    // ---------- 2. 状态脏数据（NULL / 草稿残留）----------
    const statusTables: Array<{ table: string; label: string; extra?: (q: any) => any }> = [
      { table: 'client_reports', label: '甲方报量' },
      { table: 'client_payments', label: '甲方回款' },
      { table: 'comprehensive_expenses', label: '综合费用' },
      { table: 'miscellaneous_materials', label: '零星材料' },
      { table: 'supplier_settlements', label: '供应商结算' },
      { table: 'construction_logs', label: '施工日志' },
    ];
    const nullStatusRows: Record<string, number> = {};
    let nullTotal = 0;
    for (const item of statusTables) {
      const nullCount = await countOf(item.table, (q) => q.or('status.is.null,status.eq.'));
      nullStatusRows[item.label] = nullCount;
      nullTotal += nullCount;
    }
    checks.push({
      id: 'null-status',
      title: '状态为空的记录',
      level: nullTotal > 0 ? 'warn' : 'pass',
      detail: nullTotal > 0
        ? `共 ${nullTotal} 条记录 status 为空：${Object.entries(nullStatusRows).filter(([, n]) => n > 0).map(([l, n]) => `${l} ${n}`).join('、')}。空状态在 SQL 比较里会被排除，容易造成统计少算`
        : '没有状态为空的记录',
      metrics: nullStatusRows,
      suggestion: nullTotal > 0 ? '按模块回填状态（如 reviewed / completed），并把统计改成容忍 NULL' : undefined,
    });

    // ---------- 3. 重复数据 ----------
    const dupChecks: Array<{ id: string; title: string; table: string; columns: string[]; keyFn: (row: any) => string; suggestion: string }> = [
      {
        id: 'dup-client-payments',
        title: '甲方回款重复',
        table: 'client_payments',
        columns: ['project_id', 'payment_date', 'payment_amount'],
        keyFn: (r) => `${r.project_id}|${String(r.payment_date || '').slice(0, 10)}|${Number(r.payment_amount || 0).toFixed(2)}`,
        suggestion: '同项目/同日期/同金额的回款重复，会虚增回款额',
      },
      {
        id: 'dup-supplier-settlements',
        title: '供应商结算重复',
        table: 'supplier_settlements',
        columns: ['contract_id', 'settlement_date', 'settlement_amount', 'settlement_type'],
        keyFn: (r) => `${r.contract_id}|${String(r.settlement_date || '').slice(0, 10)}|${Number(r.settlement_amount || 0).toFixed(2)}|${r.settlement_type || ''}`,
        suggestion: '同合同/同日期/同金额的结算重复，会重复计成本',
      },
      {
        id: 'dup-salary',
        title: '工人工资重复（同工人+项目+月份）',
        table: 'worker_salaries',
        columns: ['worker_id', 'project_id', 'year_month'],
        keyFn: (r) => `${r.worker_id}|${r.project_id}|${normalizeSalaryMonth(r.year_month)}`,
        suggestion: '同一工人同月同项目多条工资，会导致应发重复累计',
      },
      {
        id: 'dup-team-settlement',
        title: '班组结算重复（同班组+同月）',
        table: 'team_settlements',
        columns: ['team_id', 'settlement_month'],
        keyFn: (r) => `${r.team_id}|${r.settlement_month}`,
        suggestion: '同一班组同月多张结算单，会重复计成本',
      },
    ];
    for (const dup of dupChecks) {
      const rows = await fetchAllRows<Record<string, unknown>>((from, to) =>
        (client.from(dup.table) as any).select(['id', ...dup.columns].join(',')).range(from, to));
      const groups = new Map<string, number>();
      rows.forEach((row) => {
        const key = dup.keyFn(row);
        groups.set(key, (groups.get(key) || 0) + 1);
      });
      const dupGroups = Array.from(groups.values()).filter((count) => count > 1);
      const dupRows = dupGroups.reduce((sum, count) => sum + count, 0);
      checks.push({
        id: dup.id,
        title: dup.title,
        level: dupGroups.length > 0 ? 'fail' : 'pass',
        detail: dupGroups.length > 0
          ? `${dupGroups.length} 组重复，共涉及 ${dupRows} 条记录`
          : '没有发现重复',
        metrics: { groups: dupGroups.length, rows: dupRows },
        suggestion: dupGroups.length > 0 ? dup.suggestion : undefined,
      });
    }

    // ---------- 4. 孤儿数据 ----------
    const { data: projectRows } = await client.from('projects').select('id');
    const projectIds = new Set((projectRows || []).map((row: { id: number }) => Number(row.id)));
    const orphanTables = [
      { table: 'workers', label: '花名册工人' },
      { table: 'client_reports', label: '甲方报量' },
      { table: 'client_payments', label: '甲方回款' },
      { table: 'worker_salaries', label: '工人工资' },
      { table: 'team_settlements', label: '班组结算' },
      { table: 'supplier_contracts', label: '供应商合同' },
      { table: 'miscellaneous_materials', label: '零星材料' },
      { table: 'comprehensive_expenses', label: '综合费用' },
    ];
    const orphanStats: Record<string, number> = {};
    let orphanTotal = 0;
    for (const item of orphanTables) {
      const rows = await fetchAllRows<{ project_id?: unknown }>((from, to) =>
        (client.from(item.table) as any).select('project_id').range(from, to));
      const orphan = rows.filter((row) => {
        const pid = Number(row.project_id) || 0;
        return pid > 0 && !projectIds.has(pid);
      }).length;
      const noProject = rows.filter((row) => !Number(row.project_id)).length;
      orphanStats[item.label] = orphan + noProject;
      orphanTotal += orphan + noProject;
    }
    checks.push({
      id: 'orphan-project',
      title: '挂在不存在/空项目下的数据',
      level: orphanTotal > 0 ? 'warn' : 'pass',
      detail: orphanTotal > 0
        ? `共 ${orphanTotal} 条记录的 project_id 为空或指向不存在的项目：${Object.entries(orphanStats).filter(([, n]) => n > 0).map(([l, n]) => `${l} ${n}`).join('、')}`
        : '没有孤儿项目数据',
      metrics: orphanStats,
      suggestion: orphanTotal > 0 ? '这些数据不会出现在任何项目统计里，需要归属修正或清理' : undefined,
    });

    // ---------- 5. 金额异常 ----------
    const zeroOrNegative = await Promise.all([
      countOf('client_reports', (q) => q.or('report_amount.is.null,report_amount.lte.0')),
      countOf('worker_salaries', (q) => q.lte('net_pay', 0)),
      countOf('supplier_settlements', (q) => q.lte('settlement_amount', 0)),
    ]);
    const abnormal = zeroOrNegative.reduce((sum, n) => sum + n, 0);
    checks.push({
      id: 'abnormal-amount',
      title: '金额为 0 或负数',
      level: abnormal > 0 ? 'warn' : 'pass',
      detail: abnormal > 0
        ? `报量金额异常 ${zeroOrNegative[0]} 条、工资实发≤0 ${zeroOrNegative[1]} 条、结算金额≤0 ${zeroOrNegative[2]} 条`
        : '没有金额异常记录',
      metrics: {
        报量: zeroOrNegative[0],
        工资: zeroOrNegative[1],
        供应商结算: zeroOrNegative[2],
      },
      suggestion: abnormal > 0 ? '金额异常通常来自导入解析失败或误录，建议逐条核对' : undefined,
    });

    // ---------- 5.5 工资链路一致性（花名册 → 月度工资 → 工资发放）----------
    // 这是本系统的核心链路：花名册决定"工人是谁、属于哪个项目"，月度工资决定"应发多少"，
    // 工资发放决定"已发多少、还差多少"。下面每一项都对应链路上一种会导致统计对不上的断裂。
    const healthWorkers = await fetchAllRows<{ id?: unknown; name?: unknown; project_id?: unknown; status?: unknown }>((from, to) =>
      client.from('workers').select('id, name, project_id, status').order('id').range(from, to));
    const healthSalaries = await fetchAllRows<SalaryRowLike>((from, to) =>
      client.from('worker_salaries').select('id, worker_id, project_id, year_month, net_pay, payment_status, source').order('id').range(from, to));
    const healthPayments = await fetchAllRows<SalaryPaymentRowLike>((from, to) =>
      client.from('salary_payments').select('id, salary_id, worker_id, project_id, year_month, payment_amount, payment_type, payment_date, remark').order('id').range(from, to));
    const workerNameById = new Map<number, string>();
    healthWorkers.forEach((w) => workerNameById.set(Number(w.id), String(w.name || '')));

    // ① 花名册里在场但没有所属项目的工人：月度工资导入一定会跳过他们（提示"未找到工人"或"缺少可访问的项目归属"）。
    const activeUnassigned = healthWorkers.filter((w) =>
      !Number(w.project_id) && !['left', 'archived'].includes(String(w.status || '').toLowerCase()));
    const inactiveUnassigned = healthWorkers.filter((w) =>
      !Number(w.project_id) && ['left', 'archived'].includes(String(w.status || '').toLowerCase()));
    checks.push({
      id: 'worker-unassigned-project',
      title: '未分配项目的工人（花名册）',
      level: activeUnassigned.length > 0 ? 'warn' : 'pass',
      detail: activeUnassigned.length > 0
        ? `有 ${activeUnassigned.length} 名在场工人没有所属项目，月度工资导入会被跳过，也不会计入任何项目成本。例如：${activeUnassigned.slice(0, 5).map((w) => String(w.name || `#${w.id}`)).join('、')}`
        : '所有在场工人都已分配项目',
      metrics: {
        在场未分配: activeUnassigned.length,
        已退场或归档未分配: inactiveUnassigned.length,
      },
      suggestion: activeUnassigned.length > 0
        ? '打开 工人管理→花名册，点击页面上方"未分配项目"提示条里的「只查看未分配工人」，逐人编辑档案选择所属项目（或做调动）后再导入当月工资'
        : undefined,
    });

    // ② 工资单的所属项目与工人归属关系（workers.project_id + worker_assignments 历史调动）对不上。
    const salaryWorkerIds = Array.from(new Set(healthSalaries.map((s) => Number(s.worker_id)).filter((id) => id > 0)));
    let salaryRelations: Map<number, Set<number>> | null = null;
    let salaryRelationsError = '';
    try {
      salaryRelations = await getWorkerProjectRelations(client, salaryWorkerIds);
    } catch (error) {
      salaryRelationsError = error instanceof Error ? error.message : String(error);
    }
    if (salaryRelations) {
      const relationMap = salaryRelations;
      // 班组结算分账生成的工资单（source='team_settlement'）按班组所在项目挂账，
      // 分账工人不必在项目花名册/调动记录里 —— 这是正常业务口径，不算归属不一致。
      const teamSourcedCount = healthSalaries.filter((salary) => String(salary.source || '') === 'team_settlement').length;
      const mismatchedSalaries = healthSalaries.filter((salary) => {
        const projectId = Number(salary.project_id);
        if (!projectId || projectId <= 0) return false; // 空项目由「孤儿项目」检查负责
        if (String(salary.source || '') === 'team_settlement') return false;
        return !relationMap.get(Number(salary.worker_id))?.has(projectId);
      });
      checks.push({
        id: 'salary-worker-project-mismatch',
        title: '工资单与工人项目归属一致',
        level: mismatchedSalaries.length > 0 ? 'warn' : 'pass',
        detail: mismatchedSalaries.length > 0
          ? `${mismatchedSalaries.length} 张工资单的所属项目与花名册/调动记录对不上（该工人从未属于该项目）。例如：${mismatchedSalaries.slice(0, 3).map((s) => `${workerNameById.get(Number(s.worker_id)) || `工人#${s.worker_id}`} ${normalizeSalaryMonth(s.year_month)} 项目#${s.project_id}`).join('；')}${teamSourcedCount > 0 ? `（另有 ${teamSourcedCount} 张班组结算分账工资单按班组项目挂账，属正常业务，不计入不一致）` : ''}`
          : `每张手工/导入工资单的项目都能对应到该工人的花名册归属或调动记录${teamSourcedCount > 0 ? `；另有 ${teamSourcedCount} 张班组结算分账工资单按班组所在项目挂账（分账工人不必在项目花名册里），属正常业务` : ''}`,
        metrics: { 归属不一致的工资单: mismatchedSalaries.length, 班组结算分账工资单: teamSourcedCount },
        suggestion: mismatchedSalaries.length > 0
          ? '这些记录通常是历史月份在工人"未分配项目"时导入、或事后手工改了项目造成。请点「查看明细」核对每张工资单的来源和工人当前归属；到 工资管理→月度工资 核对所属项目，必要时删除错录记录后按正确项目重导'
          : undefined,
      });
    } else {
      checks.push({
        id: 'salary-worker-project-mismatch',
        title: '工资单与工人项目归属一致',
        level: 'warn',
        detail: `本次无法完成检查：${salaryRelationsError || '查询工人归属失败'}`,
        suggestion: '请稍后重新检查；若持续失败请联系管理员排查数据库连接',
      });
    }

    // ③ 工资发放挂的工资单：不存在，或挂到了另一个工人/项目/月份的工资单上。
    const salaryById = new Map<number, SalaryRowLike>();
    healthSalaries.forEach((salary) => salaryById.set(Number(salary.id), salary));
    let paymentOrphanRef = 0;
    let paymentMismatchRef = 0;
    const paymentMismatchSamples: string[] = [];
    for (const payment of healthPayments) {
      const salaryId = Number(payment.salary_id);
      if (!salaryId) continue;
      const salary = salaryById.get(salaryId);
      if (!salary) {
        paymentOrphanRef += 1;
        continue;
      }
      const sameWorker = Number(payment.worker_id) === Number(salary.worker_id);
      const sameProject = Number(payment.project_id) === Number(salary.project_id);
      const sameMonth = normalizeSalaryMonth(payment.year_month) === normalizeSalaryMonth(salary.year_month);
      if (!sameWorker || !sameProject || !sameMonth) {
        paymentMismatchRef += 1;
        if (paymentMismatchSamples.length < 3) {
          paymentMismatchSamples.push(`${workerNameById.get(Number(payment.worker_id)) || `工人#${payment.worker_id}`} 发放#${payment.id} → 工资#${salaryId}`);
        }
      }
    }
    const brokenPaymentLinks = paymentOrphanRef + paymentMismatchRef;
    checks.push({
      id: 'salary-payment-link-mismatch',
      title: '工资发放与工资单的挂接关系',
      level: brokenPaymentLinks > 0 ? 'warn' : 'pass',
      detail: brokenPaymentLinks > 0
        ? `共 ${brokenPaymentLinks} 笔发放的挂接关系异常：指向的工资单不存在 ${paymentOrphanRef} 笔、挂到的工资单与发放的工人/项目/月份不一致 ${paymentMismatchRef} 笔${paymentMismatchSamples.length ? `。例如：${paymentMismatchSamples.join('；')}` : ''}`
        : '所有已挂工资单的发放，都与工资单的工人、项目、月份一致',
      metrics: {
        工资单不存在: paymentOrphanRef,
        工人项目或月份不一致: paymentMismatchRef,
      },
      suggestion: brokenPaymentLinks > 0
        ? '请到 工资管理→工资发放 核对这些记录（可能被算到了别人的工资单上）。确认错挂的需删除后按正确工人重新录入发放'
        : undefined,
    });

    // ④ 没有挂工资单的发放：预支/借支/其他是正常业务；其余应能按「工人+项目+同月」归属到某张工资单。
    const salaryKeyCount = new Map<string, number>();
    healthSalaries.forEach((salary) => {
      const key = salaryDimensionKey(salary);
      salaryKeyCount.set(key, (salaryKeyCount.get(key) ?? 0) + 1);
    });
    let unlinkedTotal = 0;
    let unlinkedStandalone = 0;
    let unlinkedMatchable = 0;
    let unlinkedNoMatch = 0;
    let unlinkedNoMatchAmount = 0;
    for (const payment of healthPayments) {
      if (Number(payment.salary_id)) continue;
      unlinkedTotal += 1;
      if (isStandaloneSalaryPaymentType(payment.payment_type)) {
        unlinkedStandalone += 1;
        continue;
      }
      if ((salaryKeyCount.get(salaryDimensionKey(payment)) ?? 0) > 0) {
        unlinkedMatchable += 1;
      } else {
        unlinkedNoMatch += 1;
        unlinkedNoMatchAmount += Number(payment.payment_amount) || 0;
      }
    }
    checks.push({
      id: 'salary-payment-unlinked',
      title: '未挂工资单的工资发放',
      level: unlinkedNoMatch > 0 ? 'warn' : 'pass',
      detail: unlinkedNoMatch > 0
        ? `有 ${unlinkedNoMatch} 笔非预支/借支类的发放找不到同工人、同项目、同月份的工资单，合计 ¥${unlinkedNoMatchAmount.toFixed(2)}。这些发放不会计入任何工资单的已发金额，只会出现在发放列表里`
        : `未挂工资单的发放共 ${unlinkedTotal} 笔，均属正常：预支/借支/其他类 ${unlinkedStandalone} 笔，可按工人+项目+月份归属到工资单 ${unlinkedMatchable} 笔`,
      metrics: {
        未挂工资单的发放: unlinkedTotal,
        预支借支等其他类: unlinkedStandalone,
        可归属到工资单: unlinkedMatchable,
        无对应工资单: unlinkedNoMatch,
        无对应工资单金额: Number(unlinkedNoMatchAmount.toFixed(2)),
      },
      suggestion: unlinkedNoMatch > 0
        ? '请到 工资管理→工资发放 核对这些发放：若对应工人当月确有工资，请先在 月度工资 补录该工人的工资单；若放错项目/月份/姓名，请删除后在正确位置重新录入'
        : undefined,
    });

    // ⑤ 工资单上存的 payment_status 是否与按发放记录重算的结果一致。
    const reconciliation = reconcileSalaryPayments(healthSalaries, healthPayments);
    const statusCounts: Record<string, number> = { unpaid: 0, partial: 0, paid: 0, overpaid: 0 };
    let staleStatusCount = 0;
    const staleStatusSamples: string[] = [];
    for (const salary of healthSalaries) {
      const calculated = reconciliation.get(Number(salary.id));
      if (!calculated) continue;
      statusCounts[calculated.status] += 1;
      const stored = String(salary.payment_status || '').trim().toLowerCase();
      if (stored !== calculated.status) {
        staleStatusCount += 1;
        if (staleStatusSamples.length < 3) {
          staleStatusSamples.push(`${workerNameById.get(Number(salary.worker_id)) || `工人#${salary.worker_id}`} ${normalizeSalaryMonth(salary.year_month)}（表里是 ${stored || '空'}，应为 ${calculated.status}，已发 ¥${calculated.paidAmount.toFixed(2)}）`);
        }
      }
    }
    checks.push({
      id: 'salary-status-stale',
      title: '工资单发放状态与实发金额一致',
      level: staleStatusCount > 0 ? 'warn' : 'pass',
      detail: staleStatusCount > 0
        ? `${staleStatusCount} 张工资单的 payment_status 与按发放记录重算的结果不一致（常见原因：历史月份格式不统一、未挂工资单的发放未参与均摊、发放后未重算状态）。例如：${staleStatusSamples.join('；')}`
        : '全部工资单的发放状态与发放记录（含未挂工资单发放的均摊）一致',
      metrics: {
        状态不一致: staleStatusCount,
        未发放: statusCounts.unpaid,
        部分发放: statusCounts.partial,
        已发清: statusCounts.paid,
        超额发放: statusCounts.overpaid,
      },
      suggestion: staleStatusCount > 0
        ? '在 系统管理→数据健康 的该项点「查看明细」，再点「重算发放状态」即可按发放记录统一重算全部工资单状态（只改状态，不动金额）'
        : undefined,
    });

    // ---------- 6. 关键指标对账（SQL 直算 vs 接口口径）----------
    const reportRows = await fetchAllRows<{ invoice_amount?: unknown; settlement_amount?: unknown; status?: string | null }>((from, to) =>
      client.from('client_reports').select('invoice_amount,settlement_amount,status').range(from, to));
    const invoiceTotal = reportRows
      .filter((row) => !row.status || isReviewedStatus(String(row.status)))
      .reduce((sum, row) => sum + Number(row.invoice_amount || 0), 0);
    const paymentRows = await fetchAllRows<{ payment_amount?: unknown; status?: string | null }>((from, to) =>
      client.from('client_payments').select('payment_amount,status').range(from, to));
    const receivedTotal = paymentRows
      .filter((row) => !row.status || isEffectiveSupplierPaymentStatus(String(row.status)))
      .reduce((sum, row) => sum + Number(row.payment_amount || 0), 0);
    const salaryRows = await fetchAllRows<{ gross_pay?: unknown; net_pay?: unknown }>((from, to) =>
      client.from('worker_salaries').select('gross_pay,net_pay').or('source.is.null,source.neq.team_settlement').range(from, to));
    const salaryGross = salaryRows.reduce((sum, row) => sum + Number(row.gross_pay || 0), 0);
    const salaryNet = salaryRows.reduce((sum, row) => sum + Number(row.net_pay || 0), 0);

    checks.push({
      id: 'metric-reconciliation',
      title: '关键指标直接对账（数据库口径）',
      level: 'pass',
      detail: '以下为直接按数据库行计算的结果，可用于和页面/接口数字核对',
      metrics: {
        累计产值_已审核报量开票额: Number(invoiceTotal.toFixed(2)),
        累计甲方回款: Number(receivedTotal.toFixed(2)),
        工人应发合计: Number(salaryGross.toFixed(2)),
        工人实发合计: Number(salaryNet.toFixed(2)),
        回款率: invoiceTotal > 0 ? Number(((receivedTotal / invoiceTotal) * 100).toFixed(1)) : 0,
      },
      suggestion: '若页面数字与这里差异超过 1%，说明该接口口径或分页有问题',
    });

    const summary = {
      pass: checks.filter((c) => c.level === 'pass').length,
      warn: checks.filter((c) => c.level === 'warn').length,
      fail: checks.filter((c) => c.level === 'fail').length,
    };

    return apiSuccess({
      generatedAt: new Date().toISOString(),
      summary,
      checks,
    });
  } catch (error: unknown) {
    return apiServerError(getErrorMessage(error, '数据健康检查失败'));
  }
}
