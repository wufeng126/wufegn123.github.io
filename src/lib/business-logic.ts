/**
 * 业务逻辑工具库
 * 集中管理各业务链路的金额计算、状态流转和余额校验
 */
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { SALARY_PAYMENT_TOLERANCE, normalizeSalaryMonth } from '@/lib/salary-payment-rules';
import { calculateMiscellaneousMaterialAmount } from '@/lib/miscellaneous-materials';
import {
  REVIEW_STATUS,
  normalizeReviewStatus,
  isReviewedStatus,
  isVoidedStatus,
  isEffectiveSupplierPaymentStatus,
  type ReviewStatus,
} from '@/lib/review-status';
export { SALARY_PAYMENT_TOLERANCE } from '@/lib/salary-payment-rules';

// PostgREST 单次查询默认上限 1000 行；批量重算/全量同步必须分页拉取，
// 否则超出部分被静默截断（如工资状态会因发放记录不完整被误写成 partial/unpaid）。
const SUPABASE_PAGE_SIZE = 1000;

async function fetchAllRows<T>(
  client: ReturnType<typeof getSupabaseClient>,
  table: string,
  selectColumns: string,
  applyFilters?: (q: any) => any,
): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += SUPABASE_PAGE_SIZE) {
    let q = client
      .from(table)
      .select(selectColumns)
      .order('id', { ascending: true })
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

type SupplierPaymentAmountRow = {
  id?: number | null;
  payment_amount?: unknown;
  status?: string | null;
};

// ═══════════════ any 治理：通用数据库行类型（替代 reduce/filter 回调中的显式 any） ═══════════════

type SalaryPaymentLikeRow = {
  salary_id?: number | null;
  worker_id?: number | null;
  project_id?: number | null;
  year_month?: string | null;
  payment_amount?: unknown;
};

type WorkerSalaryLikeRow = {
  id?: number | null;
  worker_id?: number | null;
  project_id?: number | null;
  year_month?: string | null;
  net_pay?: unknown;
  gross_pay?: unknown;
};

type ClientReportLikeRow = {
  status?: string | null;
  settlement_amount?: unknown;
  invoice_amount?: unknown;
  report_amount?: unknown;
  tax_rate?: unknown;
};

type ClientPaymentLikeRow = {
  id?: number | null;
  status?: string | null;
  payment_amount?: unknown;
};

type ContractLikeRow = {
  id?: unknown;
};

type VisaLikeRow = {
  visa_amount?: unknown;
};

type SupplierSettlementLikeRow2 = {
  status?: string | null;
  settlement_amount?: unknown;
};

type TeamSettlementLikeRow = {
  id?: unknown;
  status?: string | null;
};

type TeamSettlementItemLikeRow = {
  amount?: unknown;
};

type ExpenseLikeRow = {
  amount?: unknown;
};

type MiscMaterialLikeRow = {
  quantity?: unknown;
  unit_price?: unknown;
};

// ========== 通用工具 ==========

export const VISA_DONE_STATUSES = ['已完成', '已结算', '已完结', '已签回', 'approved'] as const;
export const VISA_ACTIVE_STATUSES = ['已提交', '已签字', '待预算员确认', '待办理'] as const;

export function isVisaDoneStatus(status?: string | null) {
  return VISA_DONE_STATUSES.includes(status as (typeof VISA_DONE_STATUSES)[number]);
}

export function isVisaActiveStatus(status?: string | null) {
  return VISA_ACTIVE_STATUSES.includes(status as (typeof VISA_ACTIVE_STATUSES)[number]);
}

/** 安全解析 numeric 类型（any 治理：入参收紧为 unknown） */
export function parseNumeric(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') return parseFloat(value) || 0;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('$numberDecimal' in obj) {
      return parseFloat(String(obj.$numberDecimal)) || 0;
    }
    try {
      const str = String(value);
      const num = parseFloat(str);
      if (!isNaN(num)) return num;
      const match = str.match(/-?\d+\.?\d*/);
      if (match) return parseFloat(match[0]) || 0;
    } catch (e) {}
  }
  return 0;
}

/** 计算税务信息（不含税收入 + 税额） */
export function calculateTaxInfo(invoiceAmount: number, taxRate: number) {
  if (!invoiceAmount || invoiceAmount <= 0 || !taxRate || taxRate < 0) {
    return { untaxedIncome: 0, taxAmount: 0 };
  }
  const untaxedIncome = invoiceAmount / (1 + taxRate / 100);
  const taxAmount = invoiceAmount - untaxedIncome;
  return {
    untaxedIncome: Math.round(untaxedIncome * 100) / 100,
    taxAmount: Math.round(taxAmount * 100) / 100,
  };
}

// ========== 人工成本链路 ==========

/**
 * 自动计算工资
 * 应发工资 = 工时 × 工价 + 包活工资
 * 实发工资 = 应发工资 - 个税 - 借支 - 劳保 - 罚款
 */
export function calculateSalary(params: {
  work_hours: number;
  hourly_rate: number;
  contract_work_pay: number;
  income_tax: number;
  advance_pay: number;
  labor_insurance: number;
  fine: number;
  gross_pay?: number;
  net_pay?: number;
}) {
  const grossPay = params.gross_pay != null
    ? params.gross_pay
    : params.work_hours * params.hourly_rate + params.contract_work_pay;
  const netPay = params.net_pay != null
    ? params.net_pay
    : grossPay - params.income_tax - params.advance_pay - params.labor_insurance - params.fine;
  return {
    grossPay: Math.round(grossPay * 100) / 100,
    netPay: Math.round(netPay * 100) / 100,
  };
}

/**
 * 同步工资发放状态
 * 根据 salary_payments 汇总已付金额，更新 worker_salaries.payment_status
 */
export type SalaryPaymentStatus = 'unpaid' | 'partial' | 'paid' | 'overpaid';
export const LOCKED_SALARY_PAYMENT_STATUSES: SalaryPaymentStatus[] = ['partial', 'paid', 'overpaid'];

export function isSalaryPaymentLocked(status?: string | null): boolean {
  return LOCKED_SALARY_PAYMENT_STATUSES.includes(String(status || '').toLowerCase() as SalaryPaymentStatus);
}

export function calculateSalaryPaymentStatus(netPay: number, paidAmount: number): SalaryPaymentStatus {
  if (paidAmount <= 0) return 'unpaid';
  const difference = Math.round((paidAmount - netPay) * 100) / 100;
  if (Math.abs(difference) <= SALARY_PAYMENT_TOLERANCE) return 'paid';
  if (difference > SALARY_PAYMENT_TOLERANCE) return 'overpaid';
  return 'partial';
}

export function calculateSalaryUnpaidAmount(netPay: number, paidAmount: number): number {
  const difference = Math.round((paidAmount - netPay) * 100) / 100;
  return Math.abs(difference) <= SALARY_PAYMENT_TOLERANCE
    ? 0
    : Math.max(0, -difference);
}

export async function syncSalaryPaymentStatus(salaryId: number): Promise<SalaryPaymentStatus> {
  const client = getSupabaseClient();

  // 优先走数据库函数（与付款写入同一事务；函数未创建时回退下面的 JS 计算）
  try {
    // 先让数据库函数在同一事务里重算一次（函数未创建时忽略，下面还有 JS 计算）。
    // 注意不能直接 return：已部署过的旧函数按 year_month 精确等值匹配，
    // 遇到 2026-05-01 与 2026-05 并存的历史数据会算错，下面统一用归一化月份再校准一次。
    await client.rpc('recalc_salary_payment_status', { p_salary_id: salaryId });
  } catch {
    // 忽略，走回退
  }

  // 获取工资记录
  const { data: salary } = await client
    .from('worker_salaries')
    .select('id, worker_id, project_id, year_month, net_pay')
    .eq('id', salaryId)
    .single();

  if (!salary) return 'unpaid';

  const netPay = parseNumeric(salary.net_pay);

  // 获取该工资的已付金额
  const { data: payments } = await client
    .from('salary_payments')
    .select('payment_amount')
    .eq('salary_id', salaryId);

  let totalPaid = (payments || []).reduce((sum: number, p: SalaryPaymentLikeRow) => sum + parseNumeric(p.payment_amount), 0);

  if (salary.worker_id && salary.project_id && salary.year_month) {
    // unlinked 发放（无 salary_id）按该维度工资单数均分，与 worker-salaries GET 显示一致（避免重复计算）。
    // 月份按 YYYY-MM 归一比较，兼容历史上 2026-05-01 / 2026-05 混存。
    const monthKey = normalizeSalaryMonth(salary.year_month);
    const siblingSalaries = await fetchAllRows<WorkerSalaryLikeRow>(
      client,
      'worker_salaries',
      'id, year_month',
      (q) => q.eq('worker_id', salary.worker_id).eq('project_id', salary.project_id),
    );
    const keyCount = Math.max(
      1,
      siblingSalaries.filter((item) => normalizeSalaryMonth(item.year_month) === monthKey).length,
    );

    const unlinkedRows = await fetchAllRows<SalaryPaymentLikeRow>(
      client,
      'salary_payments',
      'payment_amount, year_month',
      (q) => q
        .is('salary_id', null)
        .eq('worker_id', salary.worker_id)
        .eq('project_id', salary.project_id),
    );
    const unlinkedPayments = unlinkedRows.filter(
      (item) => normalizeSalaryMonth(item.year_month) === monthKey,
    );

    totalPaid += (unlinkedPayments.reduce(
      (sum: number, p: SalaryPaymentLikeRow) => sum + parseNumeric(p.payment_amount),
      0
    )) / keyCount;
  }

  const newStatus = calculateSalaryPaymentStatus(netPay, totalPaid);

  // 更新状态
  await client
    .from('worker_salaries')
    .update({ payment_status: newStatus })
    .eq('id', salaryId);

  return newStatus;
}

/**
 * 批量同步工资发放状态
 */
export async function syncAllSalaryPaymentStatus(): Promise<void> {
  const client = getSupabaseClient();

  // 获取所有工资记录（分页拉全量，避免 1000 行截断导致状态误判）
  const salaries = await fetchAllRows<WorkerSalaryLikeRow>(
    client,
    'worker_salaries',
    'id, worker_id, project_id, year_month, net_pay, payment_status',
  );

  if (!salaries || salaries.length === 0) return;

  // 获取所有发放记录（分页拉全量）
  const payments = await fetchAllRows<SalaryPaymentLikeRow>(
    client,
    'salary_payments',
    'salary_id, worker_id, project_id, year_month, payment_amount',
  );

  // 按 salary_id 汇总已付金额
  const paidMap = new Map<number, number>();
  const unlinkedPaidMap = new Map<string, number>();
  (payments || []).forEach((p: SalaryPaymentLikeRow) => {
    const amount = parseNumeric(p.payment_amount);
    if (p.salary_id) {
      const current = paidMap.get(p.salary_id) || 0;
      paidMap.set(p.salary_id, current + amount);
      return;
    }

    if (p.worker_id && p.project_id && p.year_month) {
      const key = salaryPaymentMatchKey(p);
      unlinkedPaidMap.set(key, (unlinkedPaidMap.get(key) || 0) + amount);
    }
  });

  // 统计同 worker+项目+月份 维度的工资单数（unlinked 均分用，与 worker-salaries GET 一致）
  const keyCountMap = new Map<string, number>();
  (salaries || []).forEach((s: WorkerSalaryLikeRow) => {
    const key = salaryPaymentMatchKey(s);
    keyCountMap.set(key, (keyCountMap.get(key) || 0) + 1);
  });

  // 逐条更新
  const statusToIds = new Map<string, number[]>();
  for (const salary of salaries) {
    const netPay = parseNumeric(salary.net_pay);
    const key = salaryPaymentMatchKey(salary);
    const keyCount = keyCountMap.get(key) || 1;
    const totalPaid = (paidMap.get(Number(salary.id)) || 0) + ((unlinkedPaidMap.get(key) || 0) / keyCount);
    const newStatus = calculateSalaryPaymentStatus(netPay, totalPaid);
    const prevStatus = String((salary as unknown as { payment_status?: string | null }).payment_status || '');
    if (newStatus === prevStatus) continue;
    const list = statusToIds.get(newStatus) || [];
    list.push(Number(salary.id));
    statusToIds.set(newStatus, list);
  }
  for (const [status, ids] of statusToIds.entries()) {
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const { error } = await client.from('worker_salaries').update({ payment_status: status }).in('id', chunk);
      if (error) throw new Error(error.message);
    }
  }
}

// ========== 供应商成本链路 ==========

// L6 修复：合同付款比例默认值唯一真源（纯常量模块，client 组件也可安全导入）
import { DEFAULT_PAYMENT_RATIOS } from '@/lib/payment-ratios';
export { DEFAULT_PAYMENT_RATIOS };

/**
 * P0-2 限价过程控制：结算单价超限校验（纯函数，可单测）
 * - 无限价（limitPrice 为空或 ≤0）→ 不拦截（保持现状兼容，历史分项无 limit_price）
 * - 超限返回 overLimit=true + 超限比例（保留 1 位小数）
 */
export function validateSettlementLimitPrice(params: {
  unitPrice: number;
  limitPrice?: number | string | null;
}): { overLimit: boolean; overRatio: number } {
  const limit = parseNumeric(params.limitPrice);
  if (limit <= 0) return { overLimit: false, overRatio: 0 };
  const ratio = limit > 0 ? ((params.unitPrice - limit) / limit) * 100 : 0;
  return {
    overLimit: params.unitPrice > limit,
    overRatio: Math.round(ratio * 10) / 10,
  };
}

/**
 * 计算结算单应付金额
 * 应付金额 = 结算金额 × 合同付款比例（根据结算类型选择不同比例）
 */
export function calculatePayableAmount(
  settlementAmount: number,
  settlementType: string,
  contract: {
    payment_ratio_active?: number;
    payment_ratio_complete?: number;
    payment_ratio_final?: number;
  }
): number {
  let ratio: number;
  switch (settlementType) {
    case 'progress':
      ratio = contract.payment_ratio_active ?? DEFAULT_PAYMENT_RATIOS.active;
      break;
    case 'milestone':
      ratio = contract.payment_ratio_complete ?? DEFAULT_PAYMENT_RATIOS.complete;
      break;
    case 'final':
      ratio = contract.payment_ratio_final ?? DEFAULT_PAYMENT_RATIOS.final;
      break;
    default:
      ratio = contract.payment_ratio_active ?? DEFAULT_PAYMENT_RATIOS.active;
  }
  return Math.round(settlementAmount * ratio / 100 * 100) / 100;
}

/**
 * 获取合同下的已付总额
 */
type SupplierSettlementLikeRow = {
  id?: number | null;
  contract_id?: number | null;
  settlement_amount?: unknown;
  payable_amount?: unknown;
  status?: string | null;
  settlement_date?: string | null;
  created_at?: string | null;
  settlement_type?: string | null;
};

type SupplierPaymentLikeRow = {
  id?: number | null;
  contract_id?: number | null;
  payment_amount?: unknown;
  status?: string | null;
  payment_date?: string | null;
  created_at?: string | null;
};

export type SupplierSettlementCumulative = {
  totalAmount: number;
  totalPayable: number;
  paidAmount: number;
  progressPending: number;
  finalPending: number;
};

export type SupplierSettlementSummary = {
  totalSettlements: number;
  totalAmount: number;
  totalPayable: number;
  totalFinalPayable: number;
  totalPaid: number;
  totalProgressPending: number;
  totalFinalPending: number;
  hasFinalSettlement: boolean;
};

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function getDateKey(value?: string | null, fallback?: string | null) {
  return String(value || fallback || '').split('T')[0] || '9999-12-31';
}

function compareSettlementRowsAsc(a: SupplierSettlementLikeRow, b: SupplierSettlementLikeRow) {
  const dateCompare = getDateKey(a.settlement_date, a.created_at).localeCompare(getDateKey(b.settlement_date, b.created_at));
  if (dateCompare !== 0) return dateCompare;
  const createdCompare = String(a.created_at || '').localeCompare(String(b.created_at || ''));
  if (createdCompare !== 0) return createdCompare;
  return parseNumeric(a.id) - parseNumeric(b.id);
}

function isBlankAmount(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

function getSupplierSettlementPayableBase(settlement: Pick<SupplierSettlementLikeRow, 'payable_amount' | 'settlement_amount'>): number {
  return isBlankAmount(settlement.payable_amount)
    ? parseNumeric(settlement.settlement_amount)
    : parseNumeric(settlement.payable_amount);
}

function comparePaymentRowsAsc(
  a: { dateKey: string; createdAt: string; id: number },
  b: { dateKey: string; createdAt: string; id: number }
) {
  const dateCompare = a.dateKey.localeCompare(b.dateKey);
  if (dateCompare !== 0) return dateCompare;
  const createdCompare = a.createdAt.localeCompare(b.createdAt);
  if (createdCompare !== 0) return createdCompare;
  return a.id - b.id;
}

export function isFinalSettlementType(type?: string | null) {
  const normalized = String(type || '').trim().toLowerCase();
  return (
    normalized === 'final' ||
    normalized === 'complete' ||
    normalized === 'completed' ||
    normalized.includes('结算完') ||
    normalized.includes('最终') ||
    normalized.includes('总结') ||
    normalized.includes('决算')
  );
}

export function summarizeSupplierSettlementRows(
  settlements: SupplierSettlementLikeRow[],
  payments: SupplierPaymentLikeRow[] = []
): SupplierSettlementSummary {
  const activeSettlements = (settlements || []).filter((settlement) => isReviewedStatus(settlement.status));
  const effectivePayments = (payments || []).filter((payment) => isEffectiveSupplierPaymentStatus(payment.status));
  const totalAmount = roundMoney(activeSettlements.reduce((sum, settlement) => sum + parseNumeric(settlement.settlement_amount), 0));
  const totalPayable = roundMoney(activeSettlements.reduce((sum, settlement) => sum + getSupplierSettlementPayableBase(settlement), 0));
  const totalPaid = roundMoney(effectivePayments.reduce((sum, payment) => sum + parseNumeric(payment.payment_amount), 0));

  return {
    totalSettlements: activeSettlements.length,
    totalAmount,
    totalPayable,
    totalFinalPayable: totalAmount,
    totalPaid,
    totalProgressPending: Math.max(0, roundMoney(totalPayable - totalPaid)),
    totalFinalPending: Math.max(0, roundMoney(totalAmount - totalPaid)),
    hasFinalSettlement: activeSettlements.some((settlement) => isFinalSettlementType(settlement.settlement_type)),
  };
}

export function buildSupplierSettlementCumulativeMap(
  settlements: SupplierSettlementLikeRow[],
  payments: SupplierPaymentLikeRow[] = []
): Map<number, SupplierSettlementCumulative> {
  const timelineBySettlementId = new Map<number, SupplierSettlementCumulative>();
  const settlementsByContract = new Map<number, SupplierSettlementLikeRow[]>();
  const paymentsByContract = new Map<number, Array<{ id: number; amount: number; dateKey: string; createdAt: string }>>();

  (payments || [])
    .filter((payment) => isEffectiveSupplierPaymentStatus(payment.status))
    .forEach((payment) => {
      const contractId = Number(payment.contract_id || 0);
      if (!contractId) return;
      const rows = paymentsByContract.get(contractId) || [];
      rows.push({
        id: Number(payment.id || 0),
        amount: parseNumeric(payment.payment_amount),
        dateKey: getDateKey(payment.payment_date, payment.created_at),
        createdAt: String(payment.created_at || ''),
      });
      paymentsByContract.set(contractId, rows);
    });

  paymentsByContract.forEach((rows) => rows.sort(comparePaymentRowsAsc));

  (settlements || [])
    .filter((settlement) => isReviewedStatus(settlement.status))
    .forEach((settlement) => {
      const contractId = Number(settlement.contract_id || 0);
      if (!contractId) return;
      const rows = settlementsByContract.get(contractId) || [];
      rows.push(settlement);
      settlementsByContract.set(contractId, rows);
    });

  settlementsByContract.forEach((rows, contractId) => {
    const contractPayments = paymentsByContract.get(contractId) || [];
    const sortedRows = [...rows].sort(compareSettlementRowsAsc);
    let totalAmount = 0;
    let totalPayable = 0;
    let runningPaid = 0;
    let paymentIndex = 0;

    sortedRows.forEach((settlement) => {
      totalAmount = roundMoney(totalAmount + parseNumeric(settlement.settlement_amount));
      totalPayable = roundMoney(totalPayable + getSupplierSettlementPayableBase(settlement));
      const settlementDateKey = getDateKey(settlement.settlement_date, settlement.created_at);

      // 最终结算：该合同后到的付款也应计入「已付」；进度结算：只计入结算日之前的付款
      const isFinalSettlement = isFinalSettlementType(settlement.settlement_type);
      while (
        paymentIndex < contractPayments.length
        && (isFinalSettlement || contractPayments[paymentIndex].dateKey <= settlementDateKey)
      ) {
        runningPaid = roundMoney(runningPaid + contractPayments[paymentIndex].amount);
        paymentIndex += 1;
      }

      timelineBySettlementId.set(Number(settlement.id || 0), {
        totalAmount,
        totalPayable,
        paidAmount: runningPaid,
        progressPending: Math.max(0, roundMoney(totalPayable - runningPaid)),
        finalPending: Math.max(0, roundMoney(totalAmount - runningPaid)),
      });
    });
  });

  return timelineBySettlementId;
}

export async function getContractPaidAmount(contractId: number): Promise<number> {
  const client = getSupabaseClient();
  const { data: payments } = await client
    .from('supplier_payments')
    .select('payment_amount, status')
    .eq('contract_id', contractId);

  return ((payments || []) as SupplierPaymentAmountRow[])
    .filter((p) => isEffectiveSupplierPaymentStatus(p.status))
    .reduce((sum, p) => sum + parseNumeric(p.payment_amount), 0);
}

/**
 * 获取合同下的结算总额（履约应付 + 决算应付）
 */
export async function getContractSettlementSummary(contractId: number) {
  const client = getSupabaseClient();

  const { data: settlements } = await client
    .from('supplier_settlements')
    .select('settlement_amount, payable_amount, status')
    .eq('contract_id', contractId);

  const summary = summarizeSupplierSettlementRows((settlements || []) as SupplierSettlementLikeRow[]);

  return {
    totalSettlement: summary.totalAmount,
    totalPayable: summary.totalPayable,
  };
}

/**
 * 校验供应商付款是否超过未付余额
 * @returns { valid: boolean, unpaidBalance: number, message: string }
 */
export async function validateSupplierPayment(params: {
  contract_id: number;
  payment_amount: number;
  exclude_payment_id?: number; // 编辑场景排除自身
}): Promise<{ valid: boolean; unpaidBalance: number; message: string; warning?: string }> {
  const client = getSupabaseClient();

  // 获取合同
  const { data: contract } = await client
    .from('supplier_contracts')
    .select('id, contract_name, payment_ratio_active, payment_ratio_complete, payment_ratio_final')
    .eq('id', params.contract_id)
    .single();

  if (!contract) {
    return { valid: false, unpaidBalance: 0, message: '合同不存在' };
  }

  // 获取已付金额
  const paidQuery = client
    .from('supplier_payments')
    .select('id, payment_amount, status')
    .eq('contract_id', params.contract_id);

  const { data: existingPayments } = await paidQuery;

  const totalPaid = ((existingPayments || []) as SupplierPaymentAmountRow[]).reduce((sum, p) => {
    if (params.exclude_payment_id && p.id === params.exclude_payment_id) return sum;
    if (!isEffectiveSupplierPaymentStatus(p.status)) return sum;
    return sum + parseNumeric(p.payment_amount);
  }, 0);

  // 获取应付金额（履约应付 = 各期结算金额 × 付款比例之和）
  const { totalPayable } = await getContractSettlementSummary(params.contract_id);

  const unpaidBalance = totalPayable - totalPaid;

  // 软校验：付款超过未付余额时不再硬阻断（支持预付/借款/结算单尚未录入等场景），仅给出警告
  if (params.payment_amount > unpaidBalance) {
    return {
      valid: true,
      unpaidBalance,
      message: '',
      warning: `付款金额超过未付余额（履约应付: ¥${totalPayable.toLocaleString()}, 已付: ¥${totalPaid.toLocaleString()}, 未付: ¥${unpaidBalance.toLocaleString()}）。请确认是预付、借款或结算单尚未录入。`,
    };
  }

  return { valid: true, unpaidBalance, message: '' };
}

// ========== 甲方资金链路 ==========

/**
 * 获取项目的报量总额（已审核）
 */
/**
 * 校验供应商付款是否超过单张结算单的应付余额
 */
export async function validateSupplierSettlementPayment(params: {
  settlement_id: number;
  payment_amount: number;
  exclude_payment_id?: number;
}): Promise<{ valid: boolean; unpaidBalance: number; message: string; warning?: string }> {
  const client = getSupabaseClient();

  const { data: settlement } = await client
    .from('supplier_settlements')
    .select('id, settlement_amount, payable_amount, status')
    .eq('id', params.settlement_id)
    .single();

  if (!settlement) {
    return { valid: false, unpaidBalance: 0, message: '结算单不存在' };
  }

  if (isVoidedStatus(settlement.status)) {
    return { valid: false, unpaidBalance: 0, message: '结算单已作废，不能付款' };
  }
  if (!isReviewedStatus(settlement.status)) {
    return { valid: false, unpaidBalance: 0, message: '结算单尚未审核通过，不能直接关联付款。可先审核结算单，或改为合同级预付款记录。' };
  }

  let paymentQuery = client
    .from('supplier_payments')
    .select('id, payment_amount, status')
    .eq('settlement_id', params.settlement_id);

  if (params.exclude_payment_id) {
    paymentQuery = paymentQuery.neq('id', params.exclude_payment_id);
  }

  const { data: payments } = await paymentQuery;
  const totalPaid = ((payments || []) as SupplierPaymentAmountRow[])
    .filter((p) => isEffectiveSupplierPaymentStatus(p.status))
    .reduce((sum, p) => sum + parseNumeric(p.payment_amount), 0);
  const payableAmount = getSupplierSettlementPayableBase(settlement as SupplierSettlementLikeRow);
  const unpaidBalance = payableAmount - totalPaid;

  // 软校验：超过单张结算单未付余额不再硬阻断，仅警告（可能为跨结算单付款/预付）
  if (params.payment_amount > unpaidBalance) {
    return {
      valid: true,
      unpaidBalance,
      message: '',
      warning: `付款金额超过该结算单未付余额（应付: ¥${payableAmount.toLocaleString()}, 已付: ¥${totalPaid.toLocaleString()}, 未付: ¥${unpaidBalance.toLocaleString()}）。`,
    };
  }

  return { valid: true, unpaidBalance, message: '' };
}

/** 甲方收入统一口径（D3）：invoice → settlement → report（与 data-aggregation 一致，避免多处 fallback 顺序不同） */
export function resolveReportedIncome(invoice?: unknown, settlement?: unknown, report?: unknown): number {
  return parseNumeric(invoice) || parseNumeric(settlement) || parseNumeric(report) || 0;
}

export async function getProjectReportedAmount(projectId: number): Promise<{
  totalSettlement: number;  // 结算金额（报量录入金额即结算额；settlement_amount 为空时取 report_amount）
  totalInvoice: number;     // 开票金额
  totalReported: number;    // 收入口径（invoice → settlement → report）
}> {
  const client = getSupabaseClient();
  const { data: reports } = await client
    .from('client_reports')
    .select('report_amount, settlement_amount, invoice_amount, status')
    .eq('project_id', projectId);

  const activeReports = (reports || []).filter((r: ClientReportLikeRow) => !isVoidedStatus(r.status));

  return {
    // 业务口径：甲方报量录入的金额即为已结算金额，不存在“未确认”状态；
    // settlement_amount 为空时回退取报量金额 report_amount（与报量页/月报统计口径一致）
    totalSettlement: activeReports.reduce(
      (sum: number, r: ClientReportLikeRow) =>
        sum + (parseNumeric(r.settlement_amount) || parseNumeric(r.report_amount)),
      0,
    ),
    totalInvoice: activeReports.reduce((sum: number, r: ClientReportLikeRow) => sum + parseNumeric(r.invoice_amount), 0),
    totalReported: activeReports.reduce(
      (sum: number, r: ClientReportLikeRow) =>
        sum + resolveReportedIncome(r.invoice_amount, r.settlement_amount, r.report_amount),
      0,
    ),
  };
}

function salaryPaymentMatchKey(record: {
  worker_id?: number | null;
  project_id?: number | null;
  year_month?: string | null;
}) {
  return `${Number(record.worker_id || 0)}:${Number(record.project_id || 0)}:${normalizeSalaryMonth(record.year_month)}`;
}

/**
 * 获取项目的已回款总额
 */
export async function getProjectPaidAmount(
  projectId: number,
  excludePaymentId?: number
): Promise<number> {
  const client = getSupabaseClient();

  let query = client
    .from('client_payments')
    .select('id, payment_amount, status')
    .eq('project_id', projectId)
    .or('status.is.null,status.neq.voided');

  if (excludePaymentId) {
    query = query.neq('id', excludePaymentId);
  }

  const { data: payments } = await query;

  return (payments || [])
    .filter((p: ClientPaymentLikeRow) => isEffectiveClientPaymentStatus(p.status))
    .reduce((sum: number, p: ClientPaymentLikeRow) => sum + parseNumeric(p.payment_amount), 0);
}

/**
 * 校验甲方付款是否超过未回款余额
 * @returns { valid: boolean, unpaidBalance: number, message: string }
 */
export async function validateClientPayment(params: {
  project_id: number;
  payment_amount: number;
  exclude_payment_id?: number;
}): Promise<{ valid: boolean; unpaidBalance: number; message: string }> {
  // 业务口径：甲方报量录入金额即已结算金额，totalSettlement 已包含 settlement_amount 为空时回退 report_amount 的单子
  const { totalSettlement } = await getProjectReportedAmount(params.project_id);
  const totalPaid = await getProjectPaidAmount(params.project_id, params.exclude_payment_id);
  const unpaidBalance = totalSettlement - totalPaid;

  if (params.payment_amount > unpaidBalance && totalSettlement > 0) {
    return {
      valid: false,
      unpaidBalance,
      message: `付款金额超过未回款余额。结算金额: ¥${totalSettlement.toLocaleString()}, 已回款: ¥${totalPaid.toLocaleString()}, 未回款: ¥${unpaidBalance.toLocaleString()}`,
    };
  }

  return { valid: true, unpaidBalance, message: '' };
}

// ========== 状态流转 ==========
// 状态常量与判定统一真源：review-status.ts（纯函数、前端安全，避免双份实现漂移）
export {
  REVIEW_STATUS,
  normalizeReviewStatus,
  isReviewedStatus,
  isVoidedStatus,
  isEffectiveSupplierPaymentStatus,
} from '@/lib/review-status';
export type { ReviewStatus } from '@/lib/review-status';

export function isAllowedReviewStatus(status?: string | null): status is ReviewStatus {
  return (
    status === REVIEW_STATUS.DRAFT ||
    status === REVIEW_STATUS.REVIEWED ||
    status === REVIEW_STATUS.VOIDED
  );
}

export function isEffectiveClientPaymentStatus(status?: string | null): boolean {
  return status === 'completed' || isReviewedStatus(status);
}

export function isPendingClientPaymentStatus(status?: string | null): boolean {
  return status === 'pending' || status === REVIEW_STATUS.DRAFT;
}

export function isInactiveClientPaymentStatus(status?: string | null): boolean {
  return status === 'cancelled' || isVoidedStatus(status);
}

export function isInactiveSupplierPaymentStatus(status?: string | null): boolean {
  return status === 'cancelled' || isVoidedStatus(status);
}

/**
 * 校验状态流转是否合法
 * draft → reviewed ✓（审核）
 * reviewed → draft ✓（反审核/撤销审核）
 * draft → voided ✓（作废）
 * reviewed → voided ✓（作废已审核记录）
 * voided → any ✗（已作废不可变更）
 */
export function validateStatusTransition(
  currentStatus: string,
  targetStatus: string
): { valid: boolean; message: string } {
  if (!isAllowedReviewStatus(targetStatus)) {
    return { valid: false, message: '目标状态不合法' };
  }

  const current = normalizeReviewStatus(currentStatus);
  const target = normalizeReviewStatus(targetStatus);

  if (current === REVIEW_STATUS.VOIDED) {
    return { valid: false, message: '已作废的记录不可变更' };
  }
  if (current === target) {
    return { valid: false, message: '状态未变更' };
  }
  return { valid: validTransitions(current, target), message: '' };
}

function validTransitions(from: string, to: string): boolean {
  const allowed: Record<string, string[]> = {
    draft: ['reviewed', 'voided'],
    reviewed: ['draft', 'voided'],
  };
  return (allowed[from] || []).includes(to);
}

// ========== 成本利润计算 ==========

export interface ProjectCostCalculation {
  projectId: number;
  projectName: string;
  contractAmount: number;
  // 收入
  invoiceAmount: number;       // 开票金额
  visaAmount: number;          // 签证金额
  taxableIncome: number;       // 含税收入 = 开票 + 签证
  untaxedIncome: number;       // 不含税收入
  taxAmount: number;           // 税费
  // 成本
  settlementAmount: number;    // 供应商结算（材料机械）
  salaryAmount: number;        // 工人工资（人工费）
  expenseAmount: number;       // 综合费用
  miscMaterialAmount: number;  // 零星材料
  totalCost: number;           // 总成本 = 材料机械 + 人工费 + 综合费用 + 税费 + 零星材料
  // 利润
  profit: number;
  profitRate: number;
  // 占比
  laborCostRate: number;
  expenseRate: number;
  taxRate: number;
  miscMaterialRate: number;
  // 资金
  clientPaidAmount: number;    // 甲方已回款
  supplierPaidAmount: number;  // 供应商已付款
  workerPaidAmount: number;    // 工人已发工资
}

/**
 * 计算单个项目的成本利润数据
 * 所有金额从源数据自动汇总，不手工录入核心金额
 */
export async function calculateProjectCost(projectId: number): Promise<ProjectCostCalculation | null> {
  const client = getSupabaseClient();

  // 获取项目
  const { data: project } = await client
    .from('projects')
    .select('id, name, contract_amount, tax_rate')
    .eq('id', projectId)
    .single();

  if (!project) return null;

  const projectTaxRate = parseNumeric(project.tax_rate || '9');

  // 1. 甲方报量 → 开票金额 & 税费（仅已审核）
  const { data: clientReports } = await client
    .from('client_reports')
    .select('invoice_amount, tax_rate')
    .eq('project_id', projectId)
    .or('status.is.null,status.neq.voided');

  let invoiceAmount = 0;
  let taxFromInvoice = 0;
  let untaxedIncome = 0;
  (clientReports || []).forEach((r: ClientReportLikeRow) => {
    const inv = parseNumeric(r.invoice_amount);
    const tr = parseNumeric(r.tax_rate) || projectTaxRate;
    invoiceAmount += inv;
    const taxInfo = calculateTaxInfo(inv, tr);
    taxFromInvoice += taxInfo.taxAmount;
    untaxedIncome += taxInfo.untaxedIncome;
  });

  // 2. 签证（仅已完成的）
  const { data: visas } = await client
    .from('visas')
    .select('visa_amount')
    .eq('project_id', projectId)
    .in('status', [...VISA_DONE_STATUSES]);

  const visaAmount = (visas || []).reduce((sum: number, v: VisaLikeRow) => sum + parseNumeric(v.visa_amount), 0);

  // 3. 供应商结算（正式成本仅统计已审核）
  const { data: contracts } = await client
    .from('supplier_contracts')
    .select('id')
    .eq('project_id', projectId);

  const contractIds = (contracts || []).map((c: ContractLikeRow) => c.id);

  let settlementAmount = 0;
  if (contractIds.length > 0) {
    const { data: settlements } = await client
      .from('supplier_settlements')
      .select('settlement_amount, status')
      .in('contract_id', contractIds);

    settlementAmount = (settlements || [])
      .filter((s: SupplierSettlementLikeRow2) => isReviewedStatus(s.status))
      .reduce((sum: number, s: SupplierSettlementLikeRow2) => sum + parseNumeric(s.settlement_amount), 0);
  }

  // 4. 工人工资（应发工资总额）
  // L5 修复（P0-1）：排除班组分账自动生成的工资（source='team_settlement'），
  // 其金额已包含在班组结算成本 teamSettlementAmount 中，再叠加会双重计算人工成本。
  // 分页取全量：单个项目跨年度工资单也可能超过 1000 行。
  const salaries = await fetchAllRows<WorkerSalaryLikeRow>(
    client,
    'worker_salaries',
    'gross_pay',
    (q) => q.eq('project_id', projectId).or('source.is.null,source.neq.team_settlement'),
  );

  const workerSalaryAmount = salaries.reduce((sum: number, s: WorkerSalaryLikeRow) => sum + parseNumeric(s.gross_pay), 0);
  let teamSettlementAmount = 0;
  try {
    const { data: teamSettlements, error: teamSettlementError } = await client
      .from('team_settlements')
      .select('id,status')
      .eq('project_id', projectId);
    if (teamSettlementError) throw teamSettlementError;

    const settlementIds = (teamSettlements || [])
      .filter((settlement: TeamSettlementLikeRow) => !isVoidedStatus(settlement.status))
      .map((settlement: TeamSettlementLikeRow) => Number(settlement.id))
      .filter(Boolean);

    if (settlementIds.length > 0) {
      const { data: teamItems, error: teamItemsError } = await client
        .from('team_settlement_items')
        .select('amount')
        .in('settlement_id', settlementIds);
      if (teamItemsError) throw teamItemsError;
      teamSettlementAmount = (teamItems || []).reduce((sum: number, item: TeamSettlementItemLikeRow) => sum + parseNumeric(item.amount), 0);
    }
  } catch (error: unknown) {
    const err = error as { message?: string } | null;
    const message = String(err?.message || '').toLowerCase();
    if (!message.includes('team_settlements') && !message.includes('team_settlement_items') && !message.includes('schema cache')) {
      throw error;
    }
  }
  const salaryAmount = workerSalaryAmount + teamSettlementAmount;

  // 5. 综合费用（正式成本仅统计已审核）
  const { data: expenses } = await client
    .from('comprehensive_expenses')
    .select('amount')
    .eq('project_id', projectId)
    .eq('status', REVIEW_STATUS.REVIEWED);

  const expenseAmount = (expenses || []).reduce((sum: number, e: ExpenseLikeRow) => sum + parseNumeric(e.amount), 0);

  // 6. 零星材料（正式成本仅统计已审核）—— 零星材料是行数最多的大表之一，必须分页取全量
  const miscMaterials = await fetchAllRows<MiscMaterialLikeRow>(
    client,
    'miscellaneous_materials',
    'quantity, unit_price',
    (q) => q.eq('project_id', projectId).eq('status', REVIEW_STATUS.REVIEWED),
  );

  const miscMaterialAmount = miscMaterials.reduce(
    (sum: number, m: MiscMaterialLikeRow) => sum + calculateMiscellaneousMaterialAmount(m.quantity, m.unit_price),
    0,
  );

  // 汇总计算
  const taxableIncome = invoiceAmount + visaAmount;
  const totalCost = settlementAmount + salaryAmount + expenseAmount + taxFromInvoice + miscMaterialAmount;
  const profit = taxableIncome - totalCost;
  const profitRate = taxableIncome > 0 ? (profit / taxableIncome) * 100 : 0;

  // 资金
  const clientPaidAmount = await getProjectPaidAmount(projectId);
  
  let supplierPaidAmount = 0;
  const supplierPaymentMapById = new Map<number, SupplierPaymentAmountRow>();
  if (contractIds.length > 0) {
    const { data: supplierPayments } = await client
      .from('supplier_payments')
      .select('id, payment_amount, status')
      .in('contract_id', contractIds);
    (supplierPayments || [])
      .filter((p: SupplierPaymentAmountRow) => isEffectiveSupplierPaymentStatus(p.status))
      .forEach((payment: SupplierPaymentAmountRow) => {
        const id = Number(payment.id);
        if (Number.isFinite(id) && id > 0) {
          supplierPaymentMapById.set(id, payment);
        }
      });
  }

  const { data: projectSupplierPayments } = await client
    .from('supplier_payments')
    .select('id, payment_amount, status')
    .eq('project_id', projectId);
  (projectSupplierPayments || [])
    .filter((p: SupplierPaymentAmountRow) => isEffectiveSupplierPaymentStatus(p.status))
    .forEach((payment: SupplierPaymentAmountRow) => {
      const id = Number(payment.id);
      if (Number.isFinite(id) && id > 0) {
        supplierPaymentMapById.set(id, payment);
      }
    });
  supplierPaidAmount = Array.from(supplierPaymentMapById.values())
    .reduce((sum: number, p: SupplierPaymentAmountRow) => sum + parseNumeric(p.payment_amount), 0);

  // 工资发放已有 1600+ 行，单个项目也可能超过 1000 行，统计已发必须分页取全量
  const salaryPayments = await fetchAllRows<SalaryPaymentLikeRow>(
    client,
    'salary_payments',
    'payment_amount',
    (q) => q.eq('project_id', projectId),
  );
  const workerPaidAmount = salaryPayments.reduce((sum: number, p: SalaryPaymentLikeRow) => sum + parseNumeric(p.payment_amount), 0);

  return {
    projectId,
    projectName: project.name,
    contractAmount: parseNumeric(project.contract_amount),
    invoiceAmount,
    visaAmount,
    taxableIncome,
    untaxedIncome,
    taxAmount: taxFromInvoice,
    settlementAmount,
    salaryAmount,
    expenseAmount,
    miscMaterialAmount,
    totalCost,
    profit,
    profitRate: Math.round(profitRate * 100) / 100,
    laborCostRate: totalCost > 0 ? Math.round((salaryAmount / totalCost) * 10000) / 100 : 0,
    expenseRate: totalCost > 0 ? Math.round((expenseAmount / totalCost) * 10000) / 100 : 0,
    taxRate: totalCost > 0 ? Math.round((taxFromInvoice / totalCost) * 10000) / 100 : 0,
    miscMaterialRate: totalCost > 0 ? Math.round((miscMaterialAmount / totalCost) * 10000) / 100 : 0,
    clientPaidAmount,
    supplierPaidAmount,
    workerPaidAmount,
  };
}

type ResidualSettlementRow = {
  id: number;
  contract_id?: number | string | null;
  settlement_type?: string | null;
  settlement_amount?: number | string | null;
  payable_amount?: number | string | null;
  settlement_date?: string | null;
  created_at?: string | null;
};

/**
 * 决算（最终结算）的「应付」应为尾款：合同累计结算金额 − 之前结算的应付累计，
 * 而不是决算金额 × 100%（那会把按比例付过的进度款重复计入）。
 * 返回新的数组（payable_amount 已调整），不修改入参。
 */
export function applyFinalSettlementResidualPayable<T extends ResidualSettlementRow>(rows: T[]): T[] {
  const byContract = new Map<number, T[]>();
  (rows || []).forEach((row) => {
    const contractId = Number(row.contract_id) || 0;
    if (!contractId) return;
    const list = byContract.get(contractId) || [];
    list.push(row);
    byContract.set(contractId, list);
  });

  const payableById = new Map<number, number>();
  byContract.forEach((list) => {
    const sorted = [...list].sort((a, b) => {
      const dateA = String(a.settlement_date || a.created_at || '');
      const dateB = String(b.settlement_date || b.created_at || '');
      if (dateA !== dateB) return dateA.localeCompare(dateB);
      return Number(a.id) - Number(b.id);
    });
    let cumulativeAmount = 0;
    let cumulativePayable = 0;
    sorted.forEach((row) => {
      const amount = parseNumeric(row.settlement_amount);
      const storedPayable = isBlankAmount(row.payable_amount) ? amount : parseNumeric(row.payable_amount);
      let payable = storedPayable;
      if (isFinalSettlementType(row.settlement_type)) {
        cumulativeAmount = roundMoney(cumulativeAmount + amount);
        payable = Math.max(0, roundMoney(cumulativeAmount - cumulativePayable));
      } else {
        cumulativeAmount = roundMoney(cumulativeAmount + amount);
      }
      cumulativePayable = roundMoney(cumulativePayable + payable);
      payableById.set(Number(row.id), payable);
    });
  });

  return (rows || []).map((row) => {
    const adjusted = payableById.get(Number(row.id));
    return adjusted == null
      ? row
      : ({ ...row, payable_amount: adjusted } as T);
  });
}
