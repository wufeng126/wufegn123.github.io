'use client';
import { useToast } from '@/hooks/use-toast';

import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, Search, RefreshCw, Trash2, Download, Upload, Filter, X, DollarSign, CreditCard, FileText, CheckCircle, ChevronRight, ChevronDown, FolderOpen, Users, Pencil } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from '@/components/ui/table';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';

interface Worker {
  id: number;
  name: string;
  work_type?: string;
  project_id?: number;
  project_name?: string;
  person_id?: number | null;
  status?: string;
  person_project_ids?: number[] | null;
}

interface Project {
  id: number;
  name: string;
}

interface Payment {
  id: number;
  worker_id: number;
  worker_name: string;
  project_id?: number;
  project_name?: string;
  payment_date: string;
  payment_type: string;
  payer_type?: string;
  team_id?: number | null;
  team_name?: string | null;
  amount: string;
  payment_method: string;
  year_month?: string;
  remark?: string;
  created_at: string;
}

interface ProjectGroup {
  projectId: number | null;
  projectName: string;
  totalAmount: number;
  count: number;
  batches: BatchGroup[];
}

interface BatchGroup {
  yearMonth: string;
  label: string;
  totalAmount: number;
  count: number;
  payments: Payment[];
}

interface ImportIssue {
  row: number;
  type: 'blocked' | 'confirm' | 'warning';
  code: string;
  message: string;
}

interface ImportSummary {
  totalRows: number;
  importable: number;
  blocked: number;
  confirm: number;
  warning: number;
  missingRoster: number;
  missingSalary: number;
}

interface ImportResult {
  show: boolean;
  mode: 'idle' | 'preview' | 'done' | 'error';
  count: number;
  readyRows?: Record<string, unknown>[];
  issues?: ImportIssue[];
  summary?: ImportSummary;
  message?: string;
  confirming?: boolean;
  autoCreatedWorkers?: number;
  unmatchedSalary?: number;
  success?: boolean;
  warnings: string[];
  notInRoster: { row: number; name: string }[];
}

const emptyImportSummary: ImportSummary = {
  totalRows: 0,
  importable: 0,
  blocked: 0,
  confirm: 0,
  warning: 0,
  missingRoster: 0,
  missingSalary: 0,
};

const normalizeYearMonthParam = (value?: string | null) => {
  const match = /^(\d{4})-(\d{1,2})/.exec(value || '');
  if (!match) return '';
  return `${match[1]}-${match[2].padStart(2, '0')}`;
};

export default function WorkerPaymentsPage() {
  const searchParams = useSearchParams();
  const monthFromUrl = normalizeYearMonthParam(
    searchParams.get('month') || searchParams.get('year_month') || searchParams.get('yearMonth')
  );
  const projectFromUrl = searchParams.get('project_id') || searchParams.get('projectId') || 'all';
  const { toast } = useToast();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showContent, setShowContent] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [editPayment, setEditPayment] = useState<Payment | null>(null);
  const [editForm, setEditForm] = useState({ amount: '', payment_date: '', payment_type: '银行转账', payer_type: '公司支付', remark: '', year_month: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
  const [expandedBatches, setExpandedBatches] = useState<Set<string>>(new Set());

  const [formData, setFormData] = useState({
    worker_id: '',
    project_id: '',
    payment_date: new Date().toISOString().split('T')[0],
    amount: '',
    payment_type: '月度工资',
    payment_method: '银行转账',
    payer_type: '公司支付',
    year_month: '',
    remark: '',
  });

  const [filterProject, setFilterProject] = useState(projectFromUrl);
  const [filterYearMonth, setFilterYearMonth] = useState(monthFromUrl || 'all');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [workerSearchOpen, setWorkerSearchOpen] = useState(false);
  // 当前选中工人可发放工资的项目（含已退场任职，工资发放可能滞后于退场）
  const [workerProjectOptions, setWorkerProjectOptions] = useState<{ id: number; name: string; status?: string }[]>([]);
  const [workerProjectsLoading, setWorkerProjectsLoading] = useState(false);

  // 选择工人后，汇总其全部项目任职（当前项目 + 同一人其他项目任职 + 任职历史），
  // 已退场项目也保留可选（标注状态），解决"退场后补发工资无法匹配项目"的问题
  const loadWorkerProjectOptions = async (worker: Worker) => {
    const optionMap = new Map<number, { id: number; name: string; status?: string }>();
    const addOption = (id?: number | null, status?: string) => {
      if (!id || optionMap.has(id)) return;
      const proj = projects.find(p => p.id === id);
      const name = (proj?.name || worker.project_name || `项目${id}`).trim();
      // 同名的重复项目（历史遗留）只保留一个，且优先保留「在场」状态
      const sameName = Array.from(optionMap.values()).find(option => option.name.trim() === name);
      if (sameName) {
        if (sameName.status === 'left' && status !== 'left') sameName.status = status;
        return;
      }
      optionMap.set(id, { id, name, status });
    };

    // 1) 当前工人行所在项目
    addOption(worker.project_id, worker.status);
    // 2) 同一人（person）在其他项目的任职行
    if (worker.person_id) {
      workers.forEach(w => {
        if (w.person_id === worker.person_id) addOption(w.project_id, w.status);
      });
    }
    setWorkerProjectOptions(Array.from(optionMap.values()));

    // 3) 任职分配历史（worker_assignments，含已退场项目）
    try {
      setWorkerProjectsLoading(true);
      const res = await fetch(`/api/worker-assignments?worker_id=${worker.id}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        (data.assignments || []).forEach((a: { project_id?: number; status?: string }) => {
          addOption(a.project_id, a.status === 'left' ? 'left' : a.status);
        });
        setWorkerProjectOptions(Array.from(optionMap.values()));
      }
    } catch {
      // 任职历史加载失败不阻塞，保留已收集的项目选项
    } finally {
      setWorkerProjectsLoading(false);
    }
  };

  const handleSelectWorker = (worker: Worker) => {
    setFormData({
      ...formData,
      worker_id: worker.id.toString(),
      project_id: worker.project_id?.toString() || '',
    });
    setWorkerSearchOpen(false);
    void loadWorkerProjectOptions(worker);
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    setShowContent(true);
  }, []);

  useEffect(() => {
    const nextProject = searchParams.get('project_id') || searchParams.get('projectId') || 'all';
    const nextMonth = normalizeYearMonthParam(
      searchParams.get('month') || searchParams.get('year_month') || searchParams.get('yearMonth')
    );

    setFilterProject(prev => (prev === nextProject ? prev : nextProject));
    if (nextMonth) setFilterYearMonth(prev => (prev === nextMonth ? prev : nextMonth));
  }, [searchParams]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [paymentsRes, workersRes, projectsRes] = await Promise.all([
        fetch('/api/worker-payments', { credentials: 'include' }),
        fetch('/api/workers', { credentials: 'include' }),
        fetch('/api/projects', { credentials: 'include' }),
      ]);
      if (!paymentsRes.ok || !workersRes.ok || !projectsRes.ok) {
        throw new Error(`获取数据失败: ${paymentsRes.status}/${workersRes.status}/${projectsRes.status}`);
      }
      const [paymentsData, workersData, projectsData] = await Promise.all([
        paymentsRes.json(),
        workersRes.json(),
        projectsRes.json(),
      ]);
      setPayments(Array.isArray(paymentsData) ? paymentsData : (paymentsData.payments || []));
      setWorkers(Array.isArray(workersData) ? workersData : (workersData.workers || []));
      setProjects(Array.isArray(projectsData) ? projectsData : (projectsData.projects || []));
    } catch (error) {
      console.error('获取数据失败:', error);
      setPayments([]);
      setWorkers([]);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchPayments = () => fetchData();

  const resetForm = () => {
    setFormData({
      worker_id: '',
      project_id: '',
      payment_date: new Date().toISOString().split('T')[0],
      amount: '',
      payment_type: '月度工资',
      payment_method: '银行转账',
      payer_type: '公司支付',
      year_month: '',
      remark: '',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.worker_id || !formData.project_id || !formData.year_month || !formData.amount || !formData.payment_date) {
      toast({ title: '请填写工人、项目、工资所属月份、实发金额和发放日期', variant: 'error' });
      return;
    }

    try {
      const res = await fetch('/api/worker-payments', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worker_id: parseInt(formData.worker_id),
          project_id: formData.project_id ? parseInt(formData.project_id) : null,
          payment_date: formData.payment_date,
          amount: parseFloat(formData.amount),
          payment_type: formData.payment_type,
          payment_method: formData.payment_method,
          payer_type: formData.payer_type,
          year_month: formData.year_month || null,
          remark: formData.remark || null,
        }),
      });

      if (res.ok) {
        const result = await res.json();
        setAddDialogOpen(false);
        resetForm();
        fetchPayments();
        if (Array.isArray(result.warnings) && result.warnings.length > 0) {
          toast({ title: result.warnings.join('；'), variant: 'warning' });
        }
      } else {
        const data = await res.json();
        toast({ title: data.error || '保存失败', variant: 'error' });
      }
    } catch (error) {
      console.error('保存失败:', error);
      toast({ title: '保存失败', variant: 'error' });
    }
  };

  const handleSelectAll = (checked: boolean, paymentList?: Payment[]) => {
    const target = paymentList || filteredPayments;
    if (checked) {
      setSelectedIds(new Set(target.map(p => p.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectOne = (id: number, checked: boolean) => {
    const newSelected = new Set(selectedIds);
    if (checked) {
      newSelected.add(id);
    } else {
      newSelected.delete(id);
    }
    setSelectedIds(newSelected);
  };

  const handleBatchDelete = async () => {
    try {
      const res = await fetch('/api/worker-payments/batch', {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });

      if (res.ok) {
        setDeleteDialogOpen(false);
        setSelectedIds(new Set());
        fetchPayments();
      } else {
        toast({ title: '删除失败', variant: 'error' });
      }
    } catch (error) {
      console.error('删除失败:', error);
      toast({ title: '删除失败', variant: 'error' });
    }
  };

  const downloadTemplate = async () => {
    try {
      const response = await fetch('/api/worker-payments/batch', { credentials: 'include' });
      if (!response.ok) throw new Error('下载模板失败');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = '工资发放导入模板.xlsx';
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('下载模板失败:', error);
    }
  };

  const [importResult, setImportResult] = useState<ImportResult>({
    show: false,
    mode: 'idle',
    count: 0,
    readyRows: [],
    issues: [],
    summary: emptyImportSummary,
    confirming: false,
    warnings: [],
    notInRoster: [],
  });

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/worker-payments/batch', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      const result = await res.json();

      if (res.ok) {
        setImportResult({
          show: true,
          mode: 'preview',
          count: 0,
          readyRows: result.readyRows || [],
          issues: result.issues || [],
          summary: result.summary || emptyImportSummary,
          confirming: false,
          warnings: [],
          notInRoster: [],
        });
      } else {
        setImportResult({
          show: true,
          mode: 'error',
          count: 0,
          warnings: [result.error || '导入失败'],
          notInRoster: [],
        });
      }
    } catch (error) {
      console.error('导入失败:', error);
      setImportResult({
        show: true,
        mode: 'error',
        count: 0,
        warnings: ['导入失败，请检查文件格式'],
        notInRoster: [],
      });
    }

    e.target.value = '';
  };

  const handleConfirmImport = async () => {
    const rows = importResult.readyRows || [];
    if (rows.length === 0) return;

    setImportResult(prev => ({ ...prev, confirming: true }));
    try {
      const res = await fetch('/api/worker-payments/batch', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'confirm', rows }),
      });
      const rawText = await res.text();
      let result: { error?: string; count?: number; autoCreatedWorkers?: number; unmatchedSalary?: number } = {};
      try {
        result = rawText ? JSON.parse(rawText) : {};
      } catch {
        result = { error: rawText ? rawText.slice(0, 300) : '' };
      }

      if (!res.ok) {
        setImportResult(prev => ({
          ...prev,
          mode: 'error',
          // 直接展示服务端真实错误（含数据库约束/超时信息），便于定位
          message: result.error || `确认导入失败（HTTP ${res.status}）${rawText ? `：${rawText.slice(0, 200)}` : ''}`,
          confirming: false,
        }));
        return;
      }

      setImportResult(prev => ({
        ...prev,
        mode: 'done',
        count: result.count || 0,
        autoCreatedWorkers: result.autoCreatedWorkers || 0,
        unmatchedSalary: result.unmatchedSalary || 0,
        confirming: false,
      }));
      fetchPayments();
    } catch (error) {
      console.error('确认导入失败:', error);
      setImportResult(prev => ({
        ...prev,
        mode: 'error',
        message: '确认导入失败，请稍后重试',
        confirming: false,
      }));
    }
  };

  const openEditPayment = (payment: Payment) => {
    setEditPayment(payment);
    setEditForm({
      amount: String(payment.amount ?? ''),
      payment_date: String(payment.payment_date || '').slice(0, 10),
      payment_type: payment.payment_method || payment.payment_type || '银行转账',
      payer_type: payment.payer_type || '公司支付',
      remark: payment.remark || '',
      year_month: payment.year_month || '',
    });
  };

  const handleSaveEditPayment = async () => {
    if (!editPayment) return;
    const amount = Number(String(editForm.amount).replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({ title: '发放金额必须大于 0', variant: 'error' });
      return;
    }
    setEditSaving(true);
    try {
      const res = await fetch(`/api/worker-payments/${editPayment.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          payment_amount: amount,
          payment_date: editForm.payment_date,
          payment_type: editForm.payment_type,
          payer_type: editForm.payer_type,
          remark: editForm.remark,
          year_month: editForm.year_month,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.success === false) throw new Error(json.error || '保存失败');
      setEditPayment(null);
      toast({ title: '已保存修改' });
      await fetchPayments();
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : '保存失败', variant: 'error' });
    } finally {
      setEditSaving(false);
    }
  };

  const handleExport = () => {
    const headers = ['项目', '年月', '工人姓名', '付款日期', '付款类型', '付款主体', '金额', '付款方式', '班组', '备注'];
    // 有勾选时只导出勾选记录；未勾选才导出当前筛选结果
    const sourceRows = selectedIds.size > 0
      ? payments.filter(p => selectedIds.has(p.id))
      : filteredPayments;
    const rows = sourceRows.map(p => [p.project_name || '-', p.year_month || '-', p.worker_name, p.payment_date, p.payment_type || '月度工资', p.payer_type || '公司支付', p.amount, p.payment_method, p.team_name || '-', p.remark || '']);
    const escapeCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csvContent = [headers, ...rows].map(row => row.map(escapeCell).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `工资发放记录_${new Date().toISOString().split('T')[0]}${selectedIds.size > 0 ? `_已选${selectedIds.size}条` : ''}.csv`;
    link.click();
  };

  const filteredPayments = payments.filter(p => {
    if (filterProject !== 'all' && p.project_id?.toString() !== filterProject) return false;
    if (filterYearMonth !== 'all' && p.year_month !== filterYearMonth) return false;
    if (searchKeyword && !p.worker_name.toLowerCase().includes(searchKeyword.toLowerCase())) return false;
    return true;
  });

  // 按项目 → 年月(批次) 分组
  const projectGroups = useMemo(() => {
    const groupMap = new Map<string, ProjectGroup>();

    filteredPayments.forEach(p => {
      const projectKey = p.project_id?.toString() || '__none__';
      const yearMonth = p.year_month || p.payment_date?.substring(0, 7) || '未指定';

      if (!groupMap.has(projectKey)) {
        groupMap.set(projectKey, {
          projectId: p.project_id || null,
          projectName: p.project_name || '未分配项目',
          totalAmount: 0,
          count: 0,
          batches: [],
        });
      }

      const group = groupMap.get(projectKey)!;
      const amount = parseFloat(p.amount) || 0;
      group.totalAmount += amount;
      group.count += 1;

      let batch = group.batches.find(b => b.yearMonth === yearMonth);
      if (!batch) {
        batch = {
          yearMonth,
          label: formatYearMonth(yearMonth),
          totalAmount: 0,
          count: 0,
          payments: [],
        };
        group.batches.push(batch);
      }
      batch.totalAmount += amount;
      batch.count += 1;
      batch.payments.push(p);
    });

    // 排序：项目按名称，批次按年月倒序
    const groups = Array.from(groupMap.values());
    groups.sort((a, b) => a.projectName.localeCompare(b.projectName, 'zh'));
    groups.forEach(g => {
      g.batches.sort((a, b) => b.yearMonth.localeCompare(a.yearMonth));
    });

    return groups;
  }, [filteredPayments]);

  // 可选年月列表
  useEffect(() => {
    const nextProject = searchParams.get('project_id') || searchParams.get('projectId') || 'all';
    const nextMonth = normalizeYearMonthParam(
      searchParams.get('month') || searchParams.get('year_month') || searchParams.get('yearMonth')
    );
    if ((nextProject === 'all' && !nextMonth) || projectGroups.length === 0) return;

    setExpandedProjects(prev => {
      const next = new Set(prev);
      projectGroups.forEach(group => {
        const projectKey = group.projectId?.toString() || '__none__';
        if (nextProject === 'all' || projectKey === nextProject) next.add(projectKey);
      });
      return next.size === prev.size ? prev : next;
    });

    setExpandedBatches(prev => {
      const next = new Set(prev);
      projectGroups.forEach(group => {
        const projectKey = group.projectId?.toString() || '__none__';
        if (nextProject !== 'all' && projectKey !== nextProject) return;
        group.batches.forEach(batch => {
          if (!nextMonth || batch.yearMonth === nextMonth) next.add(`${projectKey}_${batch.yearMonth}`);
        });
      });
      return next.size === prev.size ? prev : next;
    });
  }, [projectGroups, searchParams]);

  const yearMonthOptions = useMemo(() => {
    const set = new Set<string>();
    payments.forEach(p => {
      const ym = p.year_month || p.payment_date?.substring(0, 7);
      if (ym) set.add(ym);
    });
    return Array.from(set).sort().reverse();
  }, [payments]);

  const stats = {
    totalAmount: filteredPayments.reduce((sum, p) => sum + parseFloat(p.amount), 0),
    recordCount: filteredPayments.length,
    projectCount: new Set(filteredPayments.map(p => p.project_id)).size,
    batchCount: new Set(filteredPayments.map(p => p.year_month || p.payment_date?.substring(0, 7))).size,
  };

  const formatCurrency = (amount: number) => {
    if (amount >= 10000) {
      return `¥${(amount / 10000).toFixed(amount % 10000 === 0 ? 0 : 2)}万`;
    }
    return `¥${amount.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
  };

  const formatCurrencyFull = (amount: number) => `¥${amount.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;

  const toggleProject = (projectKey: string) => {
    const next = new Set(expandedProjects);
    if (next.has(projectKey)) {
      next.delete(projectKey);
    } else {
      next.add(projectKey);
    }
    setExpandedProjects(next);
  };

  const toggleBatch = (batchKey: string) => {
    const next = new Set(expandedBatches);
    if (next.has(batchKey)) {
      next.delete(batchKey);
    } else {
      next.add(batchKey);
    }
    setExpandedBatches(next);
  };

  const isProjectExpanded = (projectKey: string) => expandedProjects.has(projectKey);
  const isBatchExpanded = (batchKey: string) => expandedBatches.has(batchKey);
  const importSummary = importResult.summary || emptyImportSummary;
  const importIssues = importResult.issues || [];
  const blockedIssues = importIssues.filter(issue => issue.type === 'blocked');
  const confirmIssues = importIssues.filter(issue => issue.type === 'confirm');
  const warningIssues = importIssues.filter(issue => issue.type === 'warning');

  return (
    <div className="space-y-5">
      {/* 页面标题 */}
      <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-all duration-500 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        <div>
          <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--foreground)' }}>工资发放</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>按项目、批次管理工人工资发放记录</p>
        </div>
        <div className="mobile-action-grid sm:flex sm:w-auto sm:flex-wrap sm:justify-end sm:gap-2">
          <Button variant="outline" onClick={fetchPayments} className="btn-secondary h-9">
            <RefreshCw className="w-4 h-4 mr-1.5" />刷新
          </Button>
          <Button variant="outline" onClick={downloadTemplate} className="btn-secondary h-9">
            <Download className="w-4 h-4 mr-1.5" />下载模板
          </Button>
          <Button variant="outline" asChild className="btn-secondary h-9 cursor-pointer">
            <label>
              <Upload className="w-4 h-4 mr-1.5" />批量导入
              <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleImport} />
            </label>
          </Button>
          <Button variant="outline" onClick={handleExport} className="btn-secondary h-9">
            <Download className="w-4 h-4 mr-1.5" />导出
          </Button>
          <Button variant="destructive" onClick={() => setDeleteDialogOpen(true)} disabled={selectedIds.size === 0} className="h-9">
            <Trash2 className="w-4 h-4 mr-1.5" />删除 {selectedIds.size > 0 && `(${selectedIds.size})`}
          </Button>
          <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm} className="btn-primary h-9">
                <Plus className="w-4 h-4 mr-1.5" />新增发放记录
              </Button>
            </DialogTrigger>
            <DialogContent className="z-50 max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto">
              <DialogHeader><DialogTitle className="dialog-header">新增发放记录</DialogTitle></DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-sm" style={{ color: 'var(--foreground)' }}>工人 *</Label>
                    <Popover open={workerSearchOpen} onOpenChange={setWorkerSearchOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={workerSearchOpen}
                          className="mt-1.5 flex h-10 w-full items-center justify-between rounded-md border border-input bg-white px-3 py-2 text-sm"
                        >
                          {formData.worker_id
                            ? workers.find(w => w.id.toString() === formData.worker_id)?.name
                            : "选择工人"}
                          <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                        <Command>
                          <CommandInput placeholder="搜索工人..." className="h-9" />
                          <CommandList>
                            <CommandEmpty>未找到工人</CommandEmpty>
                            <CommandGroup>
                              {workers.map(w => (
                                <CommandItem
                                  key={w.id}
                                  value={`${w.name} ${w.id}`}
                                  onSelect={() => handleSelectWorker(w)}
                                >
                                  <CheckCircle
                                    className={`mr-2 h-4 w-4 ${formData.worker_id === w.id.toString() ? "opacity-100" : "opacity-0"}`}
                                  />
                                  <div className="flex flex-col">
                                    <span>{w.name}</span>
                                    <span className="text-xs text-[var(--color-text-3)]">工种: {w.work_type || '未设置'} | 项目: {w.project_name || '未分配'}</span>
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div>
                    <Label className="text-sm" style={{ color: 'var(--foreground)' }}>项目 *</Label>
                    <Select
                      value={formData.project_id}
                      onValueChange={v => setFormData({ ...formData, project_id: v })}
                      disabled={!formData.worker_id || workerProjectsLoading}
                    >
                      <SelectTrigger className="mt-1.5 h-10 bg-white">
                        <SelectValue placeholder={workerProjectsLoading ? '加载项目任职...' : (formData.worker_id ? '选择项目' : '请先选择工人')} />
                      </SelectTrigger>
                      <SelectContent>
                        {workerProjectOptions.map(p => (
                          <SelectItem key={p.id} value={p.id.toString()}>
                            {p.name}{p.status === 'left' ? '（已退场）' : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>可选该工人任职过的全部项目，已退场项目也可补发工资</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>付款日期 *</Label><Input type="date" value={formData.payment_date} onChange={(e) => setFormData({ ...formData, payment_date: e.target.value })} className="mt-1.5" required /></div>
                  <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>金额 *</Label><Input type="number" step="0.01" value={formData.amount} onChange={(e) => setFormData({ ...formData, amount: e.target.value })} className="mt-1.5" required /></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>付款类型</Label>
                    <Select value={formData.payment_type} onValueChange={(v) => setFormData({ ...formData, payment_type: v })}>
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="月度工资">月度工资</SelectItem>
                        <SelectItem value="预支款">预支款</SelectItem>
                        <SelectItem value="加班费">加班费</SelectItem>
                        <SelectItem value="其他">其他</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>付款主体 *</Label>
                    <Select value={formData.payer_type} onValueChange={(v) => setFormData({ ...formData, payer_type: v })}>
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="公司支付">公司支付</SelectItem>
                        <SelectItem value="甲方代付">甲方代付</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>付款方式</Label>
                    <Select value={formData.payment_method} onValueChange={(v) => setFormData({ ...formData, payment_method: v })}>
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="银行转账">银行转账</SelectItem>
                        <SelectItem value="现金">现金</SelectItem>
                        <SelectItem value="微信">微信</SelectItem>
                        <SelectItem value="支付宝">支付宝</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>年月</Label><Input value={formData.year_month} onChange={(e) => setFormData({ ...formData, year_month: e.target.value })} className="mt-1.5" placeholder="2025-01" /></div>
                <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>备注</Label><Input value={formData.remark} onChange={(e) => setFormData({ ...formData, remark: e.target.value })} className="mt-1.5" /></div>
                <div className="grid grid-cols-2 gap-3 pt-3 border-t sm:flex sm:justify-end" style={{ borderColor: 'var(--border)' }}>
                  <Button type="button" variant="outline" onClick={() => setAddDialogOpen(false)} className="border-[var(--border)]">取消</Button>
                  <Button type="submit" className="btn-primary">保存</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 统计卡片 */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 transition-all duration-500 delay-100 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        <Card className="stat-card stat-card-blue">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>发放总额</p>
                <p className="text-xl font-bold mt-2 stat-number-blue">{formatCurrency(stats.totalAmount)}</p>
              </div>
              <div className="stat-icon-container stat-icon-blue">
                <DollarSign className="w-5 h-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="stat-card stat-card-green">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>发放笔数</p>
                <p className="text-xl font-bold mt-2 stat-number-green">{stats.recordCount}<span className="text-sm font-normal ml-1" style={{ color: 'var(--color-text-3)' }}>笔</span></p>
              </div>
              <div className="stat-icon-container stat-icon-green">
                <CreditCard className="w-5 h-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="stat-card stat-card-orange">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>涉及项目</p>
                <p className="text-xl font-bold mt-2 stat-number-orange">{stats.projectCount}<span className="text-sm font-normal ml-1" style={{ color: 'var(--color-text-3)' }}>个</span></p>
              </div>
              <div className="stat-icon-container stat-icon-orange">
                <FolderOpen className="w-5 h-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="stat-card stat-card-purple">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>发放批次</p>
                <p className="text-xl font-bold mt-2 stat-number-purple">{stats.batchCount}<span className="text-sm font-normal ml-1" style={{ color: 'var(--color-text-3)' }}>批</span></p>
              </div>
              <div className="stat-icon-container stat-icon-purple">
                <Users className="w-5 h-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 筛选栏 */}
      <div className={`transition-all duration-500 delay-150 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        <div className="filter-bar mobile-filter-grid sm:flex sm:flex-wrap sm:items-center sm:gap-3">
          <Filter className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />
          <Select value={filterProject} onValueChange={setFilterProject}>
            <SelectTrigger className="w-full sm:w-36 h-9 sm:h-8"><SelectValue placeholder="全部项目" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部项目</SelectItem>
              {projects.map(p => (<SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>))}
            </SelectContent>
          </Select>
          <Select value={filterYearMonth} onValueChange={setFilterYearMonth}>
            <SelectTrigger className="w-full sm:w-32 h-9 sm:h-8"><SelectValue placeholder="全部年月" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部年月</SelectItem>
              {yearMonthOptions.map(ym => (<SelectItem key={ym} value={ym}>{ym}</SelectItem>))}
            </SelectContent>
          </Select>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--color-text-3)' }} />
            <Input placeholder="搜索工人" value={searchKeyword} onChange={(e) => setSearchKeyword(e.target.value)} className="w-full sm:w-36 pl-9 h-9 sm:h-8" />
          </div>
          {(filterProject !== 'all' || filterYearMonth !== 'all' || searchKeyword) && (
            <Button variant="ghost" size="sm" onClick={() => { setFilterProject('all'); setFilterYearMonth('all'); setSearchKeyword(''); }} className="h-8" style={{ color: 'var(--color-text-3)' }}>
              <X className="w-4 h-4 mr-1" />清除筛选
            </Button>
          )}
          <p className="text-sm sm:ml-auto" style={{ color: 'var(--color-text-3)' }}>共 {filteredPayments.length} 条记录</p>
        </div>
      </div>

      {/* 按项目 → 批次分组展示 */}
      <div className={`transition-all duration-500 delay-200 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
        {loading ? (
          <Card className="overflow-hidden border" style={{ borderColor: 'var(--border)' }}>
            <CardContent className="p-0">
              <div className="flex items-center justify-center py-16">
                <div className="loading-spinner" />
              </div>
            </CardContent>
          </Card>
        ) : projectGroups.length > 0 ? (
          <div className="space-y-3">
            {projectGroups.map(group => {
              const projectKey = group.projectId?.toString() || '__none__';
              const projectExpanded = isProjectExpanded(projectKey);
              const projectSelectedCount = group.batches.flatMap(b => b.payments).filter(p => selectedIds.has(p.id)).length;

              return (
                <Card key={projectKey} className="overflow-hidden border" style={{ borderColor: 'var(--border)' }}>
                  <CardContent className="p-0">
                    {/* 项目汇总行 */}
                    <div
                      className="flex flex-wrap items-center gap-3 px-4 py-3.5 cursor-pointer hover:bg-blue-50/50 transition-colors"
                      onClick={() => toggleProject(projectKey)}
                      style={{ background: projectExpanded ? '#F0F5FF' : 'transparent', borderBottom: projectExpanded ? '1px solid #E5E6EB' : 'none' }}
                    >
                      {projectExpanded
                        ? <ChevronDown className="w-5 h-5 shrink-0" style={{ color: 'var(--color-primary)' }} />
                        : <ChevronRight className="w-5 h-5 shrink-0" style={{ color: 'var(--color-text-3)' }} />
                      }
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <FolderOpen className="w-5 h-5 shrink-0" style={{ color: 'var(--color-primary)' }} />
                        <span className="truncate font-semibold text-base" style={{ color: 'var(--foreground)' }}>{group.projectName}</span>
                      </div>
                      <div className="ml-8 grid w-full grid-cols-3 gap-2 sm:ml-auto sm:w-auto sm:flex sm:items-center sm:gap-4">
                        <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>{group.batches.length} 个批次</span>
                        <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>{group.count} 笔</span>
                        <span className="font-bold text-base sm:text-right" style={{ color: 'var(--color-primary)' }}>{formatCurrencyFull(group.totalAmount)}</span>
                      </div>
                    </div>

                    {/* 展开的批次列表 */}
                    {projectExpanded && (
                      <div>
                        {group.batches.map(batch => {
                          const batchKey = `${projectKey}_${batch.yearMonth}`;
                          const batchExpanded = isBatchExpanded(batchKey);
                          const batchSelectedCount = batch.payments.filter(p => selectedIds.has(p.id)).length;

                          return (
                            <div key={batchKey}>
                              {/* 批次汇总行 */}
                              <div
                                className="flex flex-wrap items-center gap-2 px-4 py-3 cursor-pointer transition-colors sm:gap-3"
                                onClick={() => toggleBatch(batchKey)}
                                style={{ background: batchExpanded ? 'var(--color-muted)' : 'transparent', borderBottom: batchExpanded ? '1px solid #E5E6EB' : '1px solid #F2F3F5' }}
                              >
                                {batchExpanded
                                  ? <ChevronDown className="w-4 h-4 shrink-0 ml-4" style={{ color: 'var(--color-text-2)' }} />
                                  : <ChevronRight className="w-4 h-4 shrink-0 ml-4" style={{ color: 'var(--color-text-3)' }} />
                                }
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                  <span className="font-medium text-sm" style={{ color: 'var(--color-text-2)' }}>{batch.label}</span>
                                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--color-muted)', color: 'var(--color-text-3)' }}>{batch.count} 笔</span>
                                  {batchSelectedCount > 0 && (
                                    <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#E8F3FF', color: 'var(--color-primary)' }}>已选 {batchSelectedCount}</span>
                                  )}
                                </div>
                                <span className="ml-8 w-full font-semibold text-sm sm:ml-auto sm:w-auto" style={{ color: 'var(--color-primary)' }}>{formatCurrencyFull(batch.totalAmount)}</span>
                              </div>

                              {/* 展开的明细表格 */}
                              {batchExpanded && (
                                <div style={{ background: 'var(--color-muted)' }}>
                                  <div className="hidden table-sticky max-h-[68vh] overflow-auto md:block">
                                  <Table>
                                    <TableHeader>
                                      <TableRow style={{ background: 'var(--color-muted)', borderBottom: '1px solid #E5E6EB' }}>
                                        <TableHead className="w-12">
                                          <Checkbox
                                            checked={batch.payments.length > 0 && batch.payments.every(p => selectedIds.has(p.id))}
                                            onCheckedChange={(checked) => handleSelectAll(checked as boolean, batch.payments)}
                                          />
                                        </TableHead>
                                        <TableHead className="text-xs" style={{ color: 'var(--color-text-3)' }}>工人</TableHead>
                                        <TableHead className="text-xs" style={{ color: 'var(--color-text-3)' }}>付款日期</TableHead>
                                        <TableHead className="text-xs" style={{ color: 'var(--color-text-3)' }}>付款类型</TableHead>
                                        <TableHead className="text-xs" style={{ color: 'var(--color-text-3)' }}>付款主体</TableHead>
                                        <TableHead className="text-xs text-right" style={{ color: 'var(--color-text-3)' }}>金额</TableHead>
                                        <TableHead className="text-xs" style={{ color: 'var(--color-text-3)' }}>付款方式</TableHead>
                                        <TableHead className="text-xs" style={{ color: 'var(--color-text-3)' }}>班组</TableHead>
                                        <TableHead className="text-xs" style={{ color: 'var(--color-text-3)' }}>备注</TableHead>
                                        <TableHead className="text-xs text-center" style={{ color: 'var(--color-text-3)' }}>操作</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {batch.payments.map((payment, index) => {
                                        const isSelected = selectedIds.has(payment.id);
                                        return (
                                          <TableRow key={payment.id} style={{ background: isSelected ? '#E8F3FF' : index % 2 === 1 ? 'var(--color-muted)' : 'transparent', borderBottom: '1px solid #F2F3F5' }}>
                                            <TableCell><Checkbox checked={isSelected} onCheckedChange={(checked) => handleSelectOne(payment.id, checked as boolean)} /></TableCell>
                                            <TableCell className="font-medium text-sm" style={{ color: 'var(--foreground)' }}>{payment.worker_name}</TableCell>
                                            <TableCell className="text-sm" style={{ color: 'var(--color-text-2)' }}>{payment.payment_date}</TableCell>
                                            <TableCell className="text-sm" style={{ color: 'var(--color-text-2)' }}>{payment.payment_type}</TableCell>
                                            <TableCell className="text-sm" style={{ color: 'var(--color-text-2)' }}>
                                              {payment.payer_type === '甲方代付'
                                                ? <span className="px-1.5 py-0.5 rounded text-xs" style={{ background: '#E8F3FF', color: 'var(--color-primary)' }}>甲方代付</span>
                                                : <span className="px-1.5 py-0.5 rounded text-xs" style={{ background: 'var(--color-muted)', color: 'var(--color-text-2)' }}>公司支付</span>}
                                            </TableCell>
                                            <TableCell className="text-sm text-right font-medium" style={{ color: 'var(--color-primary)' }}>{formatCurrencyFull(parseFloat(payment.amount))}</TableCell>
                                            <TableCell className="text-sm" style={{ color: 'var(--color-text-2)' }}>{payment.payment_method}</TableCell>
                                            <TableCell className="text-sm" style={{ color: 'var(--color-text-2)' }}>{payment.team_name || '-'}</TableCell>
                                            <TableCell className="text-sm" style={{ color: 'var(--color-text-2)' }}>{payment.remark || '-'}</TableCell>
                                            <TableCell className="text-center">
                                              <button type="button" onClick={() => openEditPayment(payment)} className="inline-flex items-center gap-1 text-xs text-[var(--color-primary)] hover:underline">
                                                <Pencil className="h-3.5 w-3.5" /> 编辑
                                              </button>
                                            </TableCell>
                                          </TableRow>
                                        );
                                      })}
                                      {/* 批次合计行 */}
                                      <TableRow style={{ background: 'var(--color-muted)', borderBottom: '1px solid #E5E6EB' }}>
                                        <TableCell colSpan={5} className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>本批次合计</TableCell>
                                        <TableCell className="text-sm text-right font-bold" style={{ color: 'var(--color-primary)' }}>{formatCurrencyFull(batch.totalAmount)}</TableCell>
                                        <TableCell colSpan={3} />
                                      </TableRow>
                                    </TableBody>
                                  </Table>
                                  </div>
                                  <div className="space-y-2 p-3 md:hidden">
                                    <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-white px-3 py-2">
                                      <span className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>本批次</span>
                                      <div className="flex items-center gap-2">
                                        <Checkbox
                                          checked={batch.payments.length > 0 && batch.payments.every(p => selectedIds.has(p.id))}
                                          onCheckedChange={(checked) => handleSelectAll(checked as boolean, batch.payments)}
                                        />
                                        <span className="text-sm font-bold" style={{ color: 'var(--color-primary)' }}>{formatCurrencyFull(batch.totalAmount)}</span>
                                      </div>
                                    </div>
                                    {batch.payments.map((payment) => {
                                      const isSelected = selectedIds.has(payment.id);
                                      return (
                                        <div key={payment.id} className="rounded-lg border border-[var(--border)] bg-white p-3" style={{ background: isSelected ? '#E8F3FF' : '#FFFFFF' }}>
                                          <div className="flex items-start gap-3">
                                            <Checkbox checked={isSelected} onCheckedChange={(checked) => handleSelectOne(payment.id, checked as boolean)} className="mt-1" />
                                            <div className="min-w-0 flex-1">
                                              <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                  <p className="truncate text-sm font-semibold" style={{ color: 'var(--foreground)' }}>{payment.worker_name}</p>
                                                  <p className="mt-0.5 text-xs" style={{ color: 'var(--color-text-3)' }}>{payment.payment_date} · {payment.payment_type} · {payment.payer_type || '公司支付'}</p>
                                                </div>
                                                <p className="shrink-0 text-base font-bold" style={{ color: 'var(--color-primary)' }}>{formatCurrencyFull(parseFloat(payment.amount))}</p>
                                              </div>
                                              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                                                <div>
                                                  <p style={{ color: 'var(--color-text-3)' }}>班组</p>
                                                  <p style={{ color: 'var(--color-text-2)' }}>{payment.team_name || '-'}</p>
                                                </div>
                                                <div>
                                                  <p style={{ color: 'var(--color-text-3)' }}>付款方式</p>
                                                  <p style={{ color: 'var(--color-text-2)' }}>{payment.payment_method}</p>
                                                </div>
                                                <div>
                                                  <p style={{ color: 'var(--color-text-3)' }}>所属月份</p>
                                                  <p style={{ color: 'var(--color-text-2)' }}>{payment.year_month || '-'}</p>
                                                </div>
                                              </div>
                                              {payment.remark && (
                                                <p className="mt-2 rounded bg-[var(--color-muted)] px-2 py-1 text-xs" style={{ color: 'var(--color-text-2)' }}>{payment.remark}</p>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* 项目合计行 */}
                        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center" style={{ background: '#F0F5FF', borderTop: '1px solid #E5E6EB' }}>
                          <span className="text-sm font-semibold sm:ml-9" style={{ color: 'var(--foreground)' }}>{group.projectName} 合计</span>
                          <div className="flex items-center gap-4 sm:ml-auto">
                            <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>{group.count} 笔</span>
                            {projectSelectedCount > 0 && (
                              <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: '#E8F3FF', color: 'var(--color-primary)' }}>已选 {projectSelectedCount}</span>
                            )}
                            <span className="font-bold text-base" style={{ color: 'var(--color-primary)' }}>{formatCurrencyFull(group.totalAmount)}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}

            {/* 全局合计 */}
            <Card className="overflow-hidden border" style={{ borderColor: 'var(--color-primary)', background: 'linear-gradient(135deg, #F0F5FF 0%, #E8F3FF 100%)' }}>
              <CardContent className="py-4 px-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-bold" style={{ color: 'var(--foreground)' }}>全部项目合计</span>
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-6">
                    <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>{projectGroups.length} 个项目 · {filteredPayments.length} 笔</span>
                    <span className="text-xl font-bold" style={{ color: 'var(--color-primary)' }}>{formatCurrencyFull(stats.totalAmount)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card className="overflow-hidden border" style={{ borderColor: 'var(--border)' }}>
            <CardContent className="p-0">
              <div className="empty-state">
                <div className="empty-state-icon">
                  <FileText className="w-8 h-8" style={{ color: 'var(--color-text-3)' }} />
                </div>
                <p className="empty-state-title">暂无付款记录</p>
                <p className="empty-state-description">点击“新增发放记录”添加</p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* 删除确认对话框 */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="w-[calc(100vw-1.5rem)] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle style={{ color: 'var(--foreground)' }}>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确定要删除选中的 {selectedIds.size} 条付款记录吗？此操作不可恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="bg-red-600 hover:bg-red-700">删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 导入结果对话框 */}
      {/* 工资发放导入预检与确认 */}
      <Dialog open={importResult.show} onOpenChange={(open) => { if (!open) setImportResult(prev => ({ ...prev, show: false })); }}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {importResult.mode === 'done' ? (
                <CheckCircle className="h-5 w-5 text-green-500" />
              ) : importResult.mode === 'error' ? (
                <X className="h-5 w-5 text-red-500" />
              ) : (
                <FileText className="h-5 w-5 text-blue-500" />
              )}
              {importResult.mode === 'preview' && '工资发放导入预检'}
              {importResult.mode === 'done' && '工资发放导入完成'}
              {importResult.mode === 'error' && '工资发放导入失败'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {importResult.mode === 'preview' && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--color-muted)] p-3">
                    <p className="text-xs text-[var(--color-text-3)]">总行数</p>
                    <p className="mt-1 text-xl font-semibold text-[var(--foreground)]">{importSummary.totalRows}</p>
                  </div>
                  <div className="rounded-lg border border-green-200 bg-green-50 p-3">
                    <p className="text-xs text-green-700">可导入</p>
                    <p className="mt-1 text-xl font-semibold text-green-700">{importSummary.importable}</p>
                  </div>
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                    <p className="text-xs text-red-700">已拦截</p>
                    <p className="mt-1 text-xl font-semibold text-red-700">{importSummary.blocked}</p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs text-amber-700">需确认</p>
                    <p className="mt-1 text-xl font-semibold text-amber-700">{importSummary.confirm}</p>
                  </div>
                </div>

                {blockedIssues.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                    <p className="mb-2 text-sm font-medium text-red-800">以下记录不会导入</p>
                    <div className="max-h-40 space-y-1 overflow-y-auto">
                      {blockedIssues.slice(0, 30).map((issue, idx) => (
                        <p key={`${issue.row}-${issue.code}-${idx}`} className="text-xs text-red-700">
                          第{issue.row}行：{issue.message}
                        </p>
                      ))}
                      {blockedIssues.length > 30 && <p className="text-xs text-red-500">还有 {blockedIssues.length - 30} 条未展示</p>}
                    </div>
                  </div>
                )}

                {confirmIssues.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                    <div className="mb-2 flex items-center gap-2">
                      <Users className="h-4 w-4 text-amber-600" />
                      <p className="text-sm font-medium text-amber-800">以下记录需要你确认后导入</p>
                    </div>
                    <div className="max-h-40 space-y-1 overflow-y-auto">
                      {confirmIssues.slice(0, 30).map((issue, idx) => (
                        <p key={`${issue.row}-${issue.code}-${idx}`} className="text-xs text-amber-700">
                          第{issue.row}行：{issue.message}
                        </p>
                      ))}
                      {confirmIssues.length > 30 && <p className="text-xs text-amber-600">还有 {confirmIssues.length - 30} 条未展示</p>}
                    </div>
                  </div>
                )}

                {warningIssues.length > 0 && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                    <p className="mb-2 text-sm font-medium text-blue-800">导入提醒</p>
                    <div className="max-h-32 space-y-1 overflow-y-auto">
                      {warningIssues.slice(0, 20).map((issue, idx) => (
                        <p key={`${issue.row}-${issue.code}-${idx}`} className="text-xs text-blue-700">
                          第{issue.row}行：{issue.message}
                        </p>
                      ))}
                      {warningIssues.length > 20 && <p className="text-xs text-blue-600">还有 {warningIssues.length - 20} 条未展示</p>}
                    </div>
                  </div>
                )}

                {importSummary.importable === 0 && (
                  <p className="rounded-lg border border-[var(--border)] bg-[var(--color-muted)] p-4 text-sm text-[var(--color-text-2)]">
                    本次没有可导入记录，请根据上方拦截原因调整表格后重新上传。
                  </p>
                )}
              </>
            )}

            {importResult.mode === 'done' && (
              <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                <p className="text-sm font-medium text-green-800">
                  成功导入 <span className="text-lg font-bold">{importResult.count}</span> 条工资发放记录。
                </p>
                <p className="mt-2 text-xs text-green-700">
                  自动新增工人档案 {importResult.autoCreatedWorkers || 0} 人；未匹配工资核算记录 {importResult.unmatchedSalary || 0} 条。
                </p>
              </div>
            )}

            {importResult.mode === 'error' && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                <p className="text-sm text-red-700">{importResult.message || importResult.warnings[0] || '导入失败'}</p>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setImportResult(prev => ({ ...prev, show: false }))}>
              关闭
            </Button>
            {importResult.mode === 'preview' && (importResult.readyRows || []).length > 0 && (
              <Button onClick={handleConfirmImport} disabled={importResult.confirming} className="bg-blue-600 hover:bg-blue-700">
                {importResult.confirming ? '正在导入...' : `确认导入 ${importSummary.importable} 条`}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={false} onOpenChange={(open) => { if (!open) setImportResult(prev => ({ ...prev, show: false })); }}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {importResult.success ? (
                <CheckCircle className="h-5 w-5 text-green-500" />
              ) : (
                <X className="h-5 w-5 text-red-500" />
              )}
              {importResult.success ? '导入完成' : '导入失败'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-[60vh] overflow-y-auto">
            {/* 成功统计 */}
            {importResult.success && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <p className="text-green-800 font-medium text-sm">
                  成功导入 <span className="text-lg font-bold">{importResult.count}</span> 条工资发放记录
                </p>
              </div>
            )}

            {/* 不在花名册中的人员 */}
            {importResult.notInRoster.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Users className="h-4 w-4 text-amber-600" />
                  <p className="text-amber-800 font-medium text-sm">
                    以下 <span className="font-bold">{importResult.notInRoster.length}</span> 人不在花名册中，已跳过：
                  </p>
                </div>
                <div className="mt-2 space-y-1">
                  {importResult.notInRoster.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-sm bg-white rounded px-3 py-1.5 border border-amber-100">
                      <span className="text-amber-900 font-medium">{item.name}</span>
                      <span className="text-amber-500 text-xs">第{item.row}行</span>
                    </div>
                  ))}
                </div>
                <p className="text-amber-600 text-xs mt-2">
                  请先将以上人员添加到花名册中，再重新导入。
                </p>
              </div>
            )}

            {/* 其他警告信息 */}
            {importResult.warnings.filter(w => !w.includes('不在花名册中')).length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-red-800 font-medium text-sm mb-2">其他警告：</p>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {importResult.warnings.filter(w => !w.includes('不在花名册中')).slice(0, 20).map((w, idx) => (
                    <p key={idx} className="text-red-700 text-xs">{w}</p>
                  ))}
                  {importResult.warnings.filter(w => !w.includes('不在花名册中')).length > 20 && (
                    <p className="text-red-500 text-xs">...共{importResult.warnings.filter(w => !w.includes('不在花名册中')).length}条警告</p>
                  )}
                </div>
              </div>
            )}

            {/* 无警告时显示 */}
            {importResult.success && importResult.notInRoster.length === 0 && importResult.warnings.length === 0 && (
              <p className="text-[var(--color-text-3)] text-sm">所有记录均已成功导入，无异常。</p>
            )}
          </div>
          <div className="flex justify-end mt-4">
            <Button onClick={() => setImportResult(prev => ({ ...prev, show: false }))} className="bg-blue-600 hover:bg-blue-700">
              确定
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editPayment)} onOpenChange={(open) => { if (!open) setEditPayment(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>编辑发放记录</DialogTitle>
            <DialogDescription>{editPayment?.worker_name} · {editPayment?.project_name || ''}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div><Label className="text-sm">金额 *</Label><Input value={editForm.amount} onChange={(e) => setEditForm({ ...editForm, amount: e.target.value })} className="mt-1.5" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-sm">付款日期</Label><Input type="date" value={editForm.payment_date} onChange={(e) => setEditForm({ ...editForm, payment_date: e.target.value })} className="mt-1.5" /></div>
              <div><Label className="text-sm">工资所属月份</Label><Input value={editForm.year_month} onChange={(e) => setEditForm({ ...editForm, year_month: e.target.value })} placeholder="2026-04" className="mt-1.5" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-sm">付款方式</Label><Input value={editForm.payment_type} onChange={(e) => setEditForm({ ...editForm, payment_type: e.target.value })} className="mt-1.5" /></div>
              <div>
                <Label className="text-sm">付款主体</Label>
                <Select value={editForm.payer_type} onValueChange={(v) => setEditForm({ ...editForm, payer_type: v })}>
                  <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="公司支付">公司支付</SelectItem>
                    <SelectItem value="甲方代付">甲方代付</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div><Label className="text-sm">备注</Label><Input value={editForm.remark} onChange={(e) => setEditForm({ ...editForm, remark: e.target.value })} className="mt-1.5" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditPayment(null)}>取消</Button>
            <Button onClick={() => void handleSaveEditPayment()} disabled={editSaving}>{editSaving ? '保存中…' : '保存'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function formatYearMonth(ym: string): string {
  if (!ym || ym === '未指定') return '未指定批次';
  // Handle "2025-01" format
  const match = ym.match(/^(\d{4})-(\d{1,2})$/);
  if (match) {
    return `${match[1]}年${parseInt(match[2])}月`;
  }
  // Handle "2025" format
  if (/^\d{4}$/.test(ym)) {
    return `${ym}年`;
  }
  return ym;
}
