'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';import { useRouter, useSearchParams } from 'next/navigation';
import {
  Download, FileText, Printer, History,
  Sparkles, RefreshCw, AlertTriangle, TrendingUp, TrendingDown,
  Minus, Eye, DollarSign, Users, Building2, Shield, Copy, Check,
  CircleDollarSign, CreditCard, Clock, Info, Archive, GitCompare,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { KpiCard, ChartCard, formatAmountSmart, formatPercent } from '@/components/business/common';
import dynamic from 'next/dynamic';
// ECharts 体积较大，仅在客户端懒加载，避免进入首屏 JS 包
const EChartsWrapper = dynamic(() => import('@/components/charts/echarts-wrapper'), {
  ssr: false,
  loading: () => <div className="h-[300px] w-full animate-pulse rounded-md bg-muted/40" />,
});
import { StandardDashboardLayout } from '@/components/dashboard/standard-layout';
import { CollapsibleSection } from '@/components/dashboard/collapsible-section';
import { HistoryArchiveDialog } from '@/components/dashboard/history-archive-dialog';
import { toast } from 'sonner';

import {
  ReportPreviewDialog, StatBox, EmptyState,
  type Overview, type ProjectItem, type PayablePlan, type LaborCostItem,
  type SupplierSettlementItem, type RiskItem, type TrendItem, type CostStructureItem,
  type Comparisons, type MonthlyReportData,
} from './_components/report-preview-dialog';

// ─── Types ─────────────────────────────────────────────
type ReportMode = 'boss' | 'analysis' | 'detail';

// ─── Helpers ───────────────────────────────────────────
const WAN = 10000;
const YI = 100000000;

function fmtAmt(v: number): string {
  if (v === 0) return '0';
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= YI) return `${sign}${(abs / YI).toFixed(2)}亿`;
  if (abs >= WAN) return `${sign}${(abs / WAN).toFixed(2)}万`;
  return `${sign}${abs.toFixed(2)}`;
}

function fmtPct(v: number, base?: number): string {
  if (base !== undefined && Math.abs(base) < WAN) return '基数较小，需核对';
  if (!isFinite(v)) return '-';
  const sign = v > 0 ? '+' : '';
  return `${sign}${v.toFixed(1)}%`;
}

function fmtChange(current: number, previous: number): { pct: string; amount: string } {
  const amount = current - previous;
  const amountStr = amount >= 0 ? `+${fmtAmt(amount)}` : fmtAmt(amount);
  if (previous === 0) return { pct: current > 0 ? '+100%' : '0%', amount: amountStr };
  const pct = ((current - previous) / previous) * 100;
  return { pct: fmtPct(pct, previous), amount: amountStr };
}

function riskColor(level: string): 'destructive' | 'secondary' | 'outline' {
  if (level === 'danger') return 'destructive';
  if (level === 'warning') return 'secondary';
  return 'outline';
}

function riskLabel(level: string): string {
  if (level === 'danger') return '高';
  if (level === 'warning') return '中';
  return '低';
}

// ─── Component ─────────────────────────────────────────
export default function MonthlyReportPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [month, setMonth] = useState(() => {
    // 支持从链接带入月份（我的提交、工作台待办、审批完成后跳回都会带 ?month=）
    const urlMonth = searchParams.get('month');
    if (urlMonth && /^\d{4}-\d{2}$/.test(urlMonth)) return urlMonth;
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [projectId, setProjectId] = useState(() => {
    const urlProject = searchParams.get('projectId');
    return urlProject && urlProject.trim() ? urlProject.trim() : 'all';
  });
  const [projects, setProjects] = useState<Array<{ id: number; name: string }>>([]);
  const [data, setData] = useState<MonthlyReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [reportMode, setReportMode] = useState<ReportMode>('boss');
  const [showZeroProjects, setShowZeroProjects] = useState(false);
  const [aiInterpreting, setAiInterpreting] = useState(false);
  const [aiContent, setAiContent] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [analysisData, setAnalysisData] = useState<{id:number;title:string;content:string;tags:string[]} | null>(null);
  const [monthAnalysisMap, setMonthAnalysisMap] = useState<Record<string, boolean>>({});

  // 加载该项目的所有已归档月度分析
  useEffect(() => {
    if (!data) return;
    const projId = projectId !== 'all' ? projectId : '';
    fetch('/api/ai/knowledge?category=成本分析&page_size=100')
      .then(r => r.json())
      .then(d => {
        if (d.success && Array.isArray(d.data)) {
          const map: Record<string, boolean> = {};
          d.data.forEach((doc: any) => {
            const ref = doc.source_ref || '';
            const match = ref.match(/monthly:(\d+):(\d{4}-\d{2})/);
            if (match && (!projId || match[1] === projId)) {
              map[match[2]] = true;
            }
          });
          setMonthAnalysisMap(map);
        }
      }).catch(() => {});
  }, [data, projectId]);
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  // Load projects
  useEffect(() => {
    fetch('/api/projects').then(r => r.json()).then(res => {
      const list = res.projects || res.data || (Array.isArray(res) ? res : []);
      setProjects(Array.isArray(list) ? list.map((p: Record<string, unknown>) => ({ id: p.id as number, name: p.name as string })) : []);
    }).catch(() => {});
  }, []);

  // Load data：切月/切项目时先清空旧数据，并用请求序号丢弃过期响应
  const loadSeqRef = useRef(0);
  const loadData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setData(null);
    try {
      const res = await fetch(`/api/reports/monthly/summary?month=${month}${projectId !== 'all' ? `&projectId=${projectId}` : ''}`);
      const json = await res.json();
      if (seq !== loadSeqRef.current) return;
      if (json.success) setData(json.data as MonthlyReportData);
      else toast.error(json.error || '加载失败');
    } catch {
      if (seq === loadSeqRef.current) toast.error('网络错误');
    }
    finally { if (seq === loadSeqRef.current) setLoading(false); }
  }, [month, projectId]);

  useEffect(() => { loadData(); }, [loadData]);

  // Filter suppliers: hide those with no current-month activity AND fully paid
  const filteredSuppliers = useMemo(() => {
    const all = data?.supplierPaymentsBySupplier ?? [];
    return all.filter(s => (s.monthSettlement || 0) > 0 || (s.monthPaid || 0) > 0 || (s.totalUnpaid || 0) > 0);
  }, [data?.supplierPaymentsBySupplier]);

  // Extract data
  const ov = (data?.overview ?? {}) as Overview;
  const projectList = (data?.projects ?? []) as ProjectItem[];
  const hasAmount = (value?: number) => Math.abs(Number(value) || 0) > 0.005;
  const projectsWithData = projectList.filter(
    (project) =>
      hasAmount(project.monthIncome) ||
      hasAmount(project.monthLaborSalaryCost) ||
      hasAmount(project.monthSalaryPaid) ||
      hasAmount(project.monthTeamSettlementCost),
  );
  const zeroProjects = projectList.filter(
    (project) =>
      !hasAmount(project.monthIncome) &&
      !hasAmount(project.monthLaborSalaryCost) &&
      !hasAmount(project.monthSalaryPaid) &&
      !hasAmount(project.monthTeamSettlementCost),
  );
  const visibleBossProjects = showZeroProjects ? projectList : projectsWithData;
  const pp = (data?.payablePlan ?? {}) as PayablePlan;
  const laborCosts = (data?.laborCostByProject ?? []) as LaborCostItem[];
  const supplierSettlements = (data?.supplierSettlementByProject ?? []) as SupplierSettlementItem[];
  const riskList = (data?.riskList ?? []) as RiskItem[];
  const trends = (data?.trends ?? []) as TrendItem[];
  const costStructure = (data?.costStructure ?? []) as CostStructureItem[];
  const comp = (data?.comparisons ?? {}) as Comparisons;
  const conclusion = (data?.businessConclusion ?? '') as string;
  const generatedAt = new Date().toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const completeness: string = '待计算';
  const scope = data?.statisticsScope ?? (projectId === 'all' ? '全部项目' : '指定项目');

  // ─── AI Interpretation ──────────────────────────────
  const handleAIInterpret = async () => {
    setAiInterpreting(true);
    setAiContent('');
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: `请对${month}月度经营月报进行深度分析解读，注意区分"经营利润"和"现金流"两个维度：1）本月经营整体评价（分别评述经营利润和现金净流）；2）经营利润分析（产值确认+签证-成本=经营利润，反映经营成果）；3）现金流分析（回款-支付=现金净流，反映资金压力）；4）回款滞后风险（回款账龄和未回款金额）；5）成本结构与应付压力；6）下月行动建议。\n\n以下是本月关键数据：\n本月产值：${fmtAmt(ov.monthIncome)}\n本月签证：${fmtAmt(ov.monthVisa ?? 0)}\n本月成本：${fmtAmt(ov.monthCost)}\n经营利润：${fmtAmt(ov.operatingProfit ?? 0)}（经营利润率${(ov.operatingProfitRate ?? 0).toFixed(1)}%）\n本月回款：${fmtAmt(ov.monthReceived)}\n本月实际支付：${fmtAmt(ov.monthActualPayment ?? 0)}\n现金净流：${fmtAmt(ov.cashNetFlow ?? 0)}\n累计签证：${fmtAmt(ov.cumulativeVisa ?? 0)}\n未回款：${fmtAmt(ov.unreceived)}\n人工未付：${fmtAmt(pp.laborUnpaid)}\n供应商未付：${fmtAmt(pp.supplierUnpaid)}\n资金缺口：${fmtAmt(pp.fundGap)}\n${data?.seasonalNote ? `\n季节性说明：${data.seasonalNote}` : ''}\n\n经营结论：${conclusion}` }],
          pageContext: '/reports/monthly',
        }),
      });
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      if (reader) {
        let buf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const chunk = line.slice(6).trim();
              if (chunk === '[DONE]') break;
              try {
                const parsed = JSON.parse(chunk);
                if (parsed.content) setAiContent(prev => prev + parsed.content);
              } catch { /* skip */ }
            }
          }
        }
      }
    } catch { toast.error('AI解读失败'); }
    finally { setAiInterpreting(false); }
  };

  // ─── Export handlers ────────────────────────────────
  const handleExportExcel = async () => {
    try {
      const res = await fetch(`/api/reports/monthly/export-excel?month=${month}${projectId !== 'all' ? `&projectId=${projectId}` : ''}`, { method: 'POST' });
      if (!res.ok) throw new Error();
      const json = await res.json();
      if (!json.success || !json.data?.base64) throw new Error();
      const byteChars = atob(json.data.base64);
      const byteNumbers = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: json.data.mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = json.data.fileName || `月度经营月报_${month}.xlsx`; a.click();
      URL.revokeObjectURL(url);
      toast.success('Excel导出成功');
    } catch { toast.error('导出失败'); }
  };

  const handleExportPDF = async () => {
    try {
      const res = await fetch(`/api/reports/monthly/export-pdf?month=${month}${projectId !== 'all' ? `&projectId=${projectId}` : ''}`, { method: 'POST' });
      if (!res.ok) throw new Error();
      const html = await res.text();
      // Open in new window for printing
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        // The HTML contains auto-print script, but we also trigger manually as backup
        printWindow.onload = () => {
          setTimeout(() => { try { printWindow.print(); } catch { /* */ } }, 600);
        };
        toast.success('打印窗口已打开，请在打印对话框中选择"另存为PDF"');
      } else {
        // Popup blocked fallback: download HTML file
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `月度经营月报_${month}.html`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('HTML文件已下载，请用浏览器打开后按 Ctrl+P 另存为PDF');
      }
    } catch { toast.error('导出失败'); }
  };

  const handlePrint = () => window.print();

  const handleCreateAnalysis = () => {
    // 跳转到独立填写页面：系统数据自动带出且只读，仅填写分析内容
    const params = new URLSearchParams({ month });
    if (projectId && projectId !== 'all') params.set('projectId', projectId);
    router.push(`/reports/monthly/fill?${params.toString()}`);
  };
  const handleViewAnalysis = () => {
    router.push(`/knowledge/${analysisData?.id}`);
  };

  const handleArchiveReport = async () => {
    if (!data) return;
    try {
      const res = await fetch('/api/reports/monthly/archives', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month, projectId, reportMode: 'boss', snapshotData: data }),
      });
      const result = await res.json();
      if (result.success) {
        toast.success(`${month} 月报已存档`);
      } else {
        toast.error(result.error || '存档失败');
      }
    } catch {
      toast.error('存档失败，请重试');
    }
  };

  const handleCopyConclusion = () => {
    navigator.clipboard.writeText(conclusion);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success('已复制');
  };

  // ─── Chart Options ──────────────────────────────────
  const profitRankOption = {
    tooltip: { trigger: 'axis' as const, formatter: (params: Array<{ name: string; value: number }>) => {
      const p = params[0];
      return `${p.name}<br/>月利润：${fmtAmt(p.value)}`;
    }},
    grid: { left: 120, right: 30, top: 10, bottom: 20 },
    xAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => fmtAmt(v) } },
    yAxis: { type: 'category' as const, data: [...projectList].sort((a, b) => a.profit - b.profit).slice(-10).map(p => p.name.length > 8 ? p.name.slice(0, 8) + '…' : p.name),
      axisLabel: { width: 100, overflow: 'truncate' as const } },
    series: [{ type: 'bar' as const, data: [...projectList].sort((a, b) => a.profit - b.profit).slice(-10).map(p => ({
      value: p.profit,
      itemStyle: { color: p.profit >= 0 ? '#00B42A' : '#F53F3F' },
    })) }],
  };

  const paymentRateOption = {
    tooltip: { trigger: 'axis' as const, formatter: (params: Array<{ name: string; value: number }>) => {
      const p = params[0]; return `${p.name}<br/>回款率：${p.value.toFixed(1)}%`;
    }},
    grid: { left: 120, right: 30, top: 10, bottom: 20 },
    xAxis: { type: 'value' as const, max: 100, axisLabel: { formatter: '{value}%' } },
    yAxis: { type: 'category' as const, data: [...projectList].sort((a, b) => a.paymentRate - b.paymentRate).slice(-10).map(p => p.name.length > 8 ? p.name.slice(0, 8) + '…' : p.name),
      axisLabel: { width: 100, overflow: 'truncate' as const } },
    series: [{ type: 'bar' as const, data: [...projectList].sort((a, b) => a.paymentRate - b.paymentRate).slice(-10).map(p => ({
      value: p.paymentRate,
      itemStyle: { color: p.paymentRate >= 80 ? '#00B42A' : p.paymentRate >= 50 ? '#FF7D00' : '#F53F3F' },
    })) }],
  };

  const trendOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['确认产值', '实际回款', '确认成本', '实际支付', '经营利润', '现金净流'], top: 0, type: 'scroll' as const },
    grid: { left: 60, right: 20, top: 50, bottom: 30 },
    xAxis: { type: 'category' as const, data: trends.map(t => t.month.slice(5)) },
    yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => fmtAmt(v) } },
    series: [
      { name: '确认产值', type: 'line', data: trends.map(t => t.income), smooth: true },
      { name: '实际回款', type: 'line', data: trends.map(t => t.received), smooth: true },
      { name: '确认成本', type: 'line', data: trends.map(t => t.cost), smooth: true, lineStyle: { type: 'dashed' } },
      { name: '实际支付', type: 'line', data: trends.map(t => t.actualPayment ?? 0), smooth: true, lineStyle: { type: 'dashed' } },
      { name: '经营利润', type: 'line', data: trends.map(t => t.operatingProfit ?? 0), smooth: true, lineStyle: { width: 2 },
        itemStyle: { color: '#00B42A' }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(16,185,129,0.15)' }, { offset: 1, color: 'rgba(16,185,129,0)' }] } } },
      { name: '现金净流', type: 'line', data: trends.map(t => t.cashNetFlow ?? 0), smooth: true, lineStyle: { width: 2 },
        itemStyle: { color: '#FF7D00' }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(245,158,11,0.15)' }, { offset: 1, color: 'rgba(245,158,11,0)' }] } } },
    ],
  };

  const costStructureOption = {
    tooltip: { trigger: 'item' as const, formatter: (p: { name: string; value: number; percent: number }) => `${p.name}：${fmtAmt(p.value)}（${p.percent.toFixed(1)}%）` },
    legend: { orient: 'vertical' as const, right: 10, top: 'center' },
    series: [{ type: 'pie', radius: ['40%', '70%'], center: ['40%', '50%'], avoidLabelOverlap: true,
      label: { formatter: '{b}\n{d}%' },
      data: costStructure }],
  };

  const payablePressureOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['人工未付', '供应商未付'], top: 0 },
    grid: { left: 120, right: 30, top: 40, bottom: 20 },
    xAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => fmtAmt(v) } },
    yAxis: { type: 'category' as const,
      data: [...projectList].sort((a, b) => ((a.salaryTotal - a.totalPayment) + a.supplierUnpaid) - ((b.salaryTotal - b.totalPayment) + b.supplierUnpaid)).slice(-8).map(p => p.name.length > 8 ? p.name.slice(0, 8) + '…' : p.name),
      axisLabel: { width: 100, overflow: 'truncate' as const } },
    series: [
      { name: '人工未付', type: 'bar', stack: 'total', data: [...projectList].sort((a, b) => ((a.salaryTotal - a.totalPayment) + a.supplierUnpaid) - ((b.salaryTotal - b.totalPayment) + b.supplierUnpaid)).slice(-8).map(p => Math.max(0, p.salaryTotal - p.totalPayment)), itemStyle: { color: '#FF7D00' } },
      { name: '供应商未付', type: 'bar', stack: 'total', data: [...projectList].sort((a, b) => ((a.salaryTotal - a.totalPayment) + a.supplierUnpaid) - ((b.salaryTotal - b.totalPayment) + b.supplierUnpaid)).slice(-8).map(p => p.supplierUnpaid), itemStyle: { color: '#F53F3F' } },
    ],
  };

  const unpaidComposeOption = {
    tooltip: { trigger: 'item' as const, formatter: (p: { name: string; value: number; percent: number }) => `${p.name}：${fmtAmt(p.value)}（${p.percent.toFixed(1)}%）` },
    series: [{ type: 'pie', radius: ['40%', '70%'], center: ['50%', '50%'],
      label: { formatter: '{b}\n{d}%' },
      data: [
        { name: '人工未付', value: pp.laborUnpaid, itemStyle: { color: '#FF7D00' } },
        { name: '供应商未付', value: pp.supplierUnpaid, itemStyle: { color: '#F53F3F' } },
      ].filter(d => d.value > 0),
    }],
  };

  const supplierTop10Option = {
    tooltip: { trigger: 'axis' as const, formatter: (params: Array<{ name: string; value: number }>) => {
      const p = params[0]; return `${p.name}<br/>未付：${fmtAmt(p.value)}`;
    }},
    grid: { left: 120, right: 30, top: 10, bottom: 20 },
    xAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => fmtAmt(v) } },
    yAxis: { type: 'category' as const,
      data: [...supplierSettlements].sort((a, b) => a.unpaid - b.unpaid).slice(-10).map(s => s.supplierName.length > 8 ? s.supplierName.slice(0, 8) + '…' : s.supplierName),
      axisLabel: { width: 100, overflow: 'truncate' as const } },
    series: [{ type: 'bar', data: [...supplierSettlements].sort((a, b) => a.unpaid - b.unpaid).slice(-10).map(s => ({
      value: s.unpaid, itemStyle: { color: '#165DFF' },
    })) }],
  };

  const supplierTrendOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['供应商结算', '供应商付款'], top: 0 },
    grid: { left: 60, right: 20, top: 40, bottom: 30 },
    xAxis: { type: 'category' as const, data: trends.map(t => t.month.slice(5)) },
    yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => fmtAmt(v) } },
    series: [
      { name: '供应商结算', type: 'bar', data: trends.map(t => t.supplierSettlement ?? 0), itemStyle: { color: '#6366f1' } },
      { name: '供应商付款', type: 'bar', data: trends.map(t => t.supplierPayment ?? 0), itemStyle: { color: '#00B42A' } },
    ],
  };

  // ─── Change tags ────────────────────────────────────
  const ChangeTag = ({ current, previous, invert = false }: { current: number; previous: number; invert?: boolean }) => {
    if (previous === 0 && current === 0) return <span className="text-xs text-muted-foreground">-</span>;
    const { pct, amount } = fmtChange(current, previous);
    const isPositive = current > previous;
    const isGood = invert ? !isPositive : isPositive;
    return (
      <span className={`inline-flex items-center gap-0.5 text-xs ${isGood ? 'text-emerald-600' : 'text-muted-foreground'}`}>
        {isPositive ? <TrendingUp className="w-3 h-3" /> : current < previous ? <TrendingDown className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
        {pct}（{amount}）
      </span>
    );
  };

  // ─── Render ─────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background" ref={printRef}>
      <div className="max-w-[1600px] mx-auto px-4 md:px-6 py-4 md:py-6 space-y-4 md:space-y-6 print:px-0">

        {/* ─── Top Bar ─── */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-semibold tracking-tight">月度经营月报</h1>
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
              <SelectContent>{generateMonthOptions()}</SelectContent>
            </Select>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部项目</SelectItem>
                {projects.map(p => <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>生成：{generatedAt}</span>
              <Badge variant={completeness === '完整' ? 'default' : 'secondary'} className="text-[10px] px-1.5 py-0">
                {completeness || '未知'}
              </Badge>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-muted rounded-md p-0.5 text-xs">
              {([['boss', '老板汇报'], ['analysis', '分析'], ['detail', '项目明细']] as const).map(([mode, label]) => (
                <button key={mode} onClick={() => setReportMode(mode as ReportMode)}
                  className={`px-3 py-1.5 rounded-sm transition-colors ${reportMode === mode ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground'}`}>
                  {label}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              className="bg-[var(--color-primary)] text-white shadow-sm hover:bg-[var(--color-primary-dark)]"
              onClick={handleCreateAnalysis}
            >
              <FileText className="w-3.5 h-3.5 mr-1" />{analysisData ? '查看本月分析' : '写本月分析'}
            </Button>
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}><RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />刷新</Button>
            <Button variant="outline" size="sm" onClick={handleExportPDF}><FileText className="w-3.5 h-3.5 mr-1" />PDF</Button>
            <Button variant="outline" size="sm" onClick={() => setShowPreview(true)}><Eye className="w-3.5 h-3.5 mr-1" />预览</Button>
            <Button variant="outline" size="sm" onClick={handlePrint}><Printer className="w-3.5 h-3.5 mr-1" />打印</Button>
            <Button variant="outline" size="sm" onClick={handleArchiveReport} disabled={!data}><Archive className="w-3.5 h-3.5 mr-1" />存档</Button>
            <Button variant="outline" size="sm" onClick={() => setShowHistory(true)}><History className="w-3.5 h-3.5 mr-1" />历史</Button>
          </div>
        </div>

        {loading && !data ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground"><RefreshCw className="w-5 h-5 animate-spin mr-2" />加载中…</div>
        ) : (
          <>
            {/* ─── 老板汇报：当月各项目报量与工资（极简） ─── */}
            {reportMode === 'boss' && (
              <Card>
                <CardHeader className="pb-3 pt-4 px-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                      <Eye className="w-4 h-4" /> {month} 各项目报量与工资
                    </CardTitle>
                    <span className="text-xs text-muted-foreground">
                      {projectsWithData.length} 个项目有数据
                      {zeroProjects.length > 0 ? ` · ${zeroProjects.length} 个无数据已折叠` : ''}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      { label: '本月产值（开票额）', value: fmtAmt(ov.monthIncome), color: 'var(--foreground)' },
                      {
                        label: '工人工资应发',
                        value: fmtAmt(projectList.reduce((sum, project) => sum + (project.monthLaborSalaryCost || 0), 0)),
                        color: '#165DFF',
                      },
                      {
                        label: '工人实发（月度工资）',
                        value: fmtAmt(
                          ov.monthSalaryPaid
                            ?? projectList.reduce((sum, project) => sum + (project.monthSalaryPaid || 0), 0),
                        ),
                        color: '#00B42A',
                      },
                      {
                        label: '班组结算',
                        value: fmtAmt(projectList.reduce((sum, project) => sum + (project.monthTeamSettlementCost || 0), 0)),
                        color: '#FF7D00',
                      },
                    ].map((item) => (
                      <div key={item.label} className="rounded-lg bg-muted/40 px-3 py-2">
                        <div className="text-xs text-muted-foreground">{item.label}</div>
                        <div className="mt-0.5 text-lg font-semibold tabular-nums" style={{ color: item.color }}>
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="table-sticky max-h-[68vh] overflow-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-xs text-muted-foreground">
                          <th className="py-2 px-2 text-left">项目</th>
                          <th className="py-2 px-2 text-right">本月产值（开票额）</th>
                          <th className="py-2 px-2 text-right">工人工资应发</th>
                          <th className="py-2 px-2 text-right">工人实发（月度工资）</th>
                          <th className="py-2 px-2 text-right">班组结算</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleBossProjects.map((project, index) => (
                          <tr
                            key={project.id}
                            className={`border-b last:border-0 hover:bg-muted/30 ${index % 2 === 1 ? 'bg-muted/10' : ''}`}
                          >
                            <td className="py-2 px-2">{project.name}</td>
                            <td className="py-2 px-2 text-right tabular-nums">{fmtAmt(project.monthIncome)}</td>
                            <td className="py-2 px-2 text-right tabular-nums">{fmtAmt(project.monthLaborSalaryCost ?? 0)}</td>
                            <td className="py-2 px-2 text-right tabular-nums">{fmtAmt(project.monthSalaryPaid ?? 0)}</td>
                            <td className="py-2 px-2 text-right tabular-nums">{fmtAmt(project.monthTeamSettlementCost ?? 0)}</td>
                          </tr>
                        ))}
                        {zeroProjects.length > 0 ? (
                          <tr className="border-b last:border-0">
                            <td colSpan={5} className="py-2 px-2">
                              <button
                                type="button"
                                onClick={() => setShowZeroProjects((value) => !value)}
                                className="text-xs text-[var(--color-primary)] hover:underline"
                              >
                                {showZeroProjects
                                  ? `收起 ${zeroProjects.length} 个无数据项目`
                                  : `还有 ${zeroProjects.length} 个项目本月无数据（展开查看）`}
                              </button>
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-[var(--color-primary)]/25 bg-muted/40 font-semibold">
                          <td className="py-2 px-2">合计</td>
                          <td className="py-2 px-2 text-right tabular-nums">{fmtAmt(projectList.reduce((sum, project) => sum + (project.monthIncome || 0), 0))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{fmtAmt(projectList.reduce((sum, project) => sum + (project.monthLaborSalaryCost || 0), 0))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{fmtAmt(projectList.reduce((sum, project) => sum + (project.monthSalaryPaid || 0), 0))}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{fmtAmt(projectList.reduce((sum, project) => sum + (project.monthTeamSettlementCost || 0), 0))}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}



            {/* ─── Payable Plan ─── */}
            {reportMode === 'analysis' && (
              <Card>
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <DollarSign className="w-4 h-4" /> 应付资金计划
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <StatBox label="本月应付合计" value={pp.totalPayable} />
                    <StatBox label="人工未付" value={pp.laborUnpaid} sub={`已付 ${fmtAmt(pp.laborPaid)}`}  />
                    <StatBox label="供应商未付" value={pp.supplierUnpaid} sub={`已付 ${fmtAmt(pp.supplierPaid)}`}  />
                    <StatBox label="预计资金缺口" value={pp.fundGap} sub={`可用回款 ${fmtAmt(pp.monthAvailable)}`}  />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <ChartCard title="项目应付压力排行" unit="元">
                      <EChartsWrapper option={payablePressureOption} style={{ height: 300 }} />
                    </ChartCard>
                    <ChartCard title="未付构成" unit="元">
                      <EChartsWrapper option={unpaidComposeOption} style={{ height: 300 }} />
                    </ChartCard>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* ─── Project Rankings ─── */}
            {reportMode === 'analysis' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <ChartCard title="项目利润排行" unit="元">
                  <EChartsWrapper option={profitRankOption} style={{ height: 280 }} />
                </ChartCard>
                <ChartCard title="项目回款率排行" unit="%">
                  <EChartsWrapper option={paymentRateOption} style={{ height: 280 }} />
                </ChartCard>
              </div>
            )}

            {/* ─── 回款滞后分析 ─── */}
            {reportMode !== 'boss' && data?.collectionLagAnalysis && data.collectionLagAnalysis.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-500" /> 回款滞后分析
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="hidden table-sticky max-h-[68vh] overflow-auto md:block">
                    <table className="w-full text-sm">
                      <thead><tr className="border-b text-muted-foreground text-xs">
                        <th className="text-left py-2 px-2">项目名称</th>
                        <th className="text-right py-2 px-2">累计确认产值</th>
                        <th className="text-right py-2 px-2">累计应回款</th>
                        <th className="text-right py-2 px-2">累计已回款</th>
                        <th className="text-right py-2 px-2">应收未回</th>
                        <th className="text-center py-2 px-2">账龄</th>
                        <th className="text-left py-2 px-2">预计回款时间</th>
                        <th className="text-left py-2 px-2">回款责任人</th>
                      </tr></thead>
                      <tbody>
                        {data.collectionLagAnalysis.map((item, idx) => (
                          <tr key={idx} className="border-b last:border-0 hover:bg-muted/50">
                            <td className="py-2 px-2 font-medium">{item.projectName}</td>
                            <td className="text-right py-2 px-2">{formatAmountSmart(item.cumulativeOutput)}</td>
                            <td className="text-right py-2 px-2">{formatAmountSmart(item.cumulativeReceivable)}</td>
                            <td className="text-right py-2 px-2">{formatAmountSmart(item.cumulativeReceived)}</td>
                            <td className="text-right py-2 px-2 font-semibold">
                              {item.unreceived > 0 ? formatAmountSmart(item.unreceived) : (item.isOverCollected ? `超收 ${formatAmountSmart(item.overCollectedAmount || 0)}` : '已结清')}
                            </td>
                            <td className="text-center py-2 px-2">
                              <Badge variant="outline">
                                {item.agingCategory}
                              </Badge>
                            </td>
                            <td className="py-2 px-2 text-muted-foreground">{item.estimatedPaymentDate || '-'}</td>
                            <td className="py-2 px-2">{item.responsiblePerson || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {/* 回款季节性说明 */}
                  <div className="space-y-3 md:hidden">
                    {data.collectionLagAnalysis.map((item, idx) => (
                      <article key={idx} className="space-y-3 rounded-lg border p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-medium">{item.projectName}</h3>
                            <p className="mt-1 text-xs text-muted-foreground">{item.responsiblePerson || '未设置责任人'}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="rounded-md bg-muted/50 p-2">
                            <div className="text-muted-foreground">累计确认产值</div>
                            <div className="mt-1 font-medium">{formatAmountSmart(item.cumulativeOutput)}</div>
                          </div>
                          <div className="rounded-md bg-muted/50 p-2">
                            <div className="text-muted-foreground">累计应回款</div>
                            <div className="mt-1 font-medium">{formatAmountSmart(item.cumulativeReceivable)}</div>
                          </div>
                          <div className="rounded-md bg-muted/50 p-2">
                            <div className="text-muted-foreground">累计已回款</div>
                            <div className="mt-1 font-medium text-emerald-600">{formatAmountSmart(item.cumulativeReceived)}</div>
                          </div>
                          <div className="rounded-md bg-muted/50 p-2">
                            <div className="text-muted-foreground">应收未回</div>
                            <div className="mt-1 font-semibold">
                              {item.unreceived > 0 ? formatAmountSmart(item.unreceived) : (item.isOverCollected ? `超收 ${formatAmountSmart(item.overCollectedAmount || 0)}` : '已结清')}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2 text-xs">
                          <span className="text-muted-foreground">账龄</span>
                          <Badge variant="outline">
                            {item.agingCategory}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          预计回款时间：{item.estimatedPaymentDate || '-'}
                        </div>
                      </article>
                    ))}
                  </div>
                  {data?.seasonalNote && (
                    <div className="mt-3 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg text-sm text-amber-800 dark:text-amber-200 flex items-start gap-2">
                      <Info className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{data.seasonalNote}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* ─── Trend Charts ─── */}
            {reportMode !== 'boss' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ChartCard title="近6个月趋势" unit="元">
                <EChartsWrapper option={trendOption} style={{ height: 300 }} />
              </ChartCard>
              <ChartCard title="成本构成" unit="元">
                <EChartsWrapper option={costStructureOption} style={{ height: 300 }} />
              </ChartCard>
              <ChartCard title="供应商结算与付款趋势" unit="元">
                <EChartsWrapper option={supplierTrendOption} style={{ height: 300 }} />
              </ChartCard>
              <ChartCard title="供应商未付 Top10" unit="元">
                <EChartsWrapper option={supplierTop10Option} style={{ height: 300 }} />
              </ChartCard>
            </div>
            )}

            {/* ─── Detail Tables (Collapsible) ─── */}
            {reportMode !== 'boss' && (
            <CollapsibleSection
              title="明细台账"
              badge="3"
              defaultOpen={false}
              icon={<FileText className="w-4 h-4" />}
            >
            <Tabs defaultValue="labor" className="w-full">
              <div className="overflow-x-auto pb-1">
                <TabsList className="w-max min-w-full justify-start">
                  <TabsTrigger value="labor" className="flex items-center gap-1.5 whitespace-nowrap"><Users className="w-3.5 h-3.5" />人工成本</TabsTrigger>
                  <TabsTrigger value="labor-analysis" className="flex items-center gap-1.5 whitespace-nowrap"><Users className="w-3.5 h-3.5" />用工分析</TabsTrigger>
                  <TabsTrigger value="supplier" className="flex items-center gap-1.5 whitespace-nowrap"><Building2 className="w-3.5 h-3.5" />供应商结算</TabsTrigger>
                  <TabsTrigger value="supplier-payment" className="flex items-center gap-1.5 whitespace-nowrap"><CreditCard className="w-3.5 h-3.5" />供应商付款</TabsTrigger>
                  <TabsTrigger value="projects" className="flex items-center gap-1.5 whitespace-nowrap"><Shield className="w-3.5 h-3.5" />项目明细</TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="labor">
                <Card>
                  <CardContent className="p-0">
                    <div className="table-sticky max-h-[68vh] overflow-auto">
                      {/* Desktop table */}
                      <div className="hidden md:block">
                        <table className="w-full text-sm">
                          <thead><tr className="border-b text-muted-foreground text-xs">
                            <th className="text-left py-2.5 px-3 sticky left-0 bg-background">项目</th>
                            <th className="text-right py-2.5 px-3">在场人数</th>
                            <th className="text-right py-2.5 px-3">工资应付</th>
                            <th className="text-right py-2.5 px-3">工资已付</th>
                            <th className="text-right py-2.5 px-3">工资未付</th>
                            <th className="text-right py-2.5 px-3">未付人数</th>
                            <th className="text-left py-2.5 px-3">最早欠付</th>
                          </tr></thead>
                          <tbody>{laborCosts.map((l, i) => (
                            <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                              <td className="py-2.5 px-3 sticky left-0 bg-background font-medium">{l.projectName}</td>
                              <td className="py-2.5 px-3 text-right">{l.inServiceCount}</td>
                              <td className="py-2.5 px-3 text-right">{fmtAmt(l.salaryPayable)}</td>
                              <td className="py-2.5 px-3 text-right text-emerald-600">{fmtAmt(l.salaryPaid)}</td>
                              <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtAmt(l.salaryUnpaid)}</td>
                              <td className="py-2.5 px-3 text-right">{l.unpaidWorkers}</td>
                              <td className="py-2.5 px-3">{l.earliestUnpaidMonth || '-'}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                      {/* Mobile cards */}
                      <div className="md:hidden space-y-3 p-3">
                        {laborCosts.map((l, i) => (
                          <div key={i} className="border rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-medium">{l.projectName}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-sm">
                              <div><span className="text-muted-foreground">应付</span><br />{fmtAmt(l.salaryPayable)}</div>
                              <div><span className="text-muted-foreground">已付</span><br /><span className="text-emerald-600">{fmtAmt(l.salaryPaid)}</span></div>
                              <div><span className="text-muted-foreground">未付</span><br /><span className="text-muted-foreground">{fmtAmt(l.salaryUnpaid)}</span></div>
                            </div>
                            <div className="text-xs text-muted-foreground">{l.inServiceCount}人 | 未付{l.unpaidWorkers}人{ l.earliestUnpaidMonth ? ` | 最早欠付${l.earliestUnpaidMonth}` : ''}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    {laborCosts.length === 0 && <EmptyState message="暂无人工成本数据" />}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="labor-analysis">
                <Card>
                  <CardContent className="p-4 space-y-4">
                    {!data?.laborAnalysis?.hasData ? (
                      <EmptyState message="本月未填报用工分析（不影响成本计算，仅用于工时去向分析）" />
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                          <div className="rounded-lg border p-3">
                            <p className="text-xs text-muted-foreground">点工总工时</p>
                            <p className="mt-1 text-lg font-semibold tabular-nums">{data.laborAnalysis.totalHours.toLocaleString('zh-CN')} 小时</p>
                          </div>
                          <div className="rounded-lg border p-3">
                            <p className="text-xs text-muted-foreground">点工金额</p>
                            <p className="mt-1 text-lg font-semibold tabular-nums">¥{data.laborAnalysis.totalAmount.toLocaleString('zh-CN')}</p>
                          </div>
                          <div className="rounded-lg border p-3">
                            <p className="text-xs text-muted-foreground">管理人员工资（单列）</p>
                            <p className="mt-1 text-lg font-semibold tabular-nums">¥{data.laborAnalysis.managementGross.toLocaleString('zh-CN')}</p>
                          </div>
                          <div className="rounded-lg border p-3">
                            <p className="text-xs text-muted-foreground">已填项目</p>
                            <p className="mt-1 text-lg font-semibold tabular-nums">{data.laborAnalysis.byProject.length}</p>
                          </div>
                        </div>

                        <div>
                          <p className="mb-2 text-sm font-medium">按工作内容分类</p>
                          <div className="table-sticky max-h-[68vh] overflow-auto">
                            <table className="w-full text-sm">
                              <thead><tr className="border-b text-xs text-muted-foreground">
                                <th className="py-2 pr-3 text-left">分类</th>
                                <th className="py-2 pr-3 text-right">工时</th>
                                <th className="py-2 pr-3 text-right">金额</th>
                                <th className="py-2 text-right">工时占比</th>
                              </tr></thead>
                              <tbody>
                                {data.laborAnalysis.byCategory.map((row) => (
                                  <tr key={row.category} className="border-b last:border-0">
                                    <td className="py-2 pr-3">{row.category}</td>
                                    <td className="py-2 pr-3 text-right tabular-nums">{row.hours.toLocaleString('zh-CN')}</td>
                                    <td className="py-2 pr-3 text-right tabular-nums">¥{row.amount.toLocaleString('zh-CN')}</td>
                                    <td className="py-2 text-right tabular-nums">{row.ratio}%</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <p className="text-xs text-muted-foreground">
                          说明：用工分析仅用于成本分析与查账，金额不进入本月成本计算；成本仍以工资表/结算单为准。
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="supplier">
                <Card>
                  <CardContent className="p-0">
                    <div className="table-sticky max-h-[68vh] overflow-auto">
                      <div className="hidden md:block">
                        <table className="w-full text-sm">
                          <thead><tr className="border-b text-muted-foreground text-xs">
                            <th className="text-left py-2.5 px-3 sticky left-0 bg-background">项目</th>
                            <th className="text-left py-2.5 px-3">供应商</th>
                            <th className="text-left py-2.5 px-3">合同</th>
                            <th className="text-right py-2.5 px-3">累计结算</th>
                            <th className="text-right py-2.5 px-3">应付</th>
                            <th className="text-right py-2.5 px-3">已付</th>
                            <th className="text-right py-2.5 px-3">未付</th>
                            <th className="text-right py-2.5 px-3">付款率</th>
                            <th className="text-left py-2.5 px-3">账龄</th>
                          </tr></thead>
                          <tbody>{supplierSettlements.map((s, i) => (
                            <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                              <td className="py-2.5 px-3 sticky left-0 bg-background font-medium">{s.projectName}</td>
                              <td className="py-2.5 px-3">{s.supplierName}</td>
                              <td className="py-2.5 px-3 max-w-[120px] truncate" title={s.contractName}>{s.contractName}</td>
                              <td className="py-2.5 px-3 text-right">{fmtAmt(s.totalSettlement)}</td>
                              <td className="py-2.5 px-3 text-right">{fmtAmt(s.payable)}</td>
                              <td className="py-2.5 px-3 text-right text-emerald-600">{fmtAmt(s.paid)}</td>
                              <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtAmt(s.unpaid)}</td>
                              <td className="py-2.5 px-3 text-right">{s.paymentRate.toFixed(1)}%</td>
                              <td className="py-2.5 px-3">{s.aging}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                      <div className="md:hidden space-y-3 p-3">
                        {supplierSettlements.map((s, i) => (
                          <div key={i} className="border rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-medium">{s.projectName}</span>
                            </div>
                            <div className="text-sm text-muted-foreground">{s.supplierName} · {s.contractName}</div>
                            <div className="grid grid-cols-3 gap-2 text-sm">
                              <div><span className="text-muted-foreground">应付</span><br />{fmtAmt(s.payable)}</div>
                              <div><span className="text-muted-foreground">已付</span><br /><span className="text-emerald-600">{fmtAmt(s.paid)}</span></div>
                              <div><span className="text-muted-foreground">未付</span><br /><span className="text-muted-foreground">{fmtAmt(s.unpaid)}</span></div>
                            </div>
                            <div className="text-xs text-muted-foreground">付款率{s.paymentRate.toFixed(1)}% · 账龄{s.aging}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    {supplierSettlements.length === 0 && <EmptyState message="暂无供应商结算数据" />}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="supplier-payment">
                <Card>
                  <CardContent className="p-0">
                    <div className="table-sticky max-h-[68vh] overflow-auto">
                      <div className="hidden md:block">
                        <table className="w-full text-sm">
                          <thead><tr className="border-b text-muted-foreground text-xs">
                            <th className="text-left py-2.5 px-3 sticky left-0 bg-background">供应商</th>
                            <th className="text-left py-2.5 px-3">所属项目</th>
                            <th className="text-center py-2.5 px-1 bg-primary/5" colSpan={3}>本月</th>
                            <th className="text-center py-2.5 px-1" colSpan={4}>累计</th>
                          </tr>
                          <tr className="border-b text-muted-foreground text-xs">
                            <th className="py-1 px-3" /><th className="py-1 px-3" />
                            <th className="text-right py-1 px-3 bg-primary/5">本月结算</th>
                            <th className="text-right py-1 px-3 bg-primary/5">本月付款</th>
                            <th className="text-right py-1 px-3 bg-primary/5">本月未付</th>
                            <th className="text-right py-1 px-3">累计结算</th>
                            <th className="text-right py-1 px-3">累计已付</th>
                            <th className="text-right py-1 px-3">累计未付</th>
                            <th className="text-right py-1 px-3">付款率</th>
                          </tr></thead>
                          <tbody>{filteredSuppliers.map((s: { supplierName: string; projectName: string; monthSettlement: number; monthPaid: number; totalSettlement: number; totalPaid: number; totalUnpaid: number; totalPayable: number; paymentRate: number }, i: number) => {
                            const monthUnpaid = Math.max((s.monthSettlement || 0) - (s.monthPaid || 0), 0);
                            return (
                            <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                              <td className="py-2.5 px-3 sticky left-0 bg-background font-medium">{s.supplierName}</td>
                              <td className="py-2.5 px-3">{s.projectName}</td>
                              <td className="py-2.5 px-3 text-right bg-primary/5 font-medium">{fmtAmt(s.monthSettlement)}</td>
                              <td className="py-2.5 px-3 text-right bg-primary/5 text-emerald-600">{fmtAmt(s.monthPaid)}</td>
                              <td className="py-2.5 px-3 text-right bg-primary/5 text-muted-foreground">{fmtAmt(monthUnpaid)}</td>
                              <td className="py-2.5 px-3 text-right">{fmtAmt(s.totalSettlement)}</td>
                              <td className="py-2.5 px-3 text-right text-emerald-600">{fmtAmt(s.totalPaid)}</td>
                              <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtAmt(s.totalUnpaid)}</td>
                              <td className="py-2.5 px-3 text-right">{s.paymentRate.toFixed(1)}%</td>
                            </tr>
                          );})}</tbody>
                          <tfoot><tr className="border-t-2 font-semibold text-sm bg-muted/30">
                            <td className="py-2.5 px-3 sticky left-0 bg-muted/30">合计</td>
                            <td className="py-2.5 px-3" />
                            <td className="py-2.5 px-3 text-right bg-primary/5">{fmtAmt(filteredSuppliers.reduce((sum: number, s: { monthSettlement: number }) => sum + (s.monthSettlement || 0), 0))}</td>
                            <td className="py-2.5 px-3 text-right bg-primary/5 text-emerald-600">{fmtAmt(filteredSuppliers.reduce((sum: number, s: { monthPaid: number }) => sum + (s.monthPaid || 0), 0))}</td>
                            <td className="py-2.5 px-3 text-right bg-primary/5 text-muted-foreground">{fmtAmt(Math.max(filteredSuppliers.reduce((sum: number, s: { monthSettlement: number; monthPaid: number }) => sum + (s.monthSettlement || 0) - (s.monthPaid || 0), 0), 0))}</td>
                            <td className="py-2.5 px-3 text-right">{fmtAmt(filteredSuppliers.reduce((sum: number, s: { totalSettlement: number }) => sum + (s.totalSettlement || 0), 0))}</td>
                            <td className="py-2.5 px-3 text-right text-emerald-600">{fmtAmt(filteredSuppliers.reduce((sum: number, s: { totalPaid: number }) => sum + (s.totalPaid || 0), 0))}</td>
                            <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtAmt(filteredSuppliers.reduce((sum: number, s: { totalUnpaid: number }) => sum + (s.totalUnpaid || 0), 0))}</td>
                            <td className="py-2.5 px-3 text-right">—</td>
                          </tr></tfoot>
                        </table>
                      </div>
                      <div className="md:hidden space-y-3 p-3">
                        {filteredSuppliers.map((s: { supplierName: string; projectName: string; monthSettlement: number; monthPaid: number; totalSettlement: number; totalPaid: number; totalUnpaid: number; paymentRate: number }, i: number) => (
                          <div key={i} className="border rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-medium">{s.supplierName}</span>
                              <span className="text-xs text-muted-foreground">{s.projectName}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-sm bg-primary/5 rounded p-2">
                              <div><span className="text-muted-foreground text-xs">本月结算</span><br />{fmtAmt(s.monthSettlement)}</div>
                              <div><span className="text-muted-foreground text-xs">本月付款</span><br /><span className="text-emerald-600">{fmtAmt(s.monthPaid)}</span></div>
                              <div><span className="text-muted-foreground text-xs">本月未付</span><br /><span className="text-muted-foreground">{fmtAmt(Math.max((s.monthSettlement||0)-(s.monthPaid||0),0))}</span></div>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-sm">
                              <div><span className="text-muted-foreground">累计结算</span><br />{fmtAmt(s.totalSettlement)}</div>
                              <div><span className="text-muted-foreground">累计已付</span><br /><span className="text-emerald-600">{fmtAmt(s.totalPaid)}</span></div>
                              <div><span className="text-muted-foreground">累计未付</span><br /><span className="text-muted-foreground">{fmtAmt(s.totalUnpaid)}</span></div>
                            </div>
                            <div className="text-xs text-muted-foreground">付款率 {s.paymentRate.toFixed(1)}%</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    {filteredSuppliers.length === 0 && <EmptyState message="暂无供应商付款数据" />}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="projects">
                <Card>
                  <CardContent className="p-0">
                    <div className="table-sticky max-h-[68vh] overflow-auto">
                      <div className="hidden md:block">
                        <table className="w-full text-sm">
                          <thead><tr className="border-b text-muted-foreground text-xs">
                            <th className="text-left py-2.5 px-3 sticky left-0 bg-background">项目</th>
                            <th className="text-right py-2.5 px-3">月产值</th>
                            <th className="text-right py-2.5 px-3">月签证</th>
                            <th className="text-right py-2.5 px-3">月成本</th>
                            <th className="text-right py-2.5 px-3">经营利润</th>
                            <th className="text-right py-2.5 px-3">经营利润率</th>
                            <th className="text-right py-2.5 px-3">月回款</th>
                            <th className="text-right py-2.5 px-3">月支付</th>
                            <th className="text-right py-2.5 px-3">现金净流</th>
                            <th className="text-right py-2.5 px-3">累计签证</th>
                            <th className="text-right py-2.5 px-3">回款率</th>
                            <th className="text-right py-2.5 px-3">人数</th>
                          </tr></thead>
                          <tbody>{projectList.map((p) => (
                            <tr key={p.id} className="border-b last:border-0 hover:bg-muted/50 cursor-pointer" onClick={() => router.push(`/projects/${p.id}`)}>
                              <td className="py-2.5 px-3 sticky left-0 bg-background font-medium">{p.name}</td>
                              <td className="py-2.5 px-3 text-right">{fmtAmt(p.monthConfirmedOutput)}</td>
                              <td className="py-2.5 px-3 text-right">{fmtAmt(p.monthApprovedVisa)}</td>
                              <td className="py-2.5 px-3 text-right">{fmtAmt(p.monthConfirmedCost)}</td>
                              <td className={`py-2.5 px-3 text-right font-medium ${p.operatingProfit >= 0 ? 'text-emerald-600' : 'text-muted-foreground'}`}>{fmtAmt(p.operatingProfit)}</td>
                              <td className="py-2.5 px-3 text-right">{(p.operatingProfitRate ?? 0).toFixed(1)}%</td>
                              <td className="py-2.5 px-3 text-right text-emerald-600">{fmtAmt(p.totalReceived)}</td>
                              <td className="py-2.5 px-3 text-right">{fmtAmt(p.monthActualPayment)}</td>
                              <td className={`py-2.5 px-3 text-right font-medium ${p.cashNetFlow >= 0 ? 'text-blue-600' : 'text-muted-foreground'}`}>{fmtAmt(p.cashNetFlow)}</td>
                              <td className="py-2.5 px-3 text-right">{fmtAmt(p.cumulativeVisa)}</td>
                              <td className="py-2.5 px-3 text-right">{p.paymentRate.toFixed(1)}%</td>
                              <td className="py-2.5 px-3 text-right">{p.inServiceCount}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      </div>
                      <div className="md:hidden space-y-3 p-3">
                        {projectList.map((p) => (
                          <div key={p.id} className="border rounded-lg p-3 space-y-2 cursor-pointer" onClick={() => router.push(`/projects/${p.id}`)}>
                            <div className="flex items-center justify-between">
                              <span className="font-medium">{p.name}</span>
                              <Badge variant={p.operatingProfit >= 0 ? 'default' : 'destructive'}>{p.operatingProfit >= 0 ? '盈利' : '亏损'}</Badge>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-sm">
                              <div><span className="text-muted-foreground">经营利润</span><br /><span className={p.operatingProfit >= 0 ? 'text-emerald-600' : 'text-muted-foreground'}>{fmtAmt(p.operatingProfit)}</span></div>
                              <div><span className="text-muted-foreground">现金净流</span><br /><span className={p.cashNetFlow >= 0 ? 'text-blue-600' : 'text-muted-foreground'}>{fmtAmt(p.cashNetFlow)}</span></div>
                              <div><span className="text-muted-foreground">回款率</span><br />{p.paymentRate.toFixed(1)}%</div>
                            </div>
                            <div className="text-xs text-muted-foreground">月产值{fmtAmt(p.monthConfirmedOutput)} | 月签证{fmtAmt(p.monthApprovedVisa)} | 月成本{fmtAmt(p.monthConfirmedCost)} | {p.inServiceCount}人</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    {projectList.length === 0 && <EmptyState message="暂无项目数据" />}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
            </CollapsibleSection>
            )}

            {/* ─── AI Interpretation ─── */}
            {reportMode !== 'boss' && (aiInterpreting || aiContent) && (
              <Card className="border-l-4 border-l-primary/60">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Sparkles className="w-4 h-4" /> AI 经营解读
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="text-sm leading-relaxed whitespace-pre-line">
                    {aiContent || '正在分析中…'}
                    {aiInterpreting && <span className="animate-pulse">▊</span>}
                  </div>
                  {aiContent && !aiInterpreting && (
                    <Button variant="ghost" size="sm" className="mt-2" onClick={() => { navigator.clipboard.writeText(aiContent); toast.success('已复制'); }}>
                      <Copy className="w-3.5 h-3.5 mr-1" />复制解读
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}

            {/* ─── Footer ─── */}
            <div className="text-xs text-muted-foreground text-center py-4 border-t space-y-1 print:hidden">
              <p>数据更新时间：{generatedAt} | 统计范围：{scope} | 统计口径：已审核报量+已审批签证-已作废记录</p>
              <p>数据来源：甲方报量、甲方付款、工人工资、供应商结算、综合费用、零星材料</p>
              {ov.monthIncome === 0 && <p className="text-amber-600">本月暂无产值数据，请确认报量是否已录入</p>}
            </div>
          </>
        )}

        {/* ─── History Archive Dialog ─── */}
        <HistoryArchiveDialog
          open={showHistory}
          onOpenChange={setShowHistory}
          currentMonth={month}
          projectId={projectId}
          onArchive={handleArchiveReport}
          onLoadArchive={(archive) => {
            setMonth(archive.month);
            if (archive.snapshot_data?.summary) {
              setData(prev => ({ ...prev, ...archive.snapshot_data }));
            }
            setShowHistory(false);
          }}
        />

        {/* ─── Report Preview Dialog ─── */}
        {showPreview && data && (
          <ReportPreviewDialog
            month={month}
            projectName={projectId === 'all' ? '全部项目' : projects.find(p => String(p.id) === projectId)?.name || ''}
            data={data}
            onClose={() => setShowPreview(false)}
            onExportPDF={handleExportPDF}
          />
        )}
      </div>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────

function generateMonthOptions() {
  const options = [];
  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    options.push(<SelectItem key={val} value={val}>{val}</SelectItem>);
  }
  return options;
}
