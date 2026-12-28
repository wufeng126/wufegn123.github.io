/**
 * 工资链路（花名册 → 月度工资 → 工资发放）的统一计算口径。
 *
 * 数据健康检查、明细下钻和工资发放状态重算共用同一套纯函数，避免各处实现偏差。
 * 口径（与 src/app/api/worker-salaries/route.ts 的 GET 保持一致）：
 * - 已发金额 = 直接挂在该工资单上的发放（salary_id）+ 同工人/同项目/同月份未挂工资单发放按工资单数均摊；
 * - 月份先归一成 YYYY-MM 再比较（兼容 2026-05-01 / 2026-05 / 2026/05 混存）；
 * - 差额绝对值 ≤ 3 元视为已发清。
 */
import { SALARY_PAYMENT_TOLERANCE, normalizeSalaryMonth } from '@/lib/salary-payment-rules';

export type ReconciledPaymentStatus = 'unpaid' | 'partial' | 'paid' | 'overpaid';

export type SalaryRowLike = {
  id: unknown;
  worker_id?: unknown;
  project_id?: unknown;
  year_month?: unknown;
  net_pay?: unknown;
  payment_status?: unknown;
  /**
   * 工资来源：'team_settlement' 表示由班组结算分账自动生成。
   * 这类工资单按班组所在项目挂账（分账工人不必在项目花名册里），
   * 做「工资单项目 vs 花名册归属」核对时需要排除。
   */
  source?: unknown;
};

export type SalaryPaymentRowLike = {
  id?: unknown;
  salary_id?: unknown;
  worker_id?: unknown;
  project_id?: unknown;
  year_month?: unknown;
  payment_amount?: unknown;
  payment_type?: unknown;
};

/**
 * 工资单是否来自「班组结算分账」。
 * 班组结算分账生成的工资单按班组所在项目挂账，分账工人不必在项目花名册/调动记录里，
 * 因此做「工资单项目 vs 工人花名册归属」核对时必须排除，否则会误报为归属不一致。
 */
export function isTeamSettlementSalary(salary: { source?: unknown }): boolean {
  return String(salary.source ?? '').trim() === 'team_settlement';
}

/** 没有工资单也可以正常录入的发放类型（预支、借支、其他）。 */
export const STANDALONE_SALARY_PAYMENT_TYPES = ['预支款', '借支款', '其他'] as const;

export function isStandaloneSalaryPaymentType(value: unknown): boolean {
  return (STANDALONE_SALARY_PAYMENT_TYPES as readonly string[]).includes(String(value ?? '').trim());
}

/** 花名册 → 工资单 → 发放 归属匹配用的维度键（工人 + 项目 + 归一月份）。 */
export function salaryDimensionKey(row: { worker_id?: unknown; project_id?: unknown; year_month?: unknown }): string {
  return `${Number(row.worker_id) || 0}|${Number(row.project_id) || 0}|${normalizeSalaryMonth(row.year_month)}`;
}

export function calculateReconciledSalaryStatus(netPay: number, paidAmount: number): ReconciledPaymentStatus {
  if (paidAmount <= 0) return 'unpaid';
  const difference = Math.round((paidAmount - netPay) * 100) / 100;
  if (Math.abs(difference) <= SALARY_PAYMENT_TOLERANCE) return 'paid';
  if (difference > SALARY_PAYMENT_TOLERANCE) return 'overpaid';
  return 'partial';
}

export type SalaryReconciliation = {
  paidAmount: number;
  status: ReconciledPaymentStatus;
};

/**
 * 按全部工资单与全部发放记录，重算每张工资单的已发金额（含均摊）与应有的发放状态。
 */
export function reconcileSalaryPayments<T extends SalaryRowLike>(
  salaries: T[],
  payments: SalaryPaymentRowLike[],
): Map<number, SalaryReconciliation> {
  const linkedPaid = new Map<number, number>();
  const unlinkedByKey = new Map<string, number>();
  for (const payment of payments) {
    const amount = Number(payment.payment_amount) || 0;
    const salaryId = Number(payment.salary_id);
    if (salaryId > 0) {
      linkedPaid.set(salaryId, (linkedPaid.get(salaryId) ?? 0) + amount);
      continue;
    }
    if (!Number(payment.worker_id) || !Number(payment.project_id) || !normalizeSalaryMonth(payment.year_month)) {
      continue;
    }
    const key = salaryDimensionKey(payment);
    unlinkedByKey.set(key, (unlinkedByKey.get(key) ?? 0) + amount);
  }

  const salaryCountByKey = new Map<string, number>();
  for (const salary of salaries) {
    const key = salaryDimensionKey(salary);
    salaryCountByKey.set(key, (salaryCountByKey.get(key) ?? 0) + 1);
  }

  const result = new Map<number, SalaryReconciliation>();
  for (const salary of salaries) {
    const id = Number(salary.id);
    if (!id) continue;
    const key = salaryDimensionKey(salary);
    const count = salaryCountByKey.get(key) ?? 1;
    const unlinkedShare = (unlinkedByKey.get(key) ?? 0) / count;
    const paidAmount = Math.round(((linkedPaid.get(id) ?? 0) + unlinkedShare) * 100) / 100;
    const netPay = Number(salary.net_pay) || 0;
    result.set(id, { paidAmount, status: calculateReconciledSalaryStatus(netPay, paidAmount) });
  }
  return result;
}
