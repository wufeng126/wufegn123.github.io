import { describe, expect, it } from 'vitest';
import {
  calculateReconciledSalaryStatus,
  isStandaloneSalaryPaymentType,
  isTeamSettlementSalary,
  reconcileSalaryPayments,
  salaryDimensionKey,
} from '@/lib/salary-reconciliation';

describe('工资发放状态重算口径（数据健康检查）', () => {
  it('直接挂在工资单上的发放累计为已发金额', () => {
    const result = reconcileSalaryPayments(
      [{ id: 1, worker_id: 10, project_id: 2, year_month: '2026-05', net_pay: 1000 }],
      [
        { salary_id: 1, worker_id: 10, project_id: 2, year_month: '2026-05', payment_amount: 400 },
        { salary_id: 1, worker_id: 10, project_id: 2, year_month: '2026-05', payment_amount: 600 },
      ],
    );
    expect(result.get(1)).toEqual({ paidAmount: 1000, status: 'paid' });
  });

  it('未挂工资单的发放按 工人+项目+同月 归属，同月多张工资单时均摊', () => {
    const salaries = [
      { id: 1, worker_id: 10, project_id: 2, year_month: '2026-05', net_pay: 1000 },
      { id: 2, worker_id: 10, project_id: 2, year_month: '2026-05-01', net_pay: 500 },
    ];
    const result = reconcileSalaryPayments(salaries, [
      { salary_id: null, worker_id: 10, project_id: 2, year_month: '2026/05', payment_amount: 300 },
    ]);
    // 两张工资单月份写法不同也必须归到同一个月，均摊 150
    expect(result.get(1)?.paidAmount).toBe(150);
    expect(result.get(1)?.status).toBe('partial');
    expect(result.get(2)?.paidAmount).toBe(150);
  });

  it('工人/项目/月份任一不一致的未挂发放不计入该工资单', () => {
    const result = reconcileSalaryPayments(
      [{ id: 1, worker_id: 10, project_id: 2, year_month: '2026-05', net_pay: 1000 }],
      [
        { salary_id: null, worker_id: 11, project_id: 2, year_month: '2026-05', payment_amount: 500 },
        { salary_id: null, worker_id: 10, project_id: 3, year_month: '2026-05', payment_amount: 500 },
        { salary_id: null, worker_id: 10, project_id: 2, year_month: '2026-06', payment_amount: 500 },
      ],
    );
    expect(result.get(1)).toEqual({ paidAmount: 0, status: 'unpaid' });
  });

  it('差额在 3 元容差内视为已发清，超出按少发/多发区分', () => {
    expect(calculateReconciledSalaryStatus(1000, 997)).toBe('paid');
    expect(calculateReconciledSalaryStatus(1000, 1003)).toBe('paid');
    expect(calculateReconciledSalaryStatus(1000, 996.99)).toBe('partial');
    expect(calculateReconciledSalaryStatus(1000, 1003.01)).toBe('overpaid');
    expect(calculateReconciledSalaryStatus(1000, 0)).toBe('unpaid');
  });

  it('班组结算分账工资单按班组项目挂账，不参与花名册归属核对', () => {
    expect(isTeamSettlementSalary({ source: 'team_settlement' })).toBe(true);
    expect(isTeamSettlementSalary({ source: ' team_settlement ' })).toBe(true);
    expect(isTeamSettlementSalary({ source: 'manual' })).toBe(false);
    expect(isTeamSettlementSalary({ source: null })).toBe(false);
    expect(isTeamSettlementSalary({})).toBe(false);
  });

  it('预支款/借支款/其他属于可无工资单的发放类型', () => {
    expect(isStandaloneSalaryPaymentType('预支款')).toBe(true);
    expect(isStandaloneSalaryPaymentType(' 借支款 ')).toBe(true);
    expect(isStandaloneSalaryPaymentType('其他')).toBe(true);
    expect(isStandaloneSalaryPaymentType('工资发放')).toBe(false);
    expect(isStandaloneSalaryPaymentType(null)).toBe(false);
  });

  it('维度键按归一月份生成', () => {
    expect(salaryDimensionKey({ worker_id: 1, project_id: 2, year_month: '2026/05' })).toBe('1|2|2026-05');
    expect(salaryDimensionKey({ worker_id: '1', project_id: '2', year_month: '2026-05-01' })).toBe('1|2|2026-05');
  });
});
