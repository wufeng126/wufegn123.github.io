'use client';

import { Package } from 'lucide-react';

// ─── Types ─────────────────────────────────────────────
export interface Overview {
  projectCount: number;
  totalIncome: number; monthIncome: number;
  totalReceived: number; monthReceived: number;
  totalCost: number; monthCost: number;
  totalSalary: number; monthSalaryCost: number;
  monthSalaryPaid?: number;
  totalSupplierCost: number; monthSupplierSettlement: number;
  totalExpense: number; monthExpenseCost: number;
  totalMaterialCost: number; monthMaterialCost: number;
  totalTaxCost: number; monthTaxCost: number;
  totalVisa: number; monthVisa: number; cumulativeVisa: number;
  profit: number; profitRate: number;
  cumulativeIncome: number; cumulativeCost: number;
  cumulativeProfit: number; cumulativeProfitRate: number;
  unreceived: number; overReceived: number; paymentRate: number;
  inServiceCount: number; totalSalaryPaid: number; totalUnpaidSalary: number;
  totalSupplierPayable: number; totalSupplierPaid: number; totalSupplierUnpaid: number;
  monthSupplierPayments: number; monthActualPayment: number;
  cumulativeSupplierSettlement: number; cumulativeSupplierPayment: number; supplierPaymentRate: number;
  operatingProfit: number; operatingProfitRate: number;
  cashNetFlow: number; cashNetFlowRate: number;
  totalUnreceived: number;
}

export interface ProjectItem {
  id: number; name: string; status: string;
  totalOutput: number; totalPayment: number; totalCost: number;
  monthCost: number;
  monthIncome: number; monthSalaryCost: number; monthSalaryPaid: number;
  monthLaborSalaryCost: number; monthTeamSettlementCost: number;
  tradeWages?: Record<string, number>;
  profit: number; profitRate: number;
  cumulativeIncome: number; cumulativeCost: number;
  cumulativeProfit: number; cumulativeProfitRate: number;
  paymentRate: number;
  monthSupplierPayments?: number;
  salaryTotal: number; supplierCost: number;
  cumulativeSupplierSettlement: number; cumulativeSupplierPayment: number; supplierPaymentRate: number;
  totalIncome: number; totalReceived: number; unreceived: number;
  inServiceCount: number;
  monthVisaIncome: number; monthActualPayment: number;
  monthConfirmedOutput: number; monthApprovedVisa: number; monthConfirmedCost: number;
  operatingProfit: number; operatingProfitRate: number;
  cashNetFlow: number; cashNetFlowRate: number;
  cumulativeVisa: number;
  totalVisa: number;
  supplierSettlement: number; supplierPayment: number; supplierUnpaid: number;
  cumulativeActualPayment: number;
  totalUnreceived: number;
}

export interface PayablePlan {
  totalPayable: number; laborPayable: number; laborPaid: number; laborUnpaid: number;
  supplierPayable: number; supplierPaid: number; supplierUnpaid: number;
  fundGap: number; monthAvailable: number;
}

export interface LaborCostItem {
  projectId: number; projectName: string; month: string;
  inServiceCount: number; salaryPayable: number; salaryPaid: number;
  salaryUnpaid: number; unpaidWorkers: number;
  earliestUnpaidMonth: string | null; riskLevel: string;
}

export interface SupplierSettlementItem {
  projectId: number; projectName: string; supplierName: string; contractName: string;
  totalSettlement: number; monthSettlement: number; payable: number; paid: number;
  unpaid: number; paymentRate: number; aging: string; riskLevel: string;
}

export interface RiskItem {
  project: string; riskType: string; riskLevel: 'danger' | 'warning' | 'info';
  impactAmount: number; reason: string; suggestion: string;
  responsible: string; deadline: string; status: string;
}

export interface TrendItem { month: string; income: number; received: number; cost: number; salary: number; profit: number; supplierSettlement?: number; supplierPayment?: number; actualPayment?: number; operatingProfit?: number; cashNetFlow?: number; }
export interface CostStructureItem { name: string; value: number; }
export interface ComparisonGroup { income: number; incomeAmount: number; received: number; receivedAmount: number; cost: number; costAmount: number; profit: number; profitAmount: number; profitRate?: number; salary: number; salaryAmount: number; supplierSettlement?: number; supplierSettlementAmount?: number; supplierPayment?: number; supplierPaymentAmount?: number; operatingProfit?: number; operatingProfitAmount?: number; cashNetFlow?: number; cashNetFlowAmount?: number; monthActualPayment?: number; prevMonthIncome?: number; prevMonthReceived?: number; prevMonthCost?: number; prevMonthSalary?: number; prevMonthProfit?: number; prevMonthSupplierSettlement?: number; prevMonthSupplierPayment?: number; prevMonthOperatingProfit?: number; prevMonthCashNetFlow?: number; prevMonthActualPayment?: number; lastYearIncome?: number; lastYearReceived?: number; lastYearSalary?: number; lastYearCost?: number; lastYearProfit?: number; lastYearSupplierSettlement?: number; lastYearSupplierPayment?: number; lastYearOperatingProfit?: number; lastYearCashNetFlow?: number; lastYearActualPayment?: number; }
export interface Comparisons { mom: ComparisonGroup; yoy: ComparisonGroup; }

export interface CollectionLagItem {
  projectId: number; projectName: string; cumulativeOutput: number; cumulativeReceivable: number;
  cumulativeReceived: number; unreceived: number; isOverCollected: boolean; overCollectedAmount?: number;
  agingDays: number; agingCategory: string; estimatedPaymentDate: string | null;
  responsiblePerson: string | null; riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

export interface MonthlyReportData {
  overview: Overview;
  projects: ProjectItem[];
  payablePlan: PayablePlan;
  laborCostByProject: LaborCostItem[];
  laborAnalysis?: {
    hasData: boolean;
    totalHours: number;
    totalAmount: number;
    managementGross: number;
    byCategory: Array<{ category: string; hours: number; amount: number; ratio: number }>;
    byProject: Array<{ projectId: number; projectName: string; hours: number; amount: number; status: string }>;
  };
  supplierSettlementByProject: SupplierSettlementItem[];
  supplierPaymentsBySupplier: { supplierName: string; projectName: string; monthSettlement: number; monthPaid: number; totalSettlement: number; totalPaid: number; totalUnpaid: number; totalPayable: number; paymentRate: number }[];
  businessConclusion: string;
  risks: Record<string, unknown>;
  riskList: RiskItem[];
  trends: TrendItem[];
  costStructure: CostStructureItem[];
  collectionLagAnalysis: CollectionLagItem[];
  seasonalNote: string;
  comparisons: Comparisons;
  statisticsScope?: string;
}

const WAN = 10000;
const YI = 100000000;

function fmtAmtUnit(v: number): { value: string; unit: string } {
  if (v === 0) return { value: '0', unit: '元' };
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= YI) return { value: `${sign}${(abs / YI).toFixed(2)}`, unit: '亿' };
  if (abs >= WAN) return { value: `${sign}${(abs / WAN).toFixed(2)}`, unit: '万' };
  return { value: `${sign}${abs.toFixed(2)}`, unit: '元' };
}

// ─── Sub-components ────────────────────────────────────

export function StatBox({ label, value, sub, danger }: { label: string; value: number; sub?: string; danger?: boolean }) {
  const { value: v, unit } = fmtAmtUnit(value);
  return (
    <div className={`rounded-lg border p-3 ${danger ? 'border-red-200 bg-red-50/50 dark:border-red-900/50 dark:bg-red-950/20' : 'bg-muted/30'}`}>
      <div className="text-xs text-muted-foreground mb-1">{label}</div>
      <div className={`text-lg font-semibold ${danger ? 'text-red-600' : ''}`}>{v}<span className="text-sm font-normal text-muted-foreground ml-0.5">{unit}</span></div>
      {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
      <Package className="w-8 h-8 mb-2" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

// ─── Report Preview Dialog ────────────────────────────────────
interface PreviewProps {
  month: string;
  projectName: string;
  data: MonthlyReportData;
  onClose: () => void;
  onExportPDF: () => void;
}

export function ReportPreviewDialog({ month, projectName, data, onClose, onExportPDF }: PreviewProps) {
  const ov = data.overview;
  const pp = data.payablePlan;
  const conclusion = data.businessConclusion;
  const risks = data.riskList || [];
  const laborStats = data.laborCostByProject || [];
  const allSupplierStats = data.supplierPaymentsBySupplier || [];
  // Filter: hide suppliers with no current-month settlement AND fully paid
  const supplierStats = allSupplierStats.filter((s: { monthSettlement?: number; monthPaid?: number; totalUnpaid?: number }) => {
    const ms = s.monthSettlement || 0;
    const mp = s.monthPaid || 0;
    const unpaid = s.totalUnpaid || 0;
    return ms > 0 || mp > 0 || unpaid > 0;
  });
  const trends = data.trends || [];
  const comparisons = data.comparisons;

  const fmtWan = (v: number | null | undefined) => {
    if (v == null) return '-';
    const wan = v / 10000;
    if (Math.abs(wan) >= 10000) return `${(wan / 10000).toFixed(2)}亿`;
    if (Math.abs(wan) >= 1) return `${wan.toFixed(2)}万`;
    return `${v.toFixed(2)}元`;
  };

  const fmtPct = (v: number | null | undefined) => {
    if (v == null) return '-';
    if (Math.abs(v) > 999) return '基数较小，需核对';
    return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
  };

  const riskLevelColor = (level: string) => {
    if (level === 'danger') return '#F53F3F';
    if (level === 'warning') return '#FF7D00';
    return '#00B42A';
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-card rounded-lg shadow-2xl w-full max-w-[900px] max-h-[92vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Preview toolbar */}
        <div className="sticky top-0 z-10 bg-card border-b px-6 py-3 flex items-center justify-between">
          <h3 className="text-base font-semibold text-foreground">月报预览</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={onExportPDF}
              className="px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
            >
              导出 PDF
            </button>
            <button onClick={onClose} className="px-3 py-1.5 text-xs border rounded-md hover:bg-muted">关闭</button>
          </div>
        </div>

        {/* Report content — simulates printed PDF */}
        <div className="px-12 py-8" style={{ fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif', color: 'var(--foreground)' }}>
          {/* ── Cover / Title ── */}
          <div className="text-center mb-10">
            <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>
              月度经营月报
            </h1>
            <p style={{ fontSize: 16, color: '#666' }}>
              {month} | {projectName}
            </p>
            <p style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
              生成时间：{new Date().toLocaleString('zh-CN')} | 统计口径：已审核数据
            </p>
          </div>

          {/* ── Section 1: 经营总览 ── */}
          <section style={{ marginBottom: 32 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600, borderBottom: '2px solid #1a1a1a', paddingBottom: 6, marginBottom: 16 }}>
              一、经营总览
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
              {[
                { label: '本月产值', value: fmtWan(ov.monthIncome), color: 'var(--foreground)' },
                { label: '本月回款', value: fmtWan(ov.monthReceived), color: '#00B42A' },
                { label: '本月成本', value: fmtWan(ov.monthCost), color: '#F53F3F' },
                { label: '经营利润', value: fmtWan(ov.operatingProfit ?? 0), color: (ov.operatingProfit ?? 0) >= 0 ? '#00B42A' : '#F53F3F' },
                { label: '现金净流', value: fmtWan(ov.cashNetFlow ?? 0), color: (ov.cashNetFlow ?? 0) >= 0 ? 'var(--color-primary)' : '#F53F3F' },
              ].map((item, i) => (
                <div key={i} style={{ background: 'var(--color-muted)', borderRadius: 8, padding: '12px 10px', textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: '#888', marginBottom: 4 }}>{item.label}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: item.color }}>{item.value}</div>
                </div>
              ))}
            </div>
            {/* 环比同比 */}
            {comparisons && (
              <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
                {[
                  { label: '产值', mom: comparisons.mom?.income, yoy: comparisons.yoy?.income, momPrev: comparisons.mom?.prevMonthIncome, yoyPrev: comparisons.yoy?.lastYearIncome },
                  { label: '回款', mom: comparisons.mom?.received, yoy: comparisons.yoy?.received, momPrev: comparisons.mom?.prevMonthReceived, yoyPrev: comparisons.yoy?.lastYearReceived },
                  { label: '成本', mom: comparisons.mom?.cost, yoy: comparisons.yoy?.cost, momPrev: comparisons.mom?.prevMonthCost, yoyPrev: comparisons.yoy?.lastYearCost },
                  { label: '经营利润', mom: comparisons.mom?.operatingProfit, yoy: comparisons.yoy?.operatingProfit },
                  { label: '现金净流', mom: comparisons.mom?.cashNetFlow, yoy: comparisons.yoy?.cashNetFlow },
                ].map((item, i) => (
                  <div key={i} style={{ textAlign: 'center', fontSize: 10, color: '#999' }}>
                    <span>环比{fmtPct(item.mom)}</span>
                    <span style={{ margin: '0 4px' }}>|</span>
                    <span>同比{fmtPct(item.yoy)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── Section 2: 经营结论 ── */}
          {conclusion && (
            <section style={{ marginBottom: 32 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, borderBottom: '2px solid #1a1a1a', paddingBottom: 6, marginBottom: 16 }}>
                二、经营结论
              </h2>
              <div style={{ background: 'var(--color-muted)', borderRadius: 8, padding: 16, lineHeight: 1.8, fontSize: 14 }}>
                {conclusion.split('\n').filter(Boolean).map((line, i) => (
                  <p key={i} style={{ margin: '4px 0' }}>
                    {line.startsWith('⚠') || line.startsWith('❗') ? (
                      <span style={{ color: '#F53F3F', fontWeight: 600 }}>{line}</span>
                    ) : (
                      line
                    )}
                  </p>
                ))}
              </div>
            </section>
          )}

          {/* ── Section 3: 应付资金计划 ── */}
          {pp && (
            <section style={{ marginBottom: 32 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, borderBottom: '2px solid #1a1a1a', paddingBottom: 6, marginBottom: 16 }}>
                三、应付资金计划
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                {[
                  { label: '应付合计', value: fmtWan(pp.totalPayable), color: 'var(--foreground)' },
                  { label: '人工未付', value: fmtWan(pp.laborUnpaid), color: 'var(--foreground)' },
                  { label: '供应商未付', value: fmtWan(pp.supplierUnpaid), color: 'var(--foreground)' },
                  { label: '预计资金缺口', value: fmtWan(pp.fundGap), color: 'var(--foreground)' },
                ].map((item, i) => (
                  <div key={i} style={{ background: 'var(--color-muted)', borderRadius: 6, padding: '10px 8px', textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: '#888' }}>{item.label}</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: item.color }}>{item.value}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── Section 4: 人工成本统计 ── */}
          {laborStats.length > 0 && (
            <section style={{ marginBottom: 32 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, borderBottom: '2px solid #1a1a1a', paddingBottom: 6, marginBottom: 16 }}>
                四、人工成本统计
              </h2>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'var(--color-muted)' }}>
                    {['项目', '在场人数', '工资应付', '工资已付', '工资未付', '未付人数'].map(h => (
                      <th key={h} style={{ padding: '8px 6px', textAlign: 'left', borderBottom: '1px solid #ddd', fontWeight: 600 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {laborStats.map((item, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                      <td style={{ padding: '6px' }}>{item.projectName}</td>
                      <td style={{ padding: '6px' }}>{item.inServiceCount ?? '-'}</td>
                      <td style={{ padding: '6px' }}>{fmtWan(item.salaryPayable)}</td>
                      <td style={{ padding: '6px' }}>{fmtWan(item.salaryPaid)}</td>
                      <td style={{ padding: '6px' }}>{fmtWan(item.salaryUnpaid)}</td>
                      <td style={{ padding: '6px' }}>{item.unpaidWorkers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* ── Section 5: 供应商结算付款明细 ── */}
          <section style={{ marginBottom: 32 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600, borderBottom: '2px solid #1a1a1a', paddingBottom: 6, marginBottom: 16 }}>
              五、供应商结算付款明细
            </h2>
            {/* 汇总卡片 */}
            <div style={{ display: 'flex', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
              {[
                { label: '本月结算', value: supplierStats.reduce((s, i) => s + (i.monthSettlement ?? 0), 0), color: 'var(--color-primary)' },
                { label: '本月付款', value: supplierStats.reduce((s, i) => s + (i.monthPaid ?? 0), 0), color: '#00B42A' },
                { label: '累计结算', value: supplierStats.reduce((s, i) => s + (i.totalSettlement ?? 0), 0), color: 'var(--color-primary)' },
                { label: '累计付款', value: supplierStats.reduce((s, i) => s + (i.totalPaid ?? 0), 0), color: '#00B42A' },
                { label: '未付总额', value: supplierStats.reduce((s, i) => s + (i.totalUnpaid ?? 0), 0), color: supplierStats.reduce((s, i) => s + (i.totalUnpaid ?? 0), 0) > 0 ? '#F53F3F' : '#00B42A' },
              ].map(card => (
                <div key={card.label} style={{ flex: '1 1 120px', background: 'var(--color-muted)', borderRadius: 8, padding: '10px 14px', textAlign: 'center', borderLeft: `3px solid ${card.color}` }}>
                  <div style={{ fontSize: 11, color: '#666', marginBottom: 4 }}>{card.label}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: card.color }}>{fmtWan(card.value)}</div>
                </div>
              ))}
            </div>
            {/* 明细表格 */}
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: 'var(--color-muted)' }}>
                  {['供应商名称', '所属项目', '本月结算', '本月付款', '累计结算', '累计付款', '应付总额', '未付金额', '付款率'].map(h => (
                    <th key={h} style={{ padding: '8px 6px', textAlign: h.includes('结算') || h.includes('付款') || h.includes('应付') || h.includes('未付') ? 'right' : 'left', borderBottom: '1px solid #ddd', fontWeight: 600, whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {supplierStats.map((item, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #eee', background: i % 2 === 0 ? '#fff' : 'var(--color-muted)' }}>
                    <td style={{ padding: '6px', fontWeight: 500, maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.supplierName}</td>
                    <td style={{ padding: '6px', maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#555' }}>{item.projectName}</td>
                    <td style={{ padding: '6px', textAlign: 'right', fontWeight: (item.monthSettlement ?? 0) > 0 ? 600 : 400 }}>{fmtWan(item.monthSettlement)}</td>
                    <td style={{ padding: '6px', textAlign: 'right', fontWeight: (item.monthPaid ?? 0) > 0 ? 600 : 400, color: (item.monthPaid ?? 0) > 0 ? '#00B42A' : 'inherit' }}>{fmtWan(item.monthPaid)}</td>
                    <td style={{ padding: '6px', textAlign: 'right' }}>{fmtWan(item.totalSettlement)}</td>
                    <td style={{ padding: '6px', textAlign: 'right', color: '#00B42A' }}>{fmtWan(item.totalPaid)}</td>
                    <td style={{ padding: '6px', textAlign: 'right' }}>{fmtWan(item.totalPayable)}</td>
                    <td style={{ padding: '6px', textAlign: 'right', color: (item.totalUnpaid ?? 0) > 0 ? '#F53F3F' : 'inherit', fontWeight: (item.totalUnpaid ?? 0) > 0 ? 600 : 400 }}>{fmtWan(item.totalUnpaid)}</td>
                    <td style={{ padding: '6px', textAlign: 'right', fontWeight: 600, color: (item.paymentRate ?? 100) < 60 ? '#F53F3F' : (item.paymentRate ?? 100) < 80 ? '#FF7D00' : '#00B42A' }}>{item.paymentRate != null ? `${item.paymentRate.toFixed(1)}%` : '-'}</td>
                  </tr>
                ))}
                {/* 合计行 */}
                <tr style={{ borderTop: '2px solid #333', background: 'var(--color-muted)', fontWeight: 700 }}>
                  <td style={{ padding: '8px 6px' }} colSpan={2}>合计</td>
                  <td style={{ padding: '8px 6px', textAlign: 'right' }}>{fmtWan(supplierStats.reduce((s, i) => s + (i.monthSettlement ?? 0), 0))}</td>
                  <td style={{ padding: '8px 6px', textAlign: 'right', color: '#00B42A' }}>{fmtWan(supplierStats.reduce((s, i) => s + (i.monthPaid ?? 0), 0))}</td>
                  <td style={{ padding: '8px 6px', textAlign: 'right' }}>{fmtWan(supplierStats.reduce((s, i) => s + (i.totalSettlement ?? 0), 0))}</td>
                  <td style={{ padding: '8px 6px', textAlign: 'right', color: '#00B42A' }}>{fmtWan(supplierStats.reduce((s, i) => s + (i.totalPaid ?? 0), 0))}</td>
                  <td style={{ padding: '8px 6px', textAlign: 'right' }}>{fmtWan(supplierStats.reduce((s, i) => s + (i.totalPayable ?? 0), 0))}</td>
                  <td style={{ padding: '8px 6px', textAlign: 'right', color: supplierStats.reduce((s, i) => s + (i.totalUnpaid ?? 0), 0) > 0 ? '#F53F3F' : 'inherit' }}>{fmtWan(supplierStats.reduce((s, i) => s + (i.totalUnpaid ?? 0), 0))}</td>
                  <td style={{ padding: '8px 6px', textAlign: 'right' }}>
                    {(() => {
                      const totalPayable = supplierStats.reduce((s, i) => s + (i.totalPayable ?? 0), 0);
                      const totalPaid = supplierStats.reduce((s, i) => s + (i.totalPaid ?? 0), 0);
                      return totalPayable > 0 ? `${((totalPaid / totalPayable) * 100).toFixed(1)}%` : '-';
                    })()}
                  </td>
                </tr>
              </tbody>
            </table>
            {/* 供应商未付预警 */}
            {supplierStats.filter(s => (s.totalUnpaid ?? 0) > 0).length > 0 && (
              <div style={{ marginTop: 12, padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, fontSize: 12 }}>
                <div style={{ fontWeight: 600, color: '#F53F3F', marginBottom: 6 }}>未付预警供应商</div>
                {supplierStats.filter(s => (s.totalUnpaid ?? 0) > 0).sort((a, b) => (b.totalUnpaid ?? 0) - (a.totalUnpaid ?? 0)).map((s, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', color: '#7f1d1d' }}>
                    <span>{s.supplierName}（{s.projectName}）</span>
                    <span style={{ fontWeight: 600 }}>未付 {fmtWan(s.totalUnpaid)}，付款率 {s.paymentRate != null ? `${s.paymentRate.toFixed(1)}%` : '-'}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── Section 5.5: 回款滞后与现金流分析 ── */}
          {data.collectionLagAnalysis && data.collectionLagAnalysis.length > 0 && (
            <section style={{ marginBottom: 32 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, borderBottom: '2px solid #1a1a1a', paddingBottom: 6, marginBottom: 16 }}>
                五点五、回款滞后与现金流分析
              </h2>
              {/* 双口径对比卡片 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
                {[
                  { label: '经营利润', value: fmtWan(ov.operatingProfit ?? 0), color: (ov.operatingProfit ?? 0) >= 0 ? '#00B42A' : '#F53F3F', sub: `利润率 ${(ov.operatingProfitRate ?? 0).toFixed(1)}%` },
                  { label: '现金净流', value: fmtWan(ov.cashNetFlow ?? 0), color: (ov.cashNetFlow ?? 0) >= 0 ? 'var(--color-primary)' : '#F53F3F', sub: `净流率 ${(ov.cashNetFlowRate ?? 0).toFixed(1)}%` },
                  { label: '本月实际支付', value: fmtWan(ov.monthActualPayment ?? 0), color: 'var(--foreground)', sub: '' },
                  { label: '累计签证', value: fmtWan(ov.cumulativeVisa ?? 0), color: '#7c3aed', sub: '' },
                ].map((item, i) => (
                  <div key={i} style={{ background: 'var(--color-muted)', borderRadius: 6, padding: '10px 8px', textAlign: 'center', borderLeft: `3px solid ${item.color}` }}>
                    <div style={{ fontSize: 10, color: '#888' }}>{item.label}</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: item.color }}>{item.value}</div>
                    {item.sub && <div style={{ fontSize: 10, color: '#888', marginTop: 2 }}>{item.sub}</div>}
                  </div>
                ))}
              </div>
              {/* 回款滞后明细 */}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'var(--color-muted)' }}>
                    {['项目名称', '累计产值', '累计应回款', '累计已回款', '应收未回', '账龄', '预计回款'].map(h => (
                      <th key={h} style={{ padding: '8px 6px', textAlign: h.includes('累计') || h.includes('应收') ? 'right' : 'left', borderBottom: '1px solid #ddd', fontWeight: 600, whiteSpace: 'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.collectionLagAnalysis.map((item, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #eee', background: i % 2 === 0 ? '#fff' : 'var(--color-muted)' }}>
                      <td style={{ padding: '6px', fontWeight: 500 }}>{item.projectName}</td>
                      <td style={{ padding: '6px', textAlign: 'right' }}>{fmtWan(item.cumulativeOutput)}</td>
                      <td style={{ padding: '6px', textAlign: 'right' }}>{fmtWan(item.cumulativeReceivable)}</td>
                      <td style={{ padding: '6px', textAlign: 'right' }}>{fmtWan(item.cumulativeReceived)}</td>
                      <td style={{ padding: '6px', textAlign: 'right' }}>
                        {item.unreceived > 0 ? fmtWan(item.unreceived) : (item.isOverCollected ? `超收 ${fmtWan(item.overCollectedAmount ?? 0)}` : '已结清')}
                      </td>
                      <td style={{ padding: '6px', textAlign: 'center' }}>
                        <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 10, fontSize: 11, background: 'var(--color-muted)' }}>
                          {item.agingCategory}
                        </span>
                      </td>
                      <td style={{ padding: '6px', color: '#888' }}>{item.estimatedPaymentDate || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {/* 季节性说明 */}
              {data.seasonalNote && (
                <div style={{ marginTop: 12, padding: '10px 14px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 6, fontSize: 12, color: '#1e40af' }}>
                  {data.seasonalNote}
                </div>
              )}
            </section>
          )}

          {/* ── Section 7: 趋势分析 ── */}
          {trends.length > 0 && (
            <section style={{ marginBottom: 32 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, borderBottom: '2px solid #1a1a1a', paddingBottom: 6, marginBottom: 16 }}>
                七、近6个月趋势
              </h2>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'var(--color-muted)' }}>
                    <th style={{ padding: '8px 6px', textAlign: 'left', borderBottom: '1px solid #ddd' }}>月份</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right', borderBottom: '1px solid #ddd' }}>产值</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right', borderBottom: '1px solid #ddd' }}>回款</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right', borderBottom: '1px solid #ddd' }}>成本</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right', borderBottom: '1px solid #ddd' }}>支付</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right', borderBottom: '1px solid #ddd' }}>经营利润</th>
                    <th style={{ padding: '8px 6px', textAlign: 'right', borderBottom: '1px solid #ddd' }}>现金净流</th>
                  </tr>
                </thead>
                <tbody>
                  {trends.map((t, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                      <td style={{ padding: '6px' }}>{t.month}</td>
                      <td style={{ padding: '6px', textAlign: 'right' }}>{fmtWan(t.income)}</td>
                      <td style={{ padding: '6px', textAlign: 'right' }}>{fmtWan(t.received)}</td>
                      <td style={{ padding: '6px', textAlign: 'right' }}>{fmtWan(t.cost)}</td>
                      <td style={{ padding: '6px', textAlign: 'right' }}>{fmtWan(t.actualPayment ?? 0)}</td>
                      <td style={{ padding: '6px', textAlign: 'right', color: (t.operatingProfit ?? 0) >= 0 ? '#00B42A' : '#F53F3F' }}>{fmtWan(t.operatingProfit ?? 0)}</td>
                      <td style={{ padding: '6px', textAlign: 'right', color: (t.cashNetFlow ?? 0) >= 0 ? 'var(--color-primary)' : '#F53F3F' }}>{fmtWan(t.cashNetFlow ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* ── Footer ── */}
          <div style={{ borderTop: '1px solid #ddd', paddingTop: 12, marginTop: 32, fontSize: 10, color: '#999', textAlign: 'center' }}>
            <p>本报告由系统自动生成，数据来源：项目产值、工人工资、供应商结算、甲方回款等模块</p>
            <p>统计口径：仅统计已审核数据，金额单位：万元 | 生成时间：{new Date().toLocaleString('zh-CN')}</p>
            <p style={{ marginTop: 4 }}>第 1 页</p>
          </div>
        </div>
      </div>
    </div>
  );
}
