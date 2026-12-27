/**
 * 工资发放状态的统一金额口径。
 *
 * 实发工资与已发工资的绝对差值不超过 3 元时，视为已发清。
 * 该模块只放纯常量，前端页面和服务端 API 都可以安全复用。
 */
export const SALARY_PAYMENT_TOLERANCE = 3;

/**
 * 工资月份比较用的统一口径（YYYY-MM）。
 *
 * 历史数据的 year_month 可能存成 2026-05-01 / 2026/05，甚至同一个月的两种写法并存。
 * 工资单查重、工资发放与工资单的归属匹配、已发金额汇总都必须先经过本函数归一，
 * 否则同一月份会被当成两个月份：重复导入、发放挂不上工资单、已发金额/状态算错。
 * 与数据库函数 recalc_salary_payment_status 中的 left(replace(year_month,'/','-'),7) 保持一致。
 */
export function normalizeSalaryMonth(value: unknown): string {
  const text = String(value ?? '').trim().replace(/\//g, '-');
  return text ? text.slice(0, 7) : '';
}
