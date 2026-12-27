import { NextRequest, NextResponse } from 'next/server';
import { isMaterialWarehouseProjectId } from '@/lib/material-warehouse-project';
import { isPublicLogProjectId } from '@/lib/public-log-project';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { auditLog, insertWithSequenceFix } from '@/lib/audit-log';
import { pushBusinessNotification } from '@/lib/business-notification';
import { SALARY_PAYMENT_TOLERANCE, calculateSalaryPaymentStatus, calculateSalaryUnpaidAmount, syncSalaryPaymentStatus } from '@/lib/business-logic';
import { normalizeSalaryMonth } from '@/lib/salary-payment-rules';
import { requireApiWritePermission, requireAuth } from '@/lib/api-auth';
import { getAccessibleProjectIds as getUnifiedAccessibleProjectIds } from '@/lib/api-project-access';
import { invalidateAggregationCache } from '@/lib/data-aggregation';
import { syncLivingAllowancesToSalary } from '@/lib/living-allowance';
import { getWorkerProjectRelations } from '@/lib/worker-project-access';
import type { RequestAuthUser } from '@/lib/auth';

type RelatedNameEntity = {
  name?: string | null;
};

type RelatedName = RelatedNameEntity | RelatedNameEntity[] | null;

type SalaryPaymentRow = {
  salary_id?: number | null;
  worker_id?: number | null;
  project_id?: number | null;
  year_month?: string | null;
  payment_amount?: unknown;
};

type WorkerSalaryRow = {
  id: number;
  worker_id: number;
  project_id: number;
  year_month?: string | null;
  work_hours?: unknown;
  hourly_rate?: unknown;
  contract_work_pay?: unknown;
  gross_pay?: unknown;
  income_tax?: unknown;
  advance_pay?: unknown;
  labor_insurance?: unknown;
  fine?: unknown;
  net_pay?: unknown;
  remark?: string | null;
  payment_status?: string | null;
  person_category?: string | null;
  workers?: RelatedName;
  projects?: RelatedName;
};

function normalizeProjectIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(
    value
      .map((projectId) => Number(projectId))
      .filter((projectId) => Number.isInteger(projectId))
  ));
}

function getRelatedName(value?: RelatedName, fallback = '未知') {
  if (Array.isArray(value)) return value[0]?.name || fallback;
  return value?.name || fallback;
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function paymentMatchKey(params: {
  worker_id?: number | null;
  project_id?: number | null;
  year_month?: string | null;
}) {
  return `${Number(params.worker_id || 0)}:${Number(params.project_id || 0)}:${normalizeSalaryMonth(params.year_month)}`;
}

function parsePositiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

// PostgREST 单次查询默认上限 1000 行，工资记录随月份累积会超出上限，
// 导致无分页查询只返回最近部分记录（个人明细缺月、汇总金额偏低）。
// 统一用 range 循环取全量；按 id 稳定排序，避免 offset 翻页时漏行/重复。
const SUPABASE_PAGE_SIZE = 1000;

async function fetchAllRows<T>(
  client: ReturnType<typeof getSupabaseClient>,
  table: string,
  selectColumns: string,
  applyFilters?: (q: any) => any
): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += SUPABASE_PAGE_SIZE) {
    let q = client
      .from(table)
      .select(selectColumns)
      .order('id', { ascending: false })
      .range(offset, offset + SUPABASE_PAGE_SIZE - 1);
    if (applyFilters) q = applyFilters(q);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data || []) as T[];
    all.push(...rows);
    if (rows.length < SUPABASE_PAGE_SIZE) break;
  }
  return all;
}

// 安全解析 numeric 类型
function parseNumeric(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = parseFloat(value);
    return isNaN(parsed) ? 0 : parsed;
  }
  // 处理 Decimal.js 对象格式
  if (typeof value === 'object') {
    const numericObject = value as Record<string, unknown>;
    if ('$numberDecimal' in numericObject) {
      const parsed = parseFloat(String(numericObject.$numberDecimal));
      return isNaN(parsed) ? 0 : parsed;
    }
    // 处理 { "0": "-", "1": "2", ... } 格式
    const str = Object.keys(numericObject)
      .filter(k => !isNaN(Number(k)))
      .sort((a, b) => Number(a) - Number(b))
      .map(k => String(numericObject[k]))
      .join('');
    const parsed = parseFloat(str);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

// 获取可访问的项目ID列表（A4 修复：统一走 api-project-access，
// 合并 users.managed_projects 与 user_project_roles 项目角色授权）
async function getAccessibleProjectIds(userId: number, userRole: string) {
  const client = getSupabaseClient();

  const user = {
    id: userId,
    username: '',
    role: userRole,
    roleId: 0,
    is_super_admin: userRole === 'super_admin',
  } as RequestAuthUser;

  const ids = await getUnifiedAccessibleProjectIds(client, user);

  // 超级管理员（返回 null 表示全部）：与旧行为一致，返回全部项目ID列表
  if (ids === null) {
    const { data } = await client.from('projects').select('id');
    return normalizeProjectIds((data || []).map((project) => project.id));
  }

  return ids;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    if (!auth.ok) return auth.response;

    const searchParams = request.nextUrl.searchParams;
    const workerId = searchParams.get('worker_id');
    const projectId = searchParams.get('project_id');
    const month = searchParams.get('month');
    const parsedWorkerId = workerId ? parsePositiveId(workerId) : null;
    const parsedProjectId = projectId ? parsePositiveId(projectId) : null;

    if (workerId && !parsedWorkerId) {
      return NextResponse.json({ error: '无效的工人ID' }, { status: 400 });
    }
    if (projectId && !parsedProjectId) {
      return NextResponse.json({ error: '无效的项目ID' }, { status: 400 });
    }

    const client = getSupabaseClient();
    // 红线：库房只允许在零星材料中使用
    if (await isMaterialWarehouseProjectId(client, Number(parsedProjectId))) {
      return NextResponse.json({ error: '「库房」项目只允许在零星材料模块使用' }, { status: 400 });
    }
    // 红线：公司公共项目/非项目日志 只允许出现在施工日志
    if (parsedProjectId && await isPublicLogProjectId(client, Number(parsedProjectId))) {
      return NextResponse.json({ error: '「公司公共项目/非项目日志」只允许在施工日志使用，不能录入工资' }, { status: 400 });
    }
    
    // 获取当前用户
    const user = auth.user;
    
    // 获取可访问的项目ID
    const accessibleProjects = await getAccessibleProjectIds(user.id || 0, user.role || 'admin');
    const isSuperAdmin = user.is_super_admin || user.role === 'super_admin';

    if (
      !isSuperAdmin &&
      parsedProjectId !== null &&
      !accessibleProjects.includes(parsedProjectId)
    ) {
      return NextResponse.json({ error: '无权查看该项目下的工资记录' }, { status: 403 });
    }
    if (!isSuperAdmin && accessibleProjects.length === 0) {
      return NextResponse.json({
        salaries: [],
        totalGrossPay: '0.00',
        totalNetPay: '0.00',
        totalPaid: '0.00',
        projectSummary: [],
        orphan_payment_amount: 0,
      });
    }
    
    const buildSalaryQuery = () =>
      client
        .from('worker_salaries')
        .select(`
          id,
          worker_id,
          project_id,
          year_month,
          work_hours,
          hourly_rate,
          contract_work_pay,
          gross_pay,
          income_tax,
          advance_pay,
          labor_insurance,
          fine,
          net_pay,
          remark,
          payment_status,
          person_category,
          workers (
            name
          ),
          projects (
            name
          )
        `)
        // id 稳定排序用于 range 分页；最终在内存中按月份倒序呈现
        .order('id', { ascending: false });

    const applySalaryFilters = (q: ReturnType<typeof buildSalaryQuery>) => {
      let filtered = q;
      if (parsedWorkerId !== null) {
        filtered = filtered.eq('worker_id', parsedWorkerId);
      }
      if (parsedProjectId !== null) {
        filtered = filtered.eq('project_id', parsedProjectId);
      } else if (!isSuperAdmin) {
        filtered = filtered.in('project_id', accessibleProjects);
      }
      if (month) {
        // ilike 兼容 YYYY-MM 与历史 YYYY-MM-DD 格式
        filtered = filtered.ilike('year_month', `${month}%`);
      }
      return filtered;
    };

    // range 分页取全量，规避 1000 行默认上限
    let allSalaryData: WorkerSalaryRow[] = [];
    for (let offset = 0; ; offset += SUPABASE_PAGE_SIZE) {
      const { data, error } = await applySalaryFilters(buildSalaryQuery())
        .range(offset, offset + SUPABASE_PAGE_SIZE - 1);
      if (error) {
        throw new Error(`查询工资记录失败: ${error.message}`);
      }
      const rows = (data || []) as WorkerSalaryRow[];
      allSalaryData = allSalaryData.concat(rows);
      if (rows.length < SUPABASE_PAGE_SIZE) break;
    }
    const data = allSalaryData;

    // 数据权限过滤（查询层已过滤，内存层保留作为防御性校验）
    let filteredData = ((data || []) as WorkerSalaryRow[]);
    if (!isSuperAdmin && accessibleProjects.length === 0) {
      filteredData = [];
    } else if (accessibleProjects.length > 0) {
      filteredData = filteredData.filter((record) => accessibleProjects.includes(Number(record.project_id)));
    }

    // 查询工资发放记录。已关联工资单的记录按可见工资单ID查询，
    // 未关联的老数据按可访问项目查询，避免把其他项目的已发金额带入当前汇总。
    const visibleSalaryIds = filteredData.map(record => record.id);
    let salaryPaymentsData: SalaryPaymentRow[] = [];

    if (isSuperAdmin) {
      salaryPaymentsData = await fetchAllRows<SalaryPaymentRow>(
        client,
        'salary_payments',
        'salary_id, worker_id, project_id, year_month, payment_amount'
      );
    } else {
      let linkedPayments: SalaryPaymentRow[] = [];
      if (visibleSalaryIds.length > 0) {
        linkedPayments = await fetchAllRows<SalaryPaymentRow>(
          client,
          'salary_payments',
          'salary_id, worker_id, project_id, year_month, payment_amount',
          (q) => q.in('salary_id', visibleSalaryIds)
        );
      }

      const unlinkedRows = await fetchAllRows<SalaryPaymentRow>(
        client,
        'salary_payments',
        'salary_id, worker_id, project_id, year_month, payment_amount',
        (q) => q.is('salary_id', null).in('project_id', accessibleProjects)
      );

      salaryPaymentsData = [...linkedPayments, ...unlinkedRows];
    }

    const paidAmountBySalaryId = new Map<number, number>();
    const unlinkedPaidAmountByMatchKey = new Map<string, number>();

    // 无 salary_id 的发放按 worker+项目+月份 兜底匹配 → 按该维度工资单数均分。
    // 之前"多工资单跳过"导致已发放偏低；均分保证 Σ(unlinked) == Σ(payments)，既不虚高也不偏低。
    const matchKeyCounts = new Map<string, number>();
    (filteredData as WorkerSalaryRow[]).forEach((record) => {
      const key = paymentMatchKey(record);
      matchKeyCounts.set(key, (matchKeyCounts.get(key) || 0) + 1);
    });

    let orphanPaymentAmount = 0; // 无对应工资单的独立发放（D7 提示用）
    salaryPaymentsData.forEach((payment) => {
      const amount = parseNumeric(payment.payment_amount);

      if (payment.salary_id) {
        if (!visibleSalaryIds.includes(Number(payment.salary_id))) return;
        paidAmountBySalaryId.set(
          payment.salary_id,
          (paidAmountBySalaryId.get(payment.salary_id) || 0) + amount
        );
        return;
      }

      if (payment.worker_id && payment.project_id && payment.year_month) {
        const key = paymentMatchKey(payment);
        if ((matchKeyCounts.get(key) || 0) > 0) {
          unlinkedPaidAmountByMatchKey.set(
            key,
            (unlinkedPaidAmountByMatchKey.get(key) || 0) + amount
          );
        } else {
          orphanPaymentAmount += amount; // 无对应工资单的独立发放（不计入已付，但提示）
        }
      } else {
        orphanPaymentAmount += amount;
      }
    });

    const getPaidAmount = (record: WorkerSalaryRow) => {
      const linkedPaid = paidAmountBySalaryId.get(record.id) || 0;
      const key = paymentMatchKey(record);
      const unlinkedTotal = unlinkedPaidAmountByMatchKey.get(key) || 0;
      const keyCount = matchKeyCounts.get(key) || 0;
      // 多工资单场景：unlinked 金额按 N 条均分（保证 Σ 与工资发放表严格相等，不虚高不偏低）
      const unlinkedShare = keyCount > 0 ? unlinkedTotal / keyCount : 0;
      return Math.round((linkedPaid + unlinkedShare) * 100) / 100;
    };

    // 分页按 id 翻页；返回前恢复业务排序：月份倒序，同月按 id 倒序
    filteredData.sort((a, b) => {
      const monthCmp = String(b.year_month || '').localeCompare(String(a.year_month || ''));
      if (monthCmp !== 0) return monthCmp;
      return b.id - a.id;
    });

    // 格式化返回数据，关联已付金额，确保所有金额字段为数字类型
    const salaries = filteredData.map(record => {
      const netPay = parseNumeric(record.net_pay);
      const paidAmount = getPaidAmount(record);
      return {
        id: record.id,
        worker_id: record.worker_id,
        project_id: record.project_id,
        worker_name: getRelatedName(record.workers, '未知工人'),
        project_name: getRelatedName(record.projects, '未知项目'),
        year_month: record.year_month,
        work_hours: parseNumeric(record.work_hours),
        hourly_rate: parseNumeric(record.hourly_rate),
        contract_work_pay: parseNumeric(record.contract_work_pay),
        gross_pay: parseNumeric(record.gross_pay),
        income_tax: parseNumeric(record.income_tax),
        advance_pay: parseNumeric(record.advance_pay),
        labor_insurance: parseNumeric(record.labor_insurance),
        fine: parseNumeric(record.fine),
        net_pay: netPay,
        paid_amount: paidAmount,
        unpaid_amount: calculateSalaryUnpaidAmount(netPay, paidAmount),
        payment_status: calculateSalaryPaymentStatus(netPay, paidAmount),
        person_category: record.person_category || 'production',
        payment_warning: Math.round((paidAmount - netPay) * 100) / 100 > SALARY_PAYMENT_TOLERANCE ? '已发金额超过当月实发工资，请核实工资发放记录' : null,
        remark: record.remark,
      };
    });

    // 计算总金额
    const totalGrossPay = filteredData.reduce((sum: number, record) => {
      return sum + parseNumeric(record.gross_pay || '0');
    }, 0);

    const totalNetPay = filteredData.reduce((sum: number, record) => {
      return sum + parseNumeric(record.net_pay || '0');
    }, 0);

    const totalPaid = filteredData.reduce((sum: number, record) => {
      return sum + getPaidAmount(record);
    }, 0);

    // 按项目汇总
    const projectSummaryMap = new Map<string, {
      project_id: number | null;
      project_name: string;
      total_gross_pay: number;
      total_income_tax: number;
      total_advance_pay: number;
      total_labor_insurance: number;
      total_fine: number;
      total_net_pay: number;
      total_paid: number;
      worker_count: number;
    }>();

    filteredData.forEach((record) => {
      const projectName = getRelatedName(record.projects, '未分配项目');
      const projectId = record.project_id;
      const grossPay = parseNumeric(record.gross_pay || '0');
      const incomeTax = parseNumeric(record.income_tax || '0');
      const advancePay = parseNumeric(record.advance_pay || '0');
      const laborInsurance = parseNumeric(record.labor_insurance || '0');
      const fine = parseNumeric(record.fine || '0');
      const netPay = parseNumeric(record.net_pay || '0');
      const paidAmount = getPaidAmount(record);

      const key = String(projectId || 'null');
      
      if (!projectSummaryMap.has(key)) {
        projectSummaryMap.set(key, {
          project_id: projectId,
          project_name: projectName,
          total_gross_pay: 0,
          total_income_tax: 0,
          total_advance_pay: 0,
          total_labor_insurance: 0,
          total_fine: 0,
          total_net_pay: 0,
          total_paid: 0,
          worker_count: 0,
        });
      }

      const summary = projectSummaryMap.get(key)!;
      summary.total_gross_pay += grossPay;
      summary.total_income_tax += incomeTax;
      summary.total_advance_pay += advancePay;
      summary.total_labor_insurance += laborInsurance;
      summary.total_fine += fine;
      summary.total_net_pay += netPay;
      summary.total_paid += paidAmount;
      summary.worker_count += 1;
    });

    const projectSummary = Array.from(projectSummaryMap.values());

    return NextResponse.json({ 
      salaries,
      totalGrossPay: totalGrossPay.toFixed(2),
      totalNetPay: totalNetPay.toFixed(2),
      totalPaid: totalPaid.toFixed(2),
      projectSummary,
      // D7：无对应工资单的独立发放金额（提醒排查：此类发放未计入已付）
      orphan_payment_amount: Math.round(orphanPaymentAmount * 100) / 100,
    });
  } catch (error: unknown) {
    console.error('API Error:', error);
    return NextResponse.json(
      { error: getErrorMessage(error, '查询失败') },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiWritePermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const { 
      worker_id, 
      project_id, 
      year_month,
      work_hours,
      hourly_rate,
      contract_work_pay,
      gross_pay,
      income_tax,
      advance_pay,
      labor_insurance,
      fine,
      net_pay,
      remark,
      person_category
    } = body;

    // 计算应发工资和实发工资（前端可能未传入，由后端自动计算）
    const calculatedGrossPay = gross_pay != null ? gross_pay : (parseFloat(work_hours || '0') * parseFloat(hourly_rate || '0') + parseFloat(contract_work_pay || '0'));
    const calculatedNetPay = net_pay != null ? net_pay : (calculatedGrossPay - parseFloat(income_tax || '0') - parseFloat(advance_pay || '0') - parseFloat(labor_insurance || '0') - parseFloat(fine || '0'));
    const parsedWorkerId = parsePositiveId(worker_id);
    const parsedProjectId = parsePositiveId(project_id);

    if (!parsedWorkerId || !parsedProjectId || !year_month) {
      return NextResponse.json({ error: '请填写完整信息' }, { status: 400 });
    }

    const client = getSupabaseClient();
    
    // 获取当前用户并验证权限
    const user = auth.user;
    const accessibleProjects = await getAccessibleProjectIds(user.id || 0, user.role || 'admin');
    const isSuperAdmin = user.is_super_admin || user.role === 'super_admin';
    
    if (!isSuperAdmin && (accessibleProjects.length === 0 || !accessibleProjects.includes(parsedProjectId))) {
      return NextResponse.json({ error: '无权在该项目下创建工资记录' }, { status: 403 });
    }

    const [{ data: workerRecord, error: workerError }, { data: projectRecord, error: projectError }] = await Promise.all([
      client.from('workers').select('id, project_id').eq('id', parsedWorkerId).maybeSingle(),
      client.from('projects').select('id').eq('id', parsedProjectId).maybeSingle(),
    ]);

    if (workerError) {
      throw new Error(`查询工人信息失败: ${workerError.message}`);
    }
    if (projectError) {
      throw new Error(`查询项目信息失败: ${projectError.message}`);
    }
    if (!workerRecord) {
      return NextResponse.json({ error: '工人不存在' }, { status: 404 });
    }
    if (!projectRecord) {
      return NextResponse.json({ error: '项目不存在' }, { status: 404 });
    }

    const workerProjectRelations = await getWorkerProjectRelations(client, [parsedWorkerId]);
    if (!workerProjectRelations.get(parsedWorkerId)?.has(parsedProjectId)) {
      return NextResponse.json({ error: '该工人与所选项目不匹配，无法创建工资记录' }, { status: 400 });
    }

    const { data: existingSalary, error: existingError } = await client
      .from('worker_salaries')
      .select('id')
      .eq('worker_id', parsedWorkerId)
      .eq('project_id', parsedProjectId)
      .ilike('year_month', `${year_month}%`)
      .maybeSingle();

    if (existingError) {
      throw new Error(`检查重复工资记录失败: ${existingError.message}`);
    }

    if (existingSalary) {
      return NextResponse.json(
        { error: '该工人在当前项目、当前月份已有工资核算记录，请编辑原记录或先删除重复记录' },
        { status: 400 }
      );
    }
    
    const { data, error } = await insertWithSequenceFix('worker_salaries', { 
        worker_id: parsedWorkerId,
        project_id: parsedProjectId,
        year_month,
        work_hours: work_hours || '0',
        hourly_rate: hourly_rate || '0',
        contract_work_pay: contract_work_pay || '0',
        gross_pay: calculatedGrossPay,
        income_tax: income_tax || '0',
        advance_pay: advance_pay || '0',
        labor_insurance: labor_insurance || '0',
        fine: fine || '0',
        net_pay: calculatedNetPay,
        remark,
        person_category: ['production', 'management', 'support'].includes(String(person_category || ''))
          ? String(person_category)
          : 'production',
      }, client);

    const salaryData = Array.isArray(data) ? data[0] : data;

    if (error) {
      throw new Error(`创建工资记录失败: ${error.message}`);
    }

    // 写入后失效聚合缓存
    invalidateAggregationCache();

    if (salaryData?.id) {
      try {
        const livingAllowanceSync = await syncLivingAllowancesToSalary(client, {
          id: Number(salaryData.id),
          worker_id: Number(salaryData.worker_id),
          project_id: salaryData.project_id == null ? null : Number(salaryData.project_id),
          year_month: String(salaryData.year_month || year_month),
          gross_pay: salaryData.gross_pay ?? calculatedGrossPay,
          income_tax: salaryData.income_tax ?? income_tax,
          advance_pay: salaryData.advance_pay ?? advance_pay,
          labor_insurance: salaryData.labor_insurance ?? labor_insurance,
          fine: salaryData.fine ?? fine,
        });

        if (livingAllowanceSync.synced) {
          const { data: syncedSalary } = await client
            .from('worker_salaries')
            .select('*')
            .eq('id', Number(salaryData.id))
            .maybeSingle();
          if (syncedSalary) {
            Object.assign(salaryData, syncedSalary);
          }
          (salaryData as any).livingAllowanceSync = livingAllowanceSync;
        }
      } catch (syncError) {
        console.warn('[WorkerSalaries] 生活费自动同步失败，不阻断工资录入:', syncError);
        (salaryData as any).livingAllowanceSync = {
          synced: false,
          error: getErrorMessage(syncError, '生活费自动同步失败'),
        };
      }

      await syncSalaryPaymentStatus(Number(salaryData.id));
    }

    await auditLog({
      operationType: 'create',
      resourceType: 'worker_salary',
      resourceId: salaryData?.id,
      details: { worker_id: parsedWorkerId, project_id: parsedProjectId, year_month, gross_pay, net_pay },
      request,
    });

    const { data: worker } = parsedWorkerId
      ? await client.from('workers').select('name').eq('id', parsedWorkerId).maybeSingle()
      : { data: null };

    // 钉钉推送通知
    await pushBusinessNotification({
      type: 'new_worker_salary',
      title: '新增月度工资',
      content: `新增月度工资记录，核算周期: ${year_month}，应发: ¥${Number(salaryData?.gross_pay || calculatedGrossPay || 0).toLocaleString()}，实发: ¥${Number(salaryData?.net_pay || calculatedNetPay || 0).toLocaleString()}`,
      severity: 'info',
      projectId: parsedProjectId,
      relatedId: salaryData?.id,
      relatedType: 'worker_salary',
      metadata: {
        salary_id: salaryData?.id,
        salaryId: salaryData?.id,
        worker_id: parsedWorkerId,
        project_id: parsedProjectId,
        year_month,
        yearMonth: year_month,
        gross_pay: salaryData?.gross_pay ?? calculatedGrossPay,
        net_pay: salaryData?.net_pay ?? calculatedNetPay,
        advance_pay: salaryData?.advance_pay ?? advance_pay,
        livingAllowanceSync: (salaryData as any)?.livingAllowanceSync,
        amount: Number(salaryData?.net_pay || salaryData?.gross_pay || calculatedNetPay || calculatedGrossPay || 0),
        workerName: worker?.name,
        businessSummary: `${worker?.name || '工人'} ${year_month} 工资核算，实发 ¥${Number(salaryData?.net_pay || calculatedNetPay || 0).toLocaleString()}，应发 ¥${Number(salaryData?.gross_pay || calculatedGrossPay || 0).toLocaleString()}`,
      },
    });

    return NextResponse.json({ salary: salaryData });
  } catch (error: unknown) {
    console.error('API Error:', error);
    return NextResponse.json(
      { error: getErrorMessage(error, '创建失败') },
      { status: 500 }
    );
  }
}
