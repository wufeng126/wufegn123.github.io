'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Users,
  Building2,
  AlertTriangle,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  BarChart3,
  Wallet,
  PieChart,
  Target,
  AlertCircle,
  CheckCircle2,
  X,
  Filter,
  HelpCircle,
  Download,
  Eye,
  Printer,
} from 'lucide-react';
import Link from 'next/link';
import { IncomeCompositionChart, CostCompositionChart } from '@/components/cost-center/composition-chart';
import { StatusTag, AmountDisplay, formatAmountSmart, RiskBadge } from '@/components/business/common';

// 类型定义
interface ProjectCostData {
  id: number;
  name: string;
  status: string;
  contractAmount: number;
  totalIncome: number;
  invoiceAmount: number;  // 开票金额
  visaAmount: number;     // 签证金额
  totalCost: number;
  settlementAmount: number;
  salaryAmount: number;
  expenseAmount: number;  // 综合费用
  taxAmount: number;      // 税费
  miscMaterialAmount: number; // 零星材料
  profit: number;
  profitRate: number;
  laborCostRate: number;
  expenseRate: number;    // 综合费用占比
  taxRate: number;        // 税费占比
  miscMaterialRate: number; // 零星材料占比
  clientPaidAmount: number;
  supplierPaidAmount: number;
  workerPaidAmount: number;
  receivableAmount: number;
  supplierPayableAmount: number;
  workerPayableAmount: number;
  totalPayableAmount: number;
  cashOutAmount: number;
  netCashFlow: number;
  fundingGapAmount: number;
  paymentRate: number;
  payablePaymentRate: number;
  costIncomeRate: number;
}

interface Summary {
  totalIncome: number;
  invoiceAmount: number;  // 开票金额收入
  visaAmount: number;     // 签证收入
  totalCost: number;
  totalSalary: number;
  totalSettlement: number;
  totalExpense: number;   // 综合费用
  totalTax: number;       // 税费
  totalMiscMaterial: number; // 零星材料
  totalProfit: number;
  avgProfitRate: number;
  avgLaborCostRate: number;
  avgExpenseRate: number; // 综合费用占比
  avgTaxRate: number;     // 税费占比
  avgMiscMaterialRate: number; // 零星材料占比
  totalClientPaid: number;
  totalSupplierPaid: number;
  totalWorkerPaid: number;
  totalReceivable: number;
  totalSupplierPayable: number;
  totalWorkerPayable: number;
  totalPayable: number;
  totalCashOut: number;
  totalNetCashFlow: number;
  totalFundingGap: number;
  avgPaymentRate: number;
  avgPayablePaymentRate: number;
  avgCostIncomeRate: number;
}

interface Warning {
  projectId: number;
  projectName: string;
  type: string;
  message: string;
  value: number;
  severity: 'high' | 'medium' | 'low';
}

interface CostCenterData {
  summary: Summary;
  projects: ProjectCostData[];
  warnings: Warning[];
}

function createEmptySummary(): Summary {
  return {
    totalIncome: 0,
    invoiceAmount: 0,
    visaAmount: 0,
    totalCost: 0,
    totalSalary: 0,
    totalSettlement: 0,
    totalExpense: 0,
    totalTax: 0,
    totalMiscMaterial: 0,
    totalProfit: 0,
    avgProfitRate: 0,
    avgLaborCostRate: 0,
    avgExpenseRate: 0,
    avgTaxRate: 0,
    avgMiscMaterialRate: 0,
    totalClientPaid: 0,
    totalSupplierPaid: 0,
    totalWorkerPaid: 0,
    totalReceivable: 0,
    totalSupplierPayable: 0,
    totalWorkerPayable: 0,
    totalPayable: 0,
    totalCashOut: 0,
    totalNetCashFlow: 0,
    totalFundingGap: 0,
    avgPaymentRate: 0,
    avgPayablePaymentRate: 0,
    avgCostIncomeRate: 0,
  };
}

// 格式化金额为万元（千分位 + 两位小数，不带符号）
function formatWanYuan(amount: number): string {
  const wan = amount / 10000;
  if (wan === 0) return '0.00';
  // 千分位格式化
  return wan.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// 格式化数字为千分位
function formatNumber(value: number, decimals: number = 2): string {
  if (value === 0) return '0';
  return value.toLocaleString('zh-CN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

// 格式化百分比
function formatPercent(value: number): string {
  if (isNaN(value) || !isFinite(value)) return '0.0';
  return value.toFixed(1);
}

// 获取项目状态样式
function getStatusTag(status: string) {
  switch (status) {
    case '在建':
    case '进行中':
      return <StatusTag type="active" />;
    case '竣工结算':
    case '质保期':
    case '质保期满':
    case '已完成':
      return <StatusTag type="completed" />;
    case '暂停':
      return <StatusTag type="suspended" />;
    default:
      return <StatusTag type="normal" label={status} />;
  }
}

export default function CostCenterPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-4 border-4 border-blue-200 border-t-blue-500 rounded-full animate-spin" />
          <p style={{ color: 'var(--color-text-3)' }}>加载中...</p>
        </div>
      </div>
    }>
      <CostCenterContent />
    </Suspense>
  );
}

function CostCenterContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [data, setData] = useState<CostCenterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showContent, setShowContent] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  // 「已支付」明细对账：点击卡片查看付款构成与异常（项目错挂/重复/最大单笔）
  const [payDetailOpen, setPayDetailOpen] = useState(false);
  const [payDetailLoading, setPayDetailLoading] = useState(false);
  const [payDetail, setPayDetail] = useState<any>(null);

  const openPayDetail = async () => {
    setPayDetailOpen(true);
    setPayDetailLoading(true);
    setPayDetail(null);
    try {
      const target = selectedProjectId === 'all' ? '' : `?projectId=${selectedProjectId}`;
      const res = await fetch(`/api/cost-center/diagnose${target}`, { credentials: 'include', cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || json.success === false) throw new Error(json.error || '查询失败');
      setPayDetail(json.data);
    } catch (error) {
      setPayDetail({ error: error instanceof Error ? error.message : '查询失败' });
    } finally {
      setPayDetailLoading(false);
    }
  };
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['overview', 'table', 'warnings']));

  // 零星材料下钻：summary=按项目分类汇总列表；project=单项目明细
  const [miscDrill, setMiscDrill] = useState<
    | { mode: 'summary' }
    | { mode: 'project'; projectId: number; projectName: string }
    | null
  >(null);
  const [miscDrillItems, setMiscDrillItems] = useState<any[]>([]);
  const [miscDrillLoading, setMiscDrillLoading] = useState(false);

  const openMiscProjectDrill = async (projectId: number, projectName: string) => {
    setMiscDrill({ mode: 'project', projectId, projectName });
    setMiscDrillLoading(true);
    setMiscDrillItems([]);
    try {
      const res = await fetch(`/api/miscellaneous-materials?projectId=${projectId}&pageSize=200`, { credentials: 'include' });
      const json = await res.json();
      setMiscDrillItems(Array.isArray(json.materials) ? json.materials : []);
    } catch (e) {
      console.error('加载零星材料明细失败:', e);
    } finally {
      setMiscDrillLoading(false);
    }
  };

  // 处理 URL 参数
  useEffect(() => {
    const projectIdParam = searchParams.get('projectId') || searchParams.get('project_id');
    if (projectIdParam) {
      setSelectedProjectId(projectIdParam);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => setShowContent(true), 50);
      return () => clearTimeout(timer);
    }
  }, [loading]);

  const fetchData = async () => {
    setLoading(true);
    setShowContent(false);
    try {
      const res = await fetch('/api/cost-center');
      const result = await res.json();
      // 确保数据结构正确
      if (result && !result.error) {
        setData({
          summary: result.summary || createEmptySummary(),
          projects: result.projects || [],
          warnings: result.warnings || [],
        });
      } else {
        console.error('API返回错误:', result.error);
        setData({
          summary: createEmptySummary(),
          projects: [],
          warnings: [],
        });
      }
    } catch (error) {
      console.error('获取数据失败:', error);
      setData({
        summary: createEmptySummary(),
        projects: [],
        warnings: [],
      });
    } finally {
      setLoading(false);
    }
  };

  // 切换折叠状态
  const toggleSection = (section: string) => {
    setExpandedSections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(section)) {
        newSet.delete(section);
      } else {
        newSet.add(section);
      }
      return newSet;
    });
  };

  // 根据选择的项目筛选数据
  const filteredData = useMemo(() => {
    if (!data) return null;
    
    const projects = data.projects || [];
    const warnings = data.warnings || [];
    
    if (selectedProjectId === 'all') {
      return { ...data, projects, warnings };
    }

    const projectId = parseInt(selectedProjectId);
    const project = projects.find(p => p.id === projectId);
    const projectWarnings = warnings.filter(w => w.projectId === projectId);

    if (!project) return { ...data, projects, warnings };

    return {
      summary: {
        totalIncome: project.totalIncome,
        invoiceAmount: project.invoiceAmount,
        visaAmount: project.visaAmount,
        totalCost: project.totalCost,
        totalSalary: project.salaryAmount,
        totalSettlement: project.settlementAmount,
        totalExpense: project.expenseAmount,
        totalTax: project.taxAmount,
        totalMiscMaterial: project.miscMaterialAmount || 0,
        totalProfit: project.profit,
        avgProfitRate: project.profitRate,
        avgLaborCostRate: project.laborCostRate,
        avgExpenseRate: project.expenseRate,
        avgTaxRate: project.taxRate,
        avgMiscMaterialRate: project.miscMaterialRate || 0,
        totalClientPaid: project.clientPaidAmount || 0,
        totalSupplierPaid: project.supplierPaidAmount || 0,
        totalWorkerPaid: project.workerPaidAmount || 0,
        totalReceivable: project.receivableAmount || 0,
        totalSupplierPayable: project.supplierPayableAmount || 0,
        totalWorkerPayable: project.workerPayableAmount || 0,
        totalPayable: project.totalPayableAmount || 0,
        totalCashOut: project.cashOutAmount || 0,
        totalNetCashFlow: project.netCashFlow || 0,
        totalFundingGap: project.fundingGapAmount || 0,
        avgPaymentRate: project.paymentRate || 0,
        avgPayablePaymentRate: project.payablePaymentRate || 0,
        avgCostIncomeRate: project.costIncomeRate || 0,
      },
      projects: [project],
      warnings: projectWarnings,
    };
  }, [data, selectedProjectId]);

  // 清除筛选
  const clearFilter = () => {
    setSelectedProjectId('all');
    router.replace('/cost-center');
  };

  // 导出报表
  const handleExportReport = () => {
    if (!filteredData) return;

    // 生成 CSV 内容
    const headers = ['项目名称', '状态', '总收入(万元)', '总成本(万元)', '材料机械成本(万元)', '工人工资总额(万元)', '综合费用(万元)', '税费(万元)', '零星材料(万元)', '利润(万元)', '利润率(%)', '人工占比(%)'];
    const rows = filteredData.projects.map(p => [
      p.name,
      p.status,
      (p.totalIncome / 10000).toFixed(2),
      (p.totalCost / 10000).toFixed(2),
      (p.settlementAmount / 10000).toFixed(2),
      (p.salaryAmount / 10000).toFixed(2),
      (p.expenseAmount / 10000).toFixed(2),
      (p.taxAmount / 10000).toFixed(2),
      ((p.miscMaterialAmount || 0) / 10000).toFixed(2),
      (p.profit / 10000).toFixed(2),
      p.profitRate.toFixed(2),
      p.laborCostRate.toFixed(2),
    ]);

    // 添加汇总行
    rows.push([
      '合计',
      '-',
      (filteredData.summary.totalIncome / 10000).toFixed(2),
      (filteredData.summary.totalCost / 10000).toFixed(2),
      (filteredData.summary.totalSettlement / 10000).toFixed(2),  // 材料机械成本
      (filteredData.summary.totalSalary / 10000).toFixed(2),      // 工人工资总额
      (filteredData.summary.totalExpense / 10000).toFixed(2),
      (filteredData.summary.totalTax / 10000).toFixed(2),
      ((filteredData.summary.totalMiscMaterial || 0) / 10000).toFixed(2),
      (filteredData.summary.totalProfit / 10000).toFixed(2),
      filteredData.summary.avgProfitRate.toFixed(2),
      filteredData.summary.avgLaborCostRate.toFixed(2),
    ]);

    const csvContent = '\uFEFF' + [headers, ...rows].map(row => row.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `成本利润报表_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-4 border-4 border-blue-200 border-t-blue-500 rounded-full animate-spin" />
          <p style={{ color: 'var(--color-text-3)' }}>加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className={`flex items-center justify-between transition-all duration-500 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        <div>
          <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--foreground)' }}>成本利润中心</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>项目成本分析 · 利润统计 · 异常预警</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={handleExportReport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors hover:opacity-90"
            style={{ background: 'var(--color-primary)', color: '#FFFFFF' }}
          >
            <Download className="w-4 h-4" />
            导出报表
          </button>
          <button 
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors hover:bg-[var(--color-muted)]"
            style={{ color: 'var(--color-primary)', border: '1px solid var(--border)' }}
          >
            <Printer className="w-4 h-4" />
            打印
          </button>
          <button 
            onClick={fetchData}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors hover:bg-[var(--color-muted)]"
            style={{ color: 'var(--color-primary)', border: '1px solid var(--border)' }}
          >
            <RefreshCw className="w-4 h-4" />
            刷新
          </button>
        </div>
      </div>

      {/* 项目筛选 */}
      <div className={`flex items-center gap-4 transition-all duration-500 delay-75 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />
          <span className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>项目筛选：</span>
        </div>
        <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
          <SelectTrigger className="w-[240px] bg-card" style={{ border: '1px solid var(--border)' }}>
            <SelectValue placeholder="选择项目" />
          </SelectTrigger>
          <SelectContent className="bg-card">
            <SelectItem value="all">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                <span>全部项目（{data?.projects?.length || 0}个）</span>
              </div>
            </SelectItem>
            {data?.projects?.map((project) => (
              <SelectItem key={project.id} value={project.id.toString()}>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${
                    project.status === '进行中' || project.status === '在建' ? 'bg-blue-500' :
                    ['已完成', '竣工结算', '质保期', '质保期满'].includes(project.status) ? 'bg-green-500' :
                    project.status === '暂停' ? 'bg-yellow-500' : 'bg-gray-400'
                  }`} />
                  <span>{project.name}</span>
                  <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>({project.status})</span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selectedProjectId !== 'all' && (
          <button
            onClick={clearFilter}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm transition-colors hover:bg-[var(--color-muted)]"
            style={{ color: 'var(--color-text-3)', border: '1px solid var(--border)' }}
          >
            <X className="w-4 h-4" />
            清除筛选
          </button>
        )}
      </div>

      {/* 预警提醒条 */}
      {filteredData && (filteredData.warnings?.length || 0) > 0 && (
        <div className={`transition-all duration-500 delay-100 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
          <div className="flex items-start gap-3 px-4 py-3 rounded-xl" style={{ background: '#FFF7E8', border: '1px solid #FF7D00' }}>
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: '#FF7D00' }} />
            <div className="flex-1">
              <span className="text-sm font-medium" style={{ color: '#FF7D00' }}>
                发现 {filteredData.warnings?.length || 0} 项成本异常预警
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {filteredData.warnings?.slice(0, 5).map((warning, index) => (
                  <span
                    key={index}
                    className="text-xs px-2 py-1 rounded"
                    style={{
                      background: warning.severity === 'high' ? '#FFECE8' : warning.severity === 'medium' ? '#FFF7E8' : '#E8F3FF',
                      color: warning.severity === 'high' ? '#F53F3F' : warning.severity === 'medium' ? '#FF7D00' : 'var(--color-primary)',
                    }}
                  >
                    {warning.projectName}: {warning.message}
                  </span>
                ))}
                {(filteredData.warnings?.length || 0) > 5 && (
                  <span className="text-xs px-2 py-1 rounded" style={{ background: 'var(--color-muted)', color: 'var(--color-text-3)' }}>
                    +{(filteredData.warnings?.length || 0) - 5} 项
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 经营风险概览 */}
      {filteredData && (
        <div className={`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 transition-all duration-500 delay-100 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
          {(() => {
            const totalIncome = filteredData.summary?.totalIncome || 0;
            const totalCost = filteredData.summary?.totalCost || 0;
            const totalProfit = filteredData.summary?.totalProfit || 0;
            const profitRate = totalIncome > 0 ? (totalProfit / totalIncome) * 100 : 0;
            const lossProjects = (filteredData.projects || []).filter(p => p.profit < 0);
            const costOverIncomeProjects = (filteredData.projects || []).filter(p => p.totalCost > p.totalIncome && p.totalIncome > 0);
            const highLaborProjects = (filteredData.projects || []).filter(p => p.totalIncome > 0 && (p.laborCostRate || 0) > 60);
            return (
              <>
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{ background: '#F0F5FF', border: '1px solid #BEDAFF' }}>
                  <DollarSign className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
                  <div>
                    <p className="text-xs" style={{ color: 'var(--color-text-3)' }}>总收入</p>
                    <p className="text-lg font-bold" style={{ color: 'var(--color-primary)' }}>{formatAmountSmart(totalIncome)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{ background: totalCost > totalIncome ? '#FFF2E8' : '#FFF7E8', border: `1px solid ${totalCost > totalIncome ? '#FF7D00' : '#FFCF8B'}` }}>
                  <Wallet className="w-5 h-5" style={{ color: totalCost > totalIncome ? '#F53F3F' : '#FF7D00' }} />
                  <div>
                    <p className="text-xs" style={{ color: 'var(--color-text-3)' }}>总成本</p>
                    <p className="text-lg font-bold" style={{ color: totalCost > totalIncome ? '#F53F3F' : '#FF7D00' }}>{formatAmountSmart(totalCost)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{ background: totalProfit >= 0 ? '#E8FFEA' : '#FFECE8', border: `1px solid ${totalProfit >= 0 ? '#00B42A' : '#F53F3F'}` }}>
                  <TrendingUp className="w-5 h-5" style={{ color: totalProfit >= 0 ? '#00B42A' : '#F53F3F' }} />
                  <div>
                    <p className="text-xs" style={{ color: 'var(--color-text-3)' }}>利润</p>
                    <p className="text-lg font-bold" style={{ color: totalProfit >= 0 ? '#00B42A' : '#F53F3F' }}>{formatAmountSmart(totalProfit)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{ background: profitRate >= 0 ? '#E8FFEA' : '#FFECE8', border: `1px solid ${profitRate >= 0 ? '#00B42A' : '#F53F3F'}` }}>
                  <Target className="w-5 h-5" style={{ color: profitRate >= 0 ? '#00B42A' : '#F53F3F' }} />
                  <div>
                    <p className="text-xs" style={{ color: 'var(--color-text-3)' }}>利润率</p>
                    <p className="text-lg font-bold" style={{ color: profitRate >= 0 ? '#00B42A' : '#F53F3F' }}>{formatPercent(profitRate)}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 px-4 py-3 rounded-xl" style={{ background: (lossProjects.length + costOverIncomeProjects.length) > 0 ? '#FFECE8' : '#E8FFEA', border: `1px solid ${(lossProjects.length + costOverIncomeProjects.length) > 0 ? '#F53F3F' : '#00B42A'}` }}>
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" style={{ color: (lossProjects.length + costOverIncomeProjects.length) > 0 ? '#F53F3F' : '#00B42A' }} />
                    <span className="text-xs font-medium" style={{ color: (lossProjects.length + costOverIncomeProjects.length) > 0 ? '#F53F3F' : '#00B42A' }}>
                      {(lossProjects.length + costOverIncomeProjects.length) > 0 ? '存在经营风险' : '经营正常'}
                    </span>
                  </div>
                  {lossProjects.length > 0 && (
                    <p className="text-xs" style={{ color: '#F53F3F' }}>亏损项目：{lossProjects.length} 个</p>
                  )}
                  {costOverIncomeProjects.length > 0 && (
                    <p className="text-xs" style={{ color: '#FF7D00' }}>成本超收：{costOverIncomeProjects.length} 个</p>
                  )}
                  {highLaborProjects.length > 0 && (
                    <p className="text-xs" style={{ color: '#FF7D00' }}>人工占比&gt;60%：{highLaborProjects.length} 个</p>
                  )}
                  {(lossProjects.length + costOverIncomeProjects.length + highLaborProjects.length) === 0 && (
                    <p className="text-xs" style={{ color: '#00B42A' }}>所有项目经营正常</p>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* 核心指标卡片 */}
      <div className={`grid grid-cols-2 lg:grid-cols-6 gap-4 transition-all duration-500 delay-150 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        {/* 总成本 */}
        <Card className="group hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 relative" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-1">
                  <p className="text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>总成本</p>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="w-3.5 h-3.5 cursor-help" style={{ color: 'var(--color-text-3)' }} />
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs">
                        <p className="text-xs">总成本 = 材料机械成本 + 工人工资总额 + 综合费用 + 税费</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-2xl font-bold" style={{ color: 'var(--foreground)' }}>
                    {formatWanYuan(filteredData?.summary.totalCost || 0).replace('¥', '')}
                  </span>
                  <span className="text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>万元</span>
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>项目累计投入</p>
              </div>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform duration-300" style={{ background: 'var(--color-muted)' }}>
                💰
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 材料机械成本 */}
        <Card className="group hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 relative" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <p className="text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>材料机械成本</p>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-2xl font-bold" style={{ color: '#FF7D00' }}>
                    {formatWanYuan(filteredData?.summary.totalSettlement || 0).replace('¥', '')}
                  </span>
                  <span className="text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>万元</span>
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>供应商及班组结算</p>
              </div>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform duration-300" style={{ background: '#FFF7E8' }}>
                📦
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 工人工资总额 */}
        <Card className="group hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 relative" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <p className="text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>人工总成本</p>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-2xl font-bold" style={{ color: '#165DFF' }}>
                    {formatWanYuan(filteredData?.summary.totalSalary || 0).replace('¥', '')}
                  </span>
                  <span className="text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>万元</span>
                </div>
                <p className="text-xs mt-1" style={{ color: filteredData?.summary.avgLaborCostRate && filteredData.summary.avgLaborCostRate > 60 ? '#FF7D00' : 'var(--color-text-3)' }}>
                  含班组结算 · 占比 {formatPercent(filteredData?.summary.avgLaborCostRate || 0)}%
                  {filteredData?.summary.avgLaborCostRate && filteredData.summary.avgLaborCostRate > 60 && ' · 偏高'}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform duration-300" style={{ background: '#F5E8FF' }}>
                👥
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 综合费用 */}
        <Card className="group hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 relative" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <p className="text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>综合费用</p>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-2xl font-bold" style={{ color: 'var(--color-cyan)' }}>
                    {formatWanYuan(filteredData?.summary.totalExpense || 0).replace('¥', '')}
                  </span>
                  <span className="text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>万元</span>
                </div>
                <p className="text-xs mt-1" style={{ color: filteredData?.summary.avgExpenseRate && filteredData.summary.avgExpenseRate > 20 ? '#F53F3F' : 'var(--color-text-3)' }}>
                  占比 {formatPercent(filteredData?.summary.avgExpenseRate || 0)}%
                  {filteredData?.summary.avgExpenseRate && filteredData.summary.avgExpenseRate > 20 && ' · 偏高'}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform duration-300" style={{ background: '#E8FFFE' }}>
                📋
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 税费 */}
        <Card className="group hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 relative" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-1">
                  <p className="text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>税费</p>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="w-3.5 h-3.5 cursor-help" style={{ color: 'var(--color-text-3)' }} />
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs">
                        <p className="text-xs">税费 = 开票金额 − 不含税收入，从产值结算自动计算</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-2xl font-bold" style={{ color: '#F77234' }}>
                    {formatWanYuan(filteredData?.summary.totalTax || 0).replace('¥', '')}
                  </span>
                  <span className="text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>万元</span>
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>
                  占比 {formatPercent(filteredData?.summary.avgTaxRate || 0)}%
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform duration-300" style={{ background: '#FFF3E8' }}>
                🧾
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 零星材料 */}
        <Card
          className="group hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 relative cursor-pointer"
          style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}
          onClick={() => setMiscDrill({ mode: 'summary' })}
        >
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-1">
                  <p className="text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>零星材料</p>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="w-3.5 h-3.5 cursor-help" style={{ color: 'var(--color-text-3)' }} />
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs">
                        <p className="text-xs">零星材料成本，自动计入项目总成本。点击查看按项目分类，可下钻明细</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-2xl font-bold" style={{ color: 'var(--color-text-3)' }}>
                    {formatWanYuan(filteredData?.summary.totalMiscMaterial || 0).replace('¥', '')}
                  </span>
                  <span className="text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>万元</span>
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>
                  占比 {formatPercent(filteredData?.summary.avgMiscMaterialRate || 0)}%
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform duration-300" style={{ background: 'var(--color-muted)' }}>
                📦
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 项目利润 */}
        <Card className="group hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 relative" style={{ background: 'linear-gradient(135deg, #00B42A 0%, #36D399 100%)', border: 'none' }}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-1">
                  <p className="text-sm font-medium" style={{ color: 'rgba(255,255,255,0.9)' }}>项目利润</p>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="w-3.5 h-3.5 cursor-help" style={{ color: 'rgba(255,255,255,0.7)' }} />
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs">
                        <p className="text-xs">利润 = 含税收入 - 总成本，利润率 = 利润 / 含税收入 × 100%</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
                <div className="flex items-baseline gap-1 mt-2">
                  <span className="text-2xl font-bold text-white">
                    {filteredData?.summary.totalProfit && filteredData.summary.totalProfit < 0 ? '-' : ''}{formatWanYuan(Math.abs(filteredData?.summary.totalProfit || 0)).replace('¥', '')}
                  </span>
                  <span className="text-xs font-medium" style={{ color: 'rgba(255,255,255,0.8)' }}>万元</span>
                </div>
                <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.9)' }}>
                  利润率 {formatPercent(filteredData?.summary.avgProfitRate || 0)}%
                  {(filteredData?.summary.totalProfit || 0) < 0 && ' · 亏损'}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl group-hover:scale-110 transition-transform duration-300" style={{ background: 'rgba(255,255,255,0.2)' }}>
                📈
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 收入/成本构成分析 */}
      {/* 资金闭环概览 */}
      {filteredData && (
        <div className={`transition-all duration-500 delay-200 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <Card className="hover:shadow-lg transition-all" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
            <CardHeader className="py-3 border-b" style={{ borderColor: 'var(--border)' }}>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                <Wallet className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                资金闭环概览
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                {[
                  { label: '已回款', value: filteredData.summary.totalClientPaid, desc: `回款率 ${formatPercent(filteredData.summary.avgPaymentRate)}%`, color: '#00B42A', bg: '#E8FFEA' },
                  { label: '应收未回', value: filteredData.summary.totalReceivable, desc: '客户侧待回款', color: filteredData.summary.totalReceivable > 0 ? '#FF7D00' : '#00B42A', bg: filteredData.summary.totalReceivable > 0 ? '#FFF7E8' : '#E8FFEA' },
                  { label: '已支付', value: filteredData.summary.totalCashOut, desc: `供应商 ${formatAmountSmart(filteredData.summary.totalSupplierPaid)} / 工资 ${formatAmountSmart(filteredData.summary.totalWorkerPaid)}`, color: 'var(--color-primary)', bg: '#E8F3FF' },
                  { label: '应付未付', value: filteredData.summary.totalPayable, desc: `付款率 ${formatPercent(filteredData.summary.avgPayablePaymentRate)}%`, color: filteredData.summary.totalPayable > 0 ? '#F53F3F' : '#00B42A', bg: filteredData.summary.totalPayable > 0 ? '#FFECE8' : '#E8FFEA' },
                  { label: '现金净流', value: filteredData.summary.totalNetCashFlow, desc: '已回款 - 已支付', color: filteredData.summary.totalNetCashFlow >= 0 ? '#00B42A' : '#F53F3F', bg: filteredData.summary.totalNetCashFlow >= 0 ? '#E8FFEA' : '#FFECE8' },
                  { label: '资金缺口', value: filteredData.summary.totalFundingGap, desc: filteredData.summary.totalFundingGap > 0 ? '需重点跟进' : '暂无缺口', color: filteredData.summary.totalFundingGap > 0 ? '#F53F3F' : '#00B42A', bg: filteredData.summary.totalFundingGap > 0 ? '#FFECE8' : '#E8FFEA' },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border px-3 py-3" style={{ borderColor: 'var(--border)', background: item.bg }}>
                    <p className="text-xs font-medium" style={{ color: 'var(--color-text-2)' }}>{item.label}</p>
                    <p className="text-xl font-bold tabular-nums mt-1" style={{ color: item.color }}>{formatAmountSmart(item.value)}</p>
                    <p className="text-xs mt-1 truncate" style={{ color: 'var(--color-text-3)' }} title={item.desc}>{item.desc}</p>
                    {item.label === '已支付' ? (
                      <button
                        type="button"
                        onClick={() => void openPayDetail()}
                        className="mt-1 text-xs text-[var(--color-primary)] hover:underline"
                      >
                        查看明细 / 对账
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className={`grid grid-cols-1 lg:grid-cols-2 gap-5 transition-all duration-500 delay-200 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
        <IncomeCompositionChart projectId={selectedProjectId} />
        <CostCompositionChart projectId={selectedProjectId} />
      </div>

      {/* 项目利润统计表格 */}
      <div className={`transition-all duration-500 delay-300 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
        <Card className="hover:shadow-lg transition-all" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
          <CardHeader className="py-3 border-b" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                <BarChart3 className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                项目利润统计
              </CardTitle>
              <div className="flex items-center gap-2">
                <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>{filteredData?.projects.length || 0} 个项目</span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {filteredData && (filteredData.projects?.length || 0) > 0 ? (
              <>
                {/* 桌面端表格 */}
                <div className="table-sticky hidden overflow-auto max-h-96 md:block">
                  <table className="w-full">
                    <thead className="sticky top-0 z-10">
                      <tr style={{ background: 'var(--color-muted)' }}>
                        <th className="px-4 py-3 text-left text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>项目名称</th>
                        <th className="px-4 py-3 text-center text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>状态</th>
                        <th className="px-4 py-3 text-right text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>总收入(万元)</th>
                        <th className="px-4 py-3 text-right text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>总成本(万元)</th>
                        <th className="px-4 py-3 text-right text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>材料机械(万元)</th>
                        <th className="px-4 py-3 text-right text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>工人工资(万元)</th>
                        <th className="px-4 py-3 text-right text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>综合费用(万元)</th>
                        <th className="px-4 py-3 text-right text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>税费(万元)</th>
                        <th className="px-4 py-3 text-right text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>零星材料(万元)</th>
                        <th className="px-4 py-3 text-right text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>利润(万元)</th>
                        <th className="px-4 py-3 text-center text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>利润率</th>
                        <th className="px-4 py-3 text-center text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>人工占比</th>
                        <th className="px-4 py-3 text-center text-xs font-medium" style={{ color: 'var(--color-text-3)' }}>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredData.projects.map((project, index) => (
                        <tr 
                          key={project.id} 
                          className={`transition-colors cursor-pointer ${project.profit < 0 ? 'bg-red-50 hover:bg-red-100' : index % 2 === 1 ? 'bg-[var(--color-muted)] hover:bg-blue-50' : 'hover:bg-blue-50'}`}
                        >
                          <td className="px-4 py-3">
                            <span className="font-medium text-sm" style={{ color: 'var(--foreground)' }}>
                              {project.name}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            {getStatusTag(project.status)}
                          </td>
                          <td className="px-4 py-3 text-right text-sm" style={{ color: 'var(--color-primary)' }}>
                            {project.totalIncome > 0 ? formatWanYuan(project.totalIncome) : '暂无数据'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm" style={{ color: 'var(--foreground)' }}>
                            {project.totalCost > 0 ? formatWanYuan(project.totalCost) : '暂无数据'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm" style={{ color: '#FF7D00' }}>
                            {project.settlementAmount > 0 ? formatWanYuan(project.settlementAmount) : '暂无数据'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm" style={{ color: '#165DFF' }}>
                            {project.salaryAmount > 0 ? formatWanYuan(project.salaryAmount) : '暂无数据'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm" style={{ color: 'var(--color-cyan)' }}>
                            {project.expenseAmount > 0 ? formatWanYuan(project.expenseAmount) : '暂无数据'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm" style={{ color: '#F77234' }}>
                            {project.taxAmount > 0 ? formatWanYuan(project.taxAmount) : '暂无数据'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm" style={{ color: 'var(--color-text-3)' }}>
                            {(project.miscMaterialAmount || 0) > 0 ? (
                              <button
                                type="button"
                                className="underline decoration-dotted underline-offset-4 hover:text-primary transition-colors cursor-pointer"
                                title="点击查看零星材料明细"
                                onClick={() => openMiscProjectDrill(Number(project.id), project.name)}
                              >
                                {formatWanYuan(project.miscMaterialAmount || 0)}
                              </button>
                            ) : '暂无数据'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm font-medium" style={{ color: project.profit >= 0 ? '#00B42A' : '#F53F3F' }}>
                            {project.profit !== 0 ? `${project.profit < 0 ? '-' : ''}${formatWanYuan(Math.abs(project.profit))}` : '暂无数据'}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <div className="w-16 h-2 rounded-full overflow-hidden" style={{ background: 'var(--color-muted)' }}>
                                <div 
                                  className="h-full rounded-full transition-all"
                                  style={{ 
                                    width: `${Math.min(Math.abs(project.profitRate), 100)}%`,
                                    background: project.profitRate >= 30 ? '#00B42A' : project.profitRate >= 10 ? '#FF7D00' : project.profitRate >= 0 ? '#FF7D00' : '#F53F3F'
                                  }}
                                />
                              </div>
                              <span className={`text-xs font-medium ${
                                project.profitRate < 0 ? 'text-red-600' :
                                project.profitRate < 10 ? 'text-orange-600' :
                                project.profitRate < 30 ? 'text-yellow-600' :
                                'text-green-600'
                              }`}>
                                {formatPercent(project.profitRate)}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span className={`text-sm ${project.laborCostRate > 50 ? 'text-orange-500 font-medium' : 'text-[var(--color-text-2)]'}`}>
                              {formatPercent(project.laborCostRate)}%
                              {project.laborCostRate > 50 && <span className="ml-1">⚠️</span>}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Link 
                                    href={`/projects/${project.id}`}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors"
                                    style={{ background: '#E8F3FF', color: 'var(--color-primary)' }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <Eye className="w-3 h-3" />
                                    查看
                                  </Link>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  <p className="text-xs">查看项目详情</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {/* 合计行 */}
                    <tfoot className="sticky bottom-0 z-10" style={{ background: '#E8F3FF' }}>
                      <tr style={{ background: '#E8F3FF' }}>
                        <td className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                          合计 ({filteredData.projects.length}个项目)
                        </td>
                        <td className="px-4 py-3 text-center text-sm" style={{ color: 'var(--color-text-3)' }}>-</td>
                        <td className="px-4 py-3 text-right text-sm font-semibold" style={{ color: 'var(--color-primary)' }}>
                          {formatWanYuan(filteredData.summary.totalIncome)}
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                          {formatWanYuan(filteredData.summary.totalCost)}
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-semibold" style={{ color: '#FF7D00' }}>
                          {formatWanYuan(filteredData.summary.totalSettlement)}
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-semibold" style={{ color: '#165DFF' }}>
                          {formatWanYuan(filteredData.summary.totalSalary)}
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-semibold" style={{ color: 'var(--color-cyan)' }}>
                          {formatWanYuan(filteredData.summary.totalExpense)}
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-semibold" style={{ color: '#F77234' }}>
                          {formatWanYuan(filteredData.summary.totalTax)}
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-semibold" style={{ color: 'var(--color-text-3)' }}>
                          {formatWanYuan(filteredData.summary.totalMiscMaterial || 0)}
                        </td>
                        <td className="px-4 py-3 text-right text-sm font-semibold" style={{ color: (filteredData.summary.totalProfit || 0) >= 0 ? '#00B42A' : '#F53F3F' }}>
                          {(filteredData.summary.totalProfit || 0) < 0 ? '-' : ''}{formatWanYuan(Math.abs(filteredData.summary.totalProfit || 0))}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-xs font-semibold" style={{ color: 'var(--color-primary)' }}>
                            {formatPercent(filteredData.summary.avgProfitRate)}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-xs font-semibold" style={{ color: 'var(--color-text-3)' }}>
                            {formatPercent(filteredData.summary.avgLaborCostRate)}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>-</span>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                
                {/* 移动端卡片式布局 */}
                <div className="md:hidden p-4 space-y-3">
                  {filteredData.projects.map((project) => (
                    <div 
                      key={project.id}
                      className={`p-4 rounded-lg border ${project.profit < 0 ? 'bg-red-50 border-red-200' : 'bg-card border-[var(--border)]'}`}
                      onClick={() => setSelectedProjectId(project.id.toString())}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span className="font-medium" style={{ color: 'var(--foreground)' }}>{project.name}</span>
                        {getStatusTag(project.status)}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <span style={{ color: 'var(--color-text-3)' }}>总收入：</span>
                          <span style={{ color: 'var(--color-primary)' }}>{project.totalIncome > 0 ? `${formatWanYuan(project.totalIncome)} 万元` : '暂无数据'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-text-3)' }}>总成本：</span>
                          <span style={{ color: 'var(--foreground)' }}>{project.totalCost > 0 ? `${formatWanYuan(project.totalCost)} 万元` : '暂无数据'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-text-3)' }}>材料机械：</span>
                          <span style={{ color: '#FF7D00' }}>{project.settlementAmount > 0 ? `${formatWanYuan(project.settlementAmount)} 万元` : '暂无数据'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-text-3)' }}>工人工资：</span>
                          <span style={{ color: '#165DFF' }}>{project.salaryAmount > 0 ? `${formatWanYuan(project.salaryAmount)} 万元` : '暂无数据'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-text-3)' }}>综合费用：</span>
                          <span style={{ color: 'var(--color-cyan)' }}>{project.expenseAmount > 0 ? `${formatWanYuan(project.expenseAmount)} 万元` : '暂无数据'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-text-3)' }}>税费：</span>
                          <span style={{ color: '#F77234' }}>{project.taxAmount > 0 ? `${formatWanYuan(project.taxAmount)} 万元` : '暂无数据'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-text-3)' }}>零星材料：</span>
                          <span style={{ color: 'var(--color-text-3)' }}>{(project.miscMaterialAmount || 0) > 0 ? `${formatWanYuan(project.miscMaterialAmount || 0)} 万元` : '暂无数据'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-text-3)' }}>利润：</span>
                          <span style={{ color: project.profit >= 0 ? '#00B42A' : '#F53F3F' }}>
                            {project.profit !== 0 ? `${project.profit < 0 ? '-' : ''}${formatWanYuan(Math.abs(project.profit))} 万元` : '暂无数据'}
                          </span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-text-3)' }}>利润率：</span>
                          <span className={`${
                            project.profitRate < 0 ? 'text-red-600' :
                            project.profitRate < 10 ? 'text-orange-600' :
                            project.profitRate < 30 ? 'text-yellow-600' :
                            'text-green-600'
                          }`}>
                            {formatPercent(project.profitRate)}%
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-[var(--border)] flex justify-end">
                        <Link 
                          href={`/projects/${project.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded text-xs"
                          style={{ background: '#E8F3FF', color: 'var(--color-primary)' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Eye className="w-3 h-3" />
                          查看详情
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="py-12 text-center">
                <BarChart3 className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--color-text-3)' }} />
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>暂无数据</p>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <HelpCircle className="w-4 h-4 mx-auto mt-2 cursor-help" style={{ color: 'var(--color-text-3)' }} />
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <p className="text-xs">请先录入相关业务数据</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 成本异常预警 */}
      {filteredData && (filteredData.warnings?.length || 0) > 0 && (
        <div className={`transition-all duration-500 delay-400 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <Card className="hover:shadow-lg transition-all" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
            <CardHeader className="py-3 border-b cursor-pointer" style={{ borderColor: 'var(--border)' }} onClick={() => toggleSection('warnings')}>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold" style={{ color: '#F53F3F' }}>
                  <AlertTriangle className="w-4 h-4" />
                  成本异常预警
                </CardTitle>
                <div className="flex items-center gap-2">
                  <span className="text-xs px-2 py-0.5 rounded" style={{ background: '#FFECE8', color: '#F53F3F' }}>
                    {filteredData.warnings?.length || 0} 项预警
                  </span>
                  {expandedSections.has('warnings') ? (
                    <ChevronUp className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />
                  ) : (
                    <ChevronDown className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />
                  )}
                </div>
              </div>
            </CardHeader>
            {expandedSections.has('warnings') && (
              <CardContent className="p-4">
                <div className="space-y-2">
                  {filteredData.warnings.map((warning, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-3 rounded-lg transition-all hover:shadow-md cursor-pointer"
                      style={{
                        background: warning.severity === 'high' ? '#FFECE8' : warning.severity === 'medium' ? '#FFF7E8' : '#E8F3FF',
                      }}
                      onClick={() => setSelectedProjectId(warning.projectId.toString())}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: warning.severity === 'high' ? '#FFB3A8' : warning.severity === 'medium' ? '#FFCF8B' : '#A8D4FF' }}>
                          {warning.severity === 'high' ? (
                            <AlertCircle className="w-4 h-4" style={{ color: '#F53F3F' }} />
                          ) : warning.severity === 'medium' ? (
                            <AlertTriangle className="w-4 h-4" style={{ color: '#FF7D00' }} />
                          ) : (
                            <AlertCircle className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                          )}
                        </div>
                        <div>
                          <span className="font-medium" style={{ color: 'var(--foreground)' }}>{warning.projectName}</span>
                          <span className="text-sm ml-2" style={{ color: warning.severity === 'high' ? '#F53F3F' : warning.severity === 'medium' ? '#FF7D00' : 'var(--color-primary)' }}>
                            {warning.message}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />
                    </div>
                  ))}
                </div>
              </CardContent>
            )}
          </Card>
        </div>
      )}

      {/* 无预警时显示正常状态 */}
      {filteredData && (filteredData.warnings?.length || 0) === 0 && (
        <div className={`transition-all duration-500 delay-400 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <Card className="hover:shadow-lg transition-all" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
            <CardContent className="py-8">
              <div className="flex items-center justify-center gap-3">
                <CheckCircle2 className="w-6 h-6" style={{ color: '#00B42A' }} />
                <span className="text-base font-medium" style={{ color: '#00B42A' }}>所有项目成本正常，暂无预警</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* 说明信息 */}
      <div className={`transition-all duration-500 delay-500 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
        <Card style={{ background: 'var(--color-muted)', border: '1px solid var(--border)' }}>
          <CardContent className="py-4">
            <div className="text-sm space-y-2" style={{ color: 'var(--color-text-3)' }}>
              <p><strong>数据说明：</strong></p>
              <ul className="list-disc list-inside space-y-1 ml-2">
                <li>总收入 = 开票金额总额 + 已签回的签证金额</li>
                <li>总成本 = 材料机械成本 + 工人工资总额 + 综合费用</li>
                <li>利润 = 总收入 - 总成本</li>
                <li>利润率 = 利润 ÷ 总收入 × 100%</li>
                <li>人工费占比 = 工人工资总额 ÷ 总成本 × 100%</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 零星材料下钻弹窗：按项目分类 → 项目明细 */}
      <Dialog open={miscDrill !== null} onOpenChange={(open) => { if (!open) setMiscDrill(null); }}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {miscDrill?.mode === 'summary' && '零星材料 · 按项目分类'}
              {miscDrill?.mode === 'project' && `零星材料明细 · ${miscDrill.projectName}`}
            </DialogTitle>
          </DialogHeader>

          {miscDrill?.mode === 'summary' && (
            <div className="space-y-2">
              {(filteredData?.projects || [])
                .filter(p => (p.miscMaterialAmount || 0) > 0)
                .sort((a, b) => (b.miscMaterialAmount || 0) - (a.miscMaterialAmount || 0))
                .map(p => (
                  <button
                    key={p.id}
                    type="button"
                    className="w-full flex items-center justify-between px-4 py-3 rounded-lg border hover:border-primary hover:bg-muted/50 transition-colors cursor-pointer text-left"
                    onClick={() => openMiscProjectDrill(p.id, p.name)}
                  >
                    <span className="text-sm font-medium">{p.name}</span>
                    <span className="flex items-center gap-2 text-sm">
                      <span className="font-semibold">¥{formatAmountSmart(p.miscMaterialAmount || 0)}</span>
                      <ChevronRight className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />
                    </span>
                  </button>
                ))}
              {(filteredData?.projects || []).filter(p => (p.miscMaterialAmount || 0) > 0).length === 0 && (
                <p className="text-sm text-center py-8" style={{ color: 'var(--color-text-3)' }}>暂无零星材料记录</p>
              )}
            </div>
          )}

          {miscDrill?.mode === 'project' && (
            <div>
              <button
                type="button"
                className="text-xs mb-3 underline underline-offset-2 hover:text-primary cursor-pointer"
                style={{ color: 'var(--color-text-3)' }}
                onClick={() => setMiscDrill({ mode: 'summary' })}
              >
                ← 返回按项目分类
              </button>
              {miscDrillLoading ? (
                <p className="text-sm text-center py-8" style={{ color: 'var(--color-text-3)' }}>加载中...</p>
              ) : miscDrillItems.length === 0 ? (
                <p className="text-sm text-center py-8" style={{ color: 'var(--color-text-3)' }}>该项目暂无零星材料明细</p>
              ) : (
                <div className="table-sticky max-h-[68vh] overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b" style={{ color: 'var(--color-text-3)' }}>
                        <th className="px-2 py-2 text-left font-medium">采购日期</th>
                        <th className="px-2 py-2 text-left font-medium">分类</th>
                        <th className="px-2 py-2 text-left font-medium">材料名称</th>
                        <th className="px-2 py-2 text-left font-medium">规格</th>
                        <th className="px-2 py-2 text-right font-medium">数量</th>
                        <th className="px-2 py-2 text-right font-medium">单价</th>
                        <th className="px-2 py-2 text-right font-medium">金额</th>
                        <th className="px-2 py-2 text-left font-medium">供应商</th>
                      </tr>
                    </thead>
                    <tbody>
                      {miscDrillItems.map((item: any) => (
                        <tr key={item.id} className="border-b last:border-0">
                          <td className="px-2 py-2 whitespace-nowrap">{item.purchase_date}</td>
                          <td className="px-2 py-2 whitespace-nowrap">
                            <span
                              className="inline-block rounded-full px-2 py-0.5 text-xs"
                              style={{ backgroundColor: 'var(--color-muted)', color: 'var(--color-text-2)' }}
                            >
                              {item.category || '其他材料'}
                            </span>
                          </td>
                          <td className="px-2 py-2">{item.material_name}</td>
                          <td className="px-2 py-2">{item.specification || '-'}</td>
                          <td className="px-2 py-2 text-right">{item.quantity}{item.unit || ''}</td>
                          <td className="px-2 py-2 text-right">¥{formatAmountSmart(Number(item.unit_price) || 0)}</td>
                          <td className="px-2 py-2 text-right font-medium">¥{formatAmountSmart(Number(item.total_price) || 0)}</td>
                          <td className="px-2 py-2">{item.supplier || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      {payDetailOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-3" onClick={() => setPayDetailOpen(false)}>
          <div
            className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-xl bg-white p-4 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-base font-semibold text-[var(--foreground)]">已支付明细对账</p>
              <button type="button" onClick={() => setPayDetailOpen(false)} className="text-sm text-[var(--color-text-3)]">关闭</button>
            </div>

            {payDetailLoading ? (
              <p className="py-10 text-center text-sm text-[var(--color-text-3)]">正在取数…</p>
            ) : payDetail?.error ? (
              <p className="py-6 text-center text-sm text-[#CB2634]">{payDetail.error}</p>
            ) : payDetail ? (
              <div className="mt-3 space-y-3 overflow-y-auto text-xs">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <div className="rounded-lg bg-[var(--color-muted)] px-3 py-2">
                    <p className="text-[var(--color-text-3)]">供应商已付</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums">{formatAmountSmart(payDetail.totals?.supplierPaid || 0)}</p>
                    <p className="text-[var(--color-text-3)]">{payDetail.totals?.supplierPaymentRows || 0} 笔记录</p>
                  </div>
                  <div className="rounded-lg bg-[var(--color-muted)] px-3 py-2">
                    <p className="text-[var(--color-text-3)]">工资已发</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums">{formatAmountSmart(payDetail.totals?.workerPaid || 0)}</p>
                    <p className="text-[var(--color-text-3)]">{payDetail.totals?.salaryPaymentRows || 0} 笔记录</p>
                  </div>
                  <div className="rounded-lg bg-[#E8F3FF] px-3 py-2">
                    <p className="text-[#165DFF]">历史付款（老表，去重后）</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums">{formatAmountSmart(payDetail.totals?.legacyPaid || 0)}</p>
                    <p className="text-[#165DFF]">{payDetail.totals?.legacyRows || 0} 笔（已剔除重复 {payDetail.totals?.legacyDuplicateRows || 0} 笔）</p>
                  </div>
                  <div className="rounded-lg bg-[#FFF7E8] px-3 py-2">
                    <p className="text-[#B35B00]">项目错挂金额</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-[#B35B00]">{formatAmountSmart(payDetail.projectMismatchSum || 0)}</p>
                    <p className="text-[#B35B00]">付款项目≠合同项目</p>
                  </div>
                  <div className="rounded-lg bg-[#FFF1F0] px-3 py-2">
                    <p className="text-[#CB2634]">重复付款组</p>
                    <p className="mt-0.5 text-base font-semibold tabular-nums text-[#CB2634]">{(payDetail.duplicateGroups || []).length}</p>
                    <p className="text-[#CB2634]">同供应商+同日期+同金额</p>
                  </div>
                </div>

                <p className="text-[var(--color-text-3)]">
                  合计（供应商新表 + 历史付款去重后 + 工资已发）：
                  <b className="text-[var(--foreground)]">{formatAmountSmart(payDetail.totals?.grandTotalPaid || 0)}</b>
                  {payDetail.totals?.legacyDuplicateRows
                    ? `；另有 ${payDetail.totals.legacyDuplicateRows} 笔历史付款与新表重复（¥${formatAmountSmart(payDetail.totals?.legacyDuplicatePaid || 0)}）已剔除，不再计入`
                    : ''}
                </p>

                {(payDetail.projectMismatch || []).length > 0 ? (
                  <div className="rounded-lg border border-[#FFE7BA] p-2">
                    <p className="font-medium text-[#874D00]">⚠ 项目错挂的付款（这些钱记到了当前项目，但合同属于别的项目）</p>
                    <table className="mt-1 w-full">
                      <thead className="text-[var(--color-text-3)]">
                        <tr><th className="text-left">付款ID</th><th className="text-left">合同ID</th><th className="text-right">金额</th><th className="text-left">日期</th><th className="text-left">付款项目→合同项目</th></tr>
                      </thead>
                      <tbody>
                        {(payDetail.projectMismatch || []).slice(0, 10).map((row: any) => (
                          <tr key={row.id} className="border-t border-[var(--border)]">
                            <td>#{row.id}</td>
                            <td>#{row.contractId}</td>
                            <td className="text-right tabular-nums">{formatAmountSmart(row.amount)}</td>
                            <td>{String(row.date || '').slice(0, 10)}</td>
                            <td>{row.paymentProject} → {row.contractProject}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {(payDetail.duplicateGroups || []).length > 0 ? (
                  <div className="rounded-lg border border-[#FFCCC7] p-2">
                    <p className="font-medium text-[#CB2634]">⚠ 疑似重复付款</p>
                    <ul className="mt-1 space-y-0.5">
                      {(payDetail.duplicateGroups || []).slice(0, 8).map((group: any) => (
                        <li key={group.key}>
                          {group.key.replaceAll('|', ' / ')} → {group.count} 笔，合计 {formatAmountSmart(group.sum)}，ID：{group.ids.join('、')}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="rounded-lg border p-2">
                  <p className="font-medium text-[var(--foreground)]">按项目汇总（前 8）</p>
                  <table className="mt-1 w-full">
                    <thead className="text-[var(--color-text-3)]">
                      <tr><th className="text-left">项目</th><th className="text-right">供应商已付</th><th className="text-right">工资已发</th><th className="text-right">合计</th></tr>
                    </thead>
                    <tbody>
                      {(payDetail.byProject || []).slice(0, 8).map((row: any) => (
                        <tr key={row.projectId} className="border-t border-[var(--border)]">
                          <td>{row.projectName}</td>
                          <td className="text-right tabular-nums">{formatAmountSmart(row.supplierPaid)}</td>
                          <td className="text-right tabular-nums">{formatAmountSmart(row.workerPaid)}</td>
                          <td className="text-right tabular-nums">{formatAmountSmart(row.totalPaid)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-lg border p-2">
                  <p className="font-medium text-[var(--foreground)]">最大 10 笔付款</p>
                  <table className="mt-1 w-full">
                    <thead className="text-[var(--color-text-3)]">
                      <tr><th className="text-left">ID</th><th className="text-left">项目</th><th className="text-right">金额</th><th className="text-left">日期</th><th className="text-left">状态</th></tr>
                    </thead>
                    <tbody>
                      {(payDetail.largestPayments || []).slice(0, 10).map((row: any) => (
                        <tr key={row.id} className="border-t border-[var(--border)]">
                          <td>#{row.id}</td>
                          <td>{row.projectName}</td>
                          <td className="text-right tabular-nums">{formatAmountSmart(row.amount)}</td>
                          <td>{String(row.date || '').slice(0, 10)}</td>
                          <td>{row.status || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="text-[var(--color-text-3)]">
                  判断口径：已支付 = 供应商付款（有效状态）+ 工资发放记录。若「已支付」大于「总成本」，通常是上面两类异常造成。
                </p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

    </div>
  );
}
