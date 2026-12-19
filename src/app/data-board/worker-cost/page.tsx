'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from 'recharts';
import { Users, DollarSign, Clock, AlertCircle, RefreshCw } from 'lucide-react';
import { KpiCard, ChartCard, formatAmountSmart, formatPercent, RiskBadge } from '@/components/business/common';
import { StandardDashboardLayout } from '@/components/dashboard/standard-layout';
import { CollapsibleSection } from '@/components/dashboard/collapsible-section';
import { LinkableCell } from '@/components/linkable-cell';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { SALARY_PAYMENT_TOLERANCE } from '@/lib/salary-payment-rules';

interface Worker {
  id: number;
  name: string;
  project_id: number;
  status: string;
}

interface WorkerSalary {
  id: number;
  worker_id: number;
  project_id: number;
  year_month: string;
  gross_pay: number | string | { [key: string]: string | number };
  net_pay: number | string | { [key: string]: string | number };
  paid_amount: number | string | { [key: string]: string | number };
}

interface Project {
  id: number;
  name: string;
}

interface ProjectStats {
  id?: number;
  unpaid: number;
  name: string;
  activeCount: number;
  grossPay: number;
  netPay: number;
  paid: number;
}

interface Stats {
  projectCount: number;
  activeWorkerCount: number;
  totalGrossPay: number;
  totalNetPay: number;
  totalPaid: number;
  totalUnpaid: number;
}

// 安全转换 numeric 类型
function toNumber(value: number | string | { [key: string]: string | number } | null | undefined): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = parseFloat(value);
    return isNaN(parsed) ? 0 : parsed;
  }
  // 处理 Decimal.js 对象格式
  if (typeof value === 'object') {
    if ('$numberDecimal' in value) {
      const parsed = parseFloat(String(value.$numberDecimal));
      return isNaN(parsed) ? 0 : parsed;
    }
    // 处理 { "0": "-", "1": "2", ... } 格式
    const str = Object.keys(value)
      .filter(k => !isNaN(Number(k)))
      .sort((a, b) => Number(a) - Number(b))
      .map(k => String(value[k]))
      .join('');
    const parsed = parseFloat(str);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

// 格式化金额
function formatCurrency(amount: number): string {
  return amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const CHART_COLORS = ['var(--color-primary)', '#00B42A', '#FF7D00', '#F53F3F', '#165DFF', '#ec4899', '#06b6d4', '#84cc16'];

export default function WorkerCostDashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [salaries, setSalaries] = useState<WorkerSalary[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  // 加载数据
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [projectsRes, workersRes, salariesRes, paymentsRes] = await Promise.all([
        fetch('/api/projects', { credentials: 'include' }),
        fetch('/api/workers', { credentials: 'include' }),
        fetch('/api/worker-salaries', { credentials: 'include' }),
        fetch('/api/worker-payments', { credentials: 'include' }),
      ]);

      const projectsData = await projectsRes.json();
      const workersData = await workersRes.json();
      const salariesData = await salariesRes.json();
      const paymentsData = await paymentsRes.json();

      const projectsArray = Array.isArray(projectsData.projects) ? projectsData.projects
        : Array.isArray(projectsData.data) ? projectsData.data
        : Array.isArray(projectsData) ? projectsData : [];
      
      const workersArray = Array.isArray(workersData.workers) ? workersData.workers
        : Array.isArray(workersData.data) ? workersData.data
        : Array.isArray(workersData) ? workersData : [];
      
      const salariesArray = Array.isArray(salariesData.salaries) ? salariesData.salaries
        : Array.isArray(salariesData.data) ? salariesData.data
        : Array.isArray(salariesData) ? salariesData : [];
      
      const paymentsArray = Array.isArray(paymentsData.data) ? paymentsData.data
        : Array.isArray(paymentsData.payments) ? paymentsData.payments
        : Array.isArray(paymentsData) ? paymentsData : [];
      
      setProjects(projectsArray);
      setWorkers(workersArray);
      setSalaries(salariesArray);
      setPayments(paymentsArray);
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 根据筛选过滤数据
  const filteredWorkers = useMemo(() => {
    if (selectedProject === 'all') return workers;
    return workers.filter(w => toNumber(w.project_id) === Number(selectedProject));
  }, [workers, selectedProject]);

  const filteredSalaries = useMemo(() => {
    if (selectedProject === 'all') return salaries;
    return salaries.filter(s => toNumber(s.project_id) === Number(selectedProject));
  }, [salaries, selectedProject]);

  // 发放记录（以工资发放页为准：已发 = 发放记录表直接汇总，与工资发放页严格一致）
  const filteredPayments = useMemo(() => {
    if (selectedProject === 'all') return payments;
    return payments.filter(p => toNumber(p.project_id) === Number(selectedProject));
  }, [payments, selectedProject]);

  // 统计数据
  const stats = useMemo(() => {
    const projectCount = selectedProject === 'all' ? projects.length : (selectedProject !== 'all' && selectedProject ? 1 : 0);
    
    // 在岗工人数（去重）
    const activeWorkerIds = new Set<number>();
    filteredWorkers.forEach(w => {
      if (w.status === 'in_service' || !w.status) {
        activeWorkerIds.add(w.id);
      }
    });
    const activeWorkerCount = activeWorkerIds.size;
    
    // 工资统计
    let totalGrossPay = 0; // 应付（应发工资 gross_pay）
    let totalNetPay = 0;   // 实发（扣除后的 net_pay）
    let totalPaid = 0;    // 已付（以发放记录表为准，与工资发放页一致）
    
    filteredSalaries.forEach(s => {
      totalGrossPay += toNumber(s.gross_pay);
      totalNetPay += toNumber(s.net_pay);
    });
    
    totalPaid = filteredPayments.reduce((sum, p) => sum + toNumber(p.amount), 0);
    
    // 未付口径 A：按「人」计算 max(0, 实发 - 已发) 再汇总
    // 超额发放的人不冲减其他人的未付（避免与下月预支款回收重复扣减）
    // 与项目表格口径完全一致：按「项目 + 人」计算，避免同一人在不同项目的超额互相冲减
    const workerBalance = new Map<string, { net: number; paid: number }>();
    filteredSalaries.forEach(s => {
      const key = `${toNumber(s.project_id)}:${toNumber(s.worker_id)}`;
      const row = workerBalance.get(key) || { net: 0, paid: 0 };
      row.net += toNumber(s.net_pay);
      workerBalance.set(key, row);
    });
    filteredPayments.forEach(p => {
      const key = `${toNumber(p.project_id)}:${toNumber(p.worker_id)}`;
      const row = workerBalance.get(key);
      if (row) row.paid += toNumber(p.amount);
    });
    let totalUnpaid = 0;
    workerBalance.forEach(row => {
      const diff = Math.round((row.net - row.paid) * 100) / 100;
      if (Math.abs(diff) > SALARY_PAYMENT_TOLERANCE) totalUnpaid += Math.max(0, diff);
    });
    totalUnpaid = Math.round(totalUnpaid * 100) / 100;
    
    return { projectCount, activeWorkerCount, totalGrossPay, totalNetPay, totalPaid, totalUnpaid };
  }, [projects, selectedProject, filteredWorkers, filteredSalaries, filteredPayments]);

  // 项目汇总表格数据 - 按项目年度汇总
  const projectSummaryData = useMemo(() => {
    const projectMap = new Map<number, ProjectStats>();
    
    // 初始化所有项目
    const projectList = selectedProject === 'all' ? projects : projects.filter(p => p.id === Number(selectedProject));
    projectList.forEach(p => {
      projectMap.set(p.id, { id: p.id, name: p.name, activeCount: 0, grossPay: 0, netPay: 0, paid: 0, unpaid: 0 });
    });
    
    // 统计在岗人数
    filteredWorkers.forEach(w => {
      if (w.status === 'in_service' || !w.status) {
        const pid = toNumber(w.project_id);
        const data = projectMap.get(pid);
        if (data) data.activeCount++;
      }
    });
    
    // 统计工资 - 应付(gross_pay)、实发(net_pay)
    filteredSalaries.forEach(s => {
      const pid = toNumber(s.project_id);
      const data = projectMap.get(pid);
      if (data) {
        data.grossPay += toNumber(s.gross_pay);  // 应付（应发工资）
        data.netPay += toNumber(s.net_pay);      // 实发
      }
    });
    
    // 已付以发放记录表为准（与工资发放页一致）
    filteredPayments.forEach(p => {
      const pid = toNumber(p.project_id);
      const data = projectMap.get(pid);
      if (data) {
        data.paid += toNumber(p.amount);
      }
    });
    
    // 未付口径 A：按「项目内每个人」计算 max(0, 实发 - 已发) 再汇总
    const balanceMap = new Map<string, { projectId: number; net: number; paid: number }>();
    filteredSalaries.forEach(s => {
      const key = `${toNumber(s.project_id)}:${toNumber(s.worker_id)}`;
      const row = balanceMap.get(key) || { projectId: toNumber(s.project_id), net: 0, paid: 0 };
      row.net += toNumber(s.net_pay);
      balanceMap.set(key, row);
    });
    filteredPayments.forEach(p => {
      const key = `${toNumber(p.project_id)}:${toNumber(p.worker_id)}`;
      const row = balanceMap.get(key);
      if (row) row.paid += toNumber(p.amount);
    });
    const unpaidByProject = new Map<number, number>();
    balanceMap.forEach(row => {
      const diff = Math.round((row.net - row.paid) * 100) / 100;
      if (Math.abs(diff) <= SALARY_PAYMENT_TOLERANCE) return;
      if (diff <= 0) return;
      unpaidByProject.set(row.projectId, (unpaidByProject.get(row.projectId) || 0) + diff);
    });

    return Array.from(projectMap.values()).map(item => ({
      ...item,
      unpaid: Math.round((unpaidByProject.get(Number(item.id)) || 0) * 100) / 100,
    }));
  }, [projects, selectedProject, filteredWorkers, filteredSalaries, filteredPayments]);

  // 饼图数据（按实发金额占比）
  const pieData = useMemo(() => {
    return projectSummaryData
      .filter(d => d.netPay > 0)
      .map((d, i) => ({
        name: d.name,
        value: d.netPay,
        color: CHART_COLORS[i % CHART_COLORS.length],
      }));
  }, [projectSummaryData]);

  // 月度趋势数据（已发金额以发放记录表为准）
  const monthlyTrendData = useMemo(() => {
    const monthlyMap = new Map<string, { month: string; amount: number }>();
    
    filteredPayments.forEach(p => {
      const month = p.year_month ? p.year_month.substring(0, 7) : (p.payment_date ? String(p.payment_date).substring(0, 7) : '未知');
      const existing = monthlyMap.get(month) || { month, amount: 0 };
      existing.amount += toNumber(p.amount);
      monthlyMap.set(month, existing);
    });
    
    return Array.from(monthlyMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12);
  }, [filteredPayments]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">加载中...</div>
      </div>
    );
  }

  return (
    <StandardDashboardLayout
      title="工人成本统计看板"
      loading={loading}
      filterBar={
        <div className="mobile-filter-grid sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2">
          <Select value={selectedProject} onValueChange={setSelectedProject}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="选择项目" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部项目</SelectItem>
              {projects.map(p => (
                <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button
            onClick={loadData}
            className="flex w-full items-center justify-center rounded-md p-2 transition-colors hover:bg-accent sm:w-auto"
            title="刷新数据"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      }
      kpiSection={
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard label="项目总数" value={stats.projectCount.toString()} />
          <KpiCard label="现场工人数" value={stats.activeWorkerCount.toString()} />
          <KpiCard label="应付金额" value={stats.totalGrossPay} amountMode />
          <KpiCard label="实发金额" value={stats.totalNetPay} amountMode />
          <KpiCard label="已付金额" value={stats.totalPaid} amountMode />
          <KpiCard label="未付金额" value={stats.totalUnpaid} amountMode
            risk={stats.totalUnpaid > 0 ? 'danger' : 'normal'} />
        </div>
      }
      chartSection={
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="各项目人工成本占比" height={280}>
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={2}
                    dataKey="value"
                    label={({ name, percent }: { name: string; percent: number }) => `${name} ${(percent * 100).toFixed(1)}%`}
                    labelLine={false}
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value: number) => [formatAmountSmart(value), '人工成本']}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[280px] text-muted-foreground">
                暂无数据
              </div>
            )}
          </ChartCard>

          <ChartCard title="近12个月人工成本支出趋势" height={280}>
            {monthlyTrendData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={monthlyTrendData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis 
                    dataKey="month" 
                    tick={{ fontSize: 12 }}
                    tickFormatter={(v: string) => v.substring(5)}
                  />
                  <YAxis 
                    tick={{ fontSize: 12 }}
                    tickFormatter={(v: number) => formatAmountSmart(v)}
                  />
                  <Tooltip 
                    formatter={(value: number) => [formatAmountSmart(value), '已付工资']}
                    labelFormatter={(label) => `${label}`}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="amount" 
                    stroke="#3b82f6" 
                    strokeWidth={2}
                    dot={{ fill: 'var(--color-primary)', r: 4 }}
                    name="已付工资"
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[280px] text-muted-foreground">
                暂无数据
              </div>
            )}
          </ChartCard>
        </div>
      }
      ledgerSection={
        <CollapsibleSection title="项目年度工资汇总" defaultOpen={true}>
          <div className="table-sticky hidden max-h-[68vh] overflow-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-3 font-medium">项目名称</th>
                  <th className="text-right p-3 font-medium">在岗人数</th>
                  <th className="text-right p-3 font-medium">应付金额</th>
                  <th className="text-right p-3 font-medium">实发金额</th>
                  <th className="text-right p-3 font-medium">已付金额</th>
                  <th className="text-right p-3 font-medium">未付金额</th>
                </tr>
              </thead>
              <tbody>
                {projectSummaryData.map((item, idx) => (
                  <tr key={idx} className="border-b hover:bg-muted/30">
                    <td className="p-3 font-medium">
                      <LinkableCell href={`/projects/${item.id || ''}`}>{item.name}</LinkableCell>
                    </td>
                    <td className="p-3 text-right">{item.activeCount}</td>
                    <td className="p-3 text-right">{formatAmountSmart(item.grossPay)}</td>
                    <td className="p-3 text-right">{formatAmountSmart(item.netPay)}</td>
                    <td className="p-3 text-right">{formatAmountSmart(item.paid)}</td>
                    <td className={`p-3 text-right font-medium ${item.unpaid > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {formatAmountSmart(item.unpaid)}
                    </td>
                  </tr>
                ))}
                {projectSummaryData.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      暂无数据
                    </td>
                  </tr>
                )}
              </tbody>
              {projectSummaryData.length > 0 && (
                <tfoot>
                  <tr className="bg-muted/50 font-bold">
                    <td className="p-3">合计</td>
                    <td className="p-3 text-right">{projectSummaryData.reduce((s, d) => s + d.activeCount, 0)}</td>
                    <td className="p-3 text-right">{formatAmountSmart(projectSummaryData.reduce((s, d) => s + d.grossPay, 0))}</td>
                    <td className="p-3 text-right">{formatAmountSmart(projectSummaryData.reduce((s, d) => s + d.netPay, 0))}</td>
                    <td className="p-3 text-right">{formatAmountSmart(projectSummaryData.reduce((s, d) => s + d.paid, 0))}</td>
                    <td className="p-3 text-right text-red-600">
                      {formatAmountSmart(projectSummaryData.reduce((s, d) => s + d.unpaid, 0))}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <div className="space-y-3 md:hidden">
            {projectSummaryData.map((item, idx) => (
              <div key={`mobile-worker-cost-${idx}`} className="rounded-lg border bg-card p-3 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <LinkableCell href={`/projects/${item.id || ''}`}>{item.name}</LinkableCell>
                    <div className="mt-1 text-xs text-muted-foreground">在岗 {item.activeCount} 人</div>
                  </div>
                  <span className={`shrink-0 rounded px-2 py-0.5 text-xs ${item.unpaid > 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                    {item.unpaid > 0 ? '有未付' : '已结清'}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded bg-blue-50 p-2">
                    <div className="text-blue-600">应付金额</div>
                    <div className="mt-1 font-semibold text-blue-700">{formatAmountSmart(item.grossPay)}</div>
                  </div>
                  <div className="rounded bg-green-50 p-2">
                    <div className="text-green-600">实发金额</div>
                    <div className="mt-1 font-semibold text-green-700">{formatAmountSmart(item.netPay)}</div>
                  </div>
                  <div className="rounded bg-purple-50 p-2">
                    <div className="text-purple-600">已付金额</div>
                    <div className="mt-1 font-semibold text-purple-700">{formatAmountSmart(item.paid)}</div>
                  </div>
                  <div className="rounded bg-red-50 p-2">
                    <div className="text-red-600">未付金额</div>
                    <div className="mt-1 font-semibold text-red-700">{formatAmountSmart(item.unpaid)}</div>
                  </div>
                </div>
              </div>
            ))}
            {projectSummaryData.length === 0 && (
              <div className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
                暂无数据
              </div>
            )}
            {projectSummaryData.length > 0 && (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm font-medium">
                <div className="flex justify-between"><span>合计人数</span><span>{projectSummaryData.reduce((s, d) => s + d.activeCount, 0)} 人</span></div>
                <div className="mt-2 flex justify-between"><span>应付金额</span><span>{formatAmountSmart(projectSummaryData.reduce((s, d) => s + d.grossPay, 0))}</span></div>
                <div className="mt-2 flex justify-between text-purple-600"><span>已付金额</span><span>{formatAmountSmart(projectSummaryData.reduce((s, d) => s + d.paid, 0))}</span></div>
                <div className="mt-2 flex justify-between text-red-600"><span>未付金额</span><span>{formatAmountSmart(projectSummaryData.reduce((s, d) => s + d.unpaid, 0))}</span></div>
              </div>
            )}
          </div>
        </CollapsibleSection>
      }
    />
  );
}
