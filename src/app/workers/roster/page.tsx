'use client';
import { useToast } from '@/hooks/use-toast';

import { useState, useEffect, useMemo } from 'react';
import { useAutoRefresh } from '@/hooks/use-auto-refresh';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LabelList } from 'recharts';
import { Plus, Pencil, Trash2, Search, Upload, Download, Users, UserCheck, Filter, HardHat, X, LogOut, UserPlus, Building2, ChevronDown, ChevronUp, History, Database, ArrowRightLeft, RefreshCw, AlertTriangle } from 'lucide-react';
import { LinkableCell } from '@/components/linkable-cell';
import WorkerImportDialog from '@/components/worker-import-dialog';
import { WorkerDataManageDialog } from '@/components/worker-data-manage-dialog';
import Link from 'next/link';
import { useConfirm } from '@/hooks/use-confirm';
import { StatusBadge } from '@/components/ui/design-system';

interface Worker {
  id: number;
  name: string;
  work_type: string | null;
  id_card: string | null;
  phone: string | null;
  bank_card: string | null;
  project_id: number | null;
  project_name?: string;
  person_id?: number | null;
  person_project_ids?: number[] | null;
  person_projects?: Array<{ id: number; name: string | null; status: string | null }> | null;
  status: string;
  left_at: string | null;
  created_at: string;
  // 新增字段
  entry_date?: string | null; // 入职日期
  leave_date?: string | null; // 退场日期
  team_name?: string | null; // 所属班组
  is_blacklist?: boolean; // 黑名单标记
  remark?: string | null; // 备注记录
}

interface Project {
  id: number;
  name: string;
}

function formatWpsSyncSummary(summary: Record<string, unknown>, bindingResults?: unknown[]) {
  const numberOf = (key: string) => Number(summary?.[key] || 0);
  const readRows = numberOf('readRows');
  const total = numberOf('total');
  const created = numberOf('created');
  const updated = numberOf('updated');
  const transferred = numberOf('transferred');
  const skipped = numberOf('skipped');
  const failed = numberOf('failed');
  const changed = numberOf('changed') || created + updated + transferred;
  const autoFilledFields = numberOf('autoFilledFields');
  const conflictFields = numberOf('conflictFields');
  const duplicateSkipped = numberOf('duplicateSkipped');
  const bindingCount = numberOf('bindings') || bindingResults?.length || 0;
  const parts = [
    readRows > 0 ? `读取 ${readRows} 行` : null,
    total > 0 ? `识别 ${total} 条` : null,
    `新增 ${created} 条`,
    `更新 ${updated} 条`,
    `调入 ${transferred} 条`,
    `跳过 ${skipped} 条`,
    `失败 ${failed} 条`,
    `有效变更 ${changed} 条`,
    autoFilledFields > 0 ? `自动补齐 ${autoFilledFields} 项` : null,
    conflictFields > 0 ? `字段差异 ${conflictFields} 项` : null,
    duplicateSkipped > 0 ? `批次重复 ${duplicateSkipped} 条` : null,
    bindingCount > 0 ? `涉及 ${bindingCount} 个项目` : null,
  ].filter(Boolean);
  return parts.join('，');
}

export default function WorkerRosterPage() {
  const { toast } = useToast();
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [allWorkers, setAllWorkers] = useState<Worker[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showContent, setShowContent] = useState(false);
  // 列表分块渲染：每个项目默认只渲染前 50 人，点「显示更多」再追加，避免上千行同时渲染卡顿
  const [visibleRows, setVisibleRows] = useState<Record<string, number>>({});
  const ROWS_PER_BATCH = 50;
  const getVisibleCount = (key: string) => visibleRows[key] ?? ROWS_PER_BATCH;
  const showMoreRows = (key: string) =>
    setVisibleRows((prev) => ({ ...prev, [key]: (prev[key] ?? ROWS_PER_BATCH) + ROWS_PER_BATCH }));
  
  const [searchName, setSearchName] = useState('');
  const [filterProject, setFilterProject] = useState('all');
  const [filterWorkType, setFilterWorkType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    work_type: '',
    id_card: '',
    phone: '',
    bank_card: '',
    project_id: '',
    entry_date: '',
    leave_date: '',
    team_name: '',
    is_blacklist: false,
    remark: '',
  });
  
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [batchEditDialogOpen, setBatchEditDialogOpen] = useState(false);
  const [batchEditField, setBatchEditField] = useState<string>('');
  const [batchEditValue, setBatchEditValue] = useState<string>('');
  const [showProjectStats, setShowProjectStats] = useState(true);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [wpsSyncing, setWpsSyncing] = useState(false);
  const [dataManageDialogOpen, setDataManageDialogOpen] = useState(false);
  const [highlightProjectId, setHighlightProjectId] = useState<number | null>(null);
  const [chartProjectFilter, setChartProjectFilter] = useState<number | 'all'>('all'); // 图表项目筛选
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [transferWorker, setTransferWorker] = useState<Worker | null>(null);
  const [transferProjectId, setTransferProjectId] = useState<string>('');
  const [transferAssignments, setTransferAssignments] = useState<any[]>([]);
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(new Set());
  // 同身份证多项目弹窗
  const [multiProjectWorker, setMultiProjectWorker] = useState<Worker | null>(null);

  // 未分配项目的工人：无法导入月度工资、也不在任何项目统计里，需要在花名册里给出明确提示
  const unassignedStats = useMemo(() => {
    const list = allWorkers.filter((w) => !w.project_id);
    const active = list.filter((w) => w.status !== 'left' && w.status !== 'archived').length;
    return { total: list.length, active, inactive: list.length - active };
  }, [allWorkers]);

  // 饼图颜色
  const PIE_COLORS = ['var(--color-primary)', '#00B42A', '#FF7D00', '#F53F3F', '#165DFF', '#F53F3F', 'var(--color-cyan)', '#FF7D00'];

  useEffect(() => {
    fetchWorkers();
  }, [filterProject]);

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => setShowContent(true), 50);
      return () => clearTimeout(timer);
    }
  }, [loading]);

  const fetchProjects = async () => {
    try {
      const res = await fetch('/api/projects', { credentials: 'include' });
      const data = await res.json();
      setProjects(data.projects || []);
    } catch (error) {
      console.error('获取项目列表失败:', error);
    }
  };

  const fetchWorkers = async (isAutoRefresh = false) => {
    if (isAutoRefresh) {
      try {
        const res = await fetch('/api/workers', { credentials: 'include' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '获取工人列表失败');
        setAllWorkers(data.workers || []);
        setWorkers(data.workers || []);
        if ((data.workers || []).length > 120) {
          setCollapsedProjects(new Set((data.workers || []).map((w: Worker) => (w.project_id ? String(w.project_id) : '__unassigned__'))));
        }
      } catch (error) {
        console.error('获取工人列表失败:', error);
      }
    } else {
      setLoading(true);
      setShowContent(false);
      try {
        const res = await fetch('/api/workers', { credentials: 'include' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '获取工人列表失败');
        setAllWorkers(data.workers || []);
        setWorkers(data.workers || []);
        if ((data.workers || []).length > 120) {
          setCollapsedProjects(new Set((data.workers || []).map((w: Worker) => (w.project_id ? String(w.project_id) : '__unassigned__'))));
        }
      } catch (error) {
        console.error('获取工人列表失败:', error);
      } finally {
        setLoading(false);
      }
    }
  };

  useAutoRefresh(() => fetchWorkers(true), { enabled: !importDialogOpen, enableOnFocus: false });

  useEffect(() => {
    let filtered = [...allWorkers];
    // 搜索优先：有搜索关键词时，在全部数据中搜索，不受项目/工种/状态筛选影响
    if (searchName.trim()) {
      filtered = filtered.filter(w => 
        w.name.includes(searchName.trim()) || 
        w.work_type?.includes(searchName.trim()) ||
        w.phone?.includes(searchName.trim()) ||
        w.id_card?.includes(searchName.trim())
      );
    } else {
      // 无搜索关键词时，按筛选条件过滤
      if (filterProject === 'unassigned') {
        filtered = filtered.filter(w => !w.project_id);
      } else if (filterProject !== 'all') {
        filtered = filtered.filter(w => w.project_id === parseInt(filterProject));
      }
      if (filterWorkType !== 'all') {
        filtered = filtered.filter(w => w.work_type === filterWorkType);
      }
      if (filterStatus !== 'all') {
        if (filterStatus === 'blacklist') {
          filtered = filtered.filter(w => w.is_blacklist);
        } else {
          filtered = filtered.filter(w => w.status === filterStatus);
        }
      }
    }
    setWorkers(filtered);
  }, [filterProject, filterWorkType, filterStatus, searchName, allWorkers]);

  const confirm = useConfirm();

  // 按项目分组工人（用于折叠展示）
  const groupedWorkers = useMemo(() => {
    const grouped: Record<string, Worker[]> = {};
    workers.forEach(w => {
      const key = w.project_id ? String(w.project_id) : '__unassigned__';
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(w);
    });
    // 排序：有项目的按项目名排，未分配的放最后
    const sortedKeys = Object.keys(grouped).sort((a, b) => {
      if (a === '__unassigned__') return 1;
      if (b === '__unassigned__') return -1;
      const nameA = grouped[a][0]?.project_name || getProjectName(grouped[a][0]?.project_id) || '';
      const nameB = grouped[b][0]?.project_name || getProjectName(grouped[b][0]?.project_id) || '';
      return nameA.localeCompare(nameB);
    });
    const result: { key: string; projectName: string; projectId: number | null; workers: Worker[] }[] = [];
    sortedKeys.forEach(key => {
      const ws = grouped[key];
      const projectName = key === '__unassigned__' ? '未分配项目' : (ws[0]?.project_name || getProjectName(ws[0]?.project_id) || '未知项目');
      const projectId = key === '__unassigned__' ? null : ws[0]?.project_id || null;
      result.push({ key, projectName, projectId, workers: ws });
    });
    return result;
  }, [workers, projects]);

  const workTypes = [...new Set(allWorkers.map(w => w.work_type).filter(Boolean))] as string[];

  const stats = {
    total: allWorkers.length,
    filtered: workers.length,
    inService: allWorkers.filter(w => w.status === 'in_service' || !w.status).length,
    left: allWorkers.filter(w => w.status === 'left').length,
    archived: allWorkers.filter(w => w.status === 'archived').length,
    blacklist: allWorkers.filter(w => w.is_blacklist).length,
    filteredInService: workers.filter(w => w.status === 'in_service' || !w.status).length,
    filteredLeft: workers.filter(w => w.status === 'left').length,
  };

  // 按项目-工种统计（柱状图数据）
  const projectWorkTypeData = useMemo(() => {
    const dataMap: Record<number, { projectName: string; [key: string]: number | string }> = {};
    
    // 获取所有工种
    const allWorkTypes = [...new Set(allWorkers.map(w => w.work_type).filter(Boolean))] as string[];
    
    // 初始化每个项目
    projects.forEach(p => {
      const entry: { projectName: string; [key: string]: number | string } = { projectName: p.name };
      allWorkTypes.forEach(wt => {
        entry[wt] = 0;
      });
      dataMap[p.id] = entry;
    });
    
    // 统计
    allWorkers.forEach(w => {
      if (w.project_id && w.work_type && dataMap[w.project_id]) {
        const entry = dataMap[w.project_id];
        const current = entry[w.work_type];
        if (typeof current === 'number') {
          entry[w.work_type] = current + 1;
        }
      }
    });
    
    // 转换为数组，只保留有数据的项目
    const result: Array<{ projectId: number; projectName: string; [key: string]: number | string }> = [];
    Object.entries(dataMap).forEach(([projectId, data]) => {
      const total = Object.entries(data)
        .filter(([k]) => k !== 'projectName')
        .reduce((sum, [_, v]) => sum + (typeof v === 'number' ? v : 0), 0);
      if (total > 0) {
        result.push({
          projectId: parseInt(projectId),
          ...data,
        });
      }
    });
    
    return result;
  }, [allWorkers, projects]);

  // 柱状图数据：按工种显示人数（X轴工种，Y轴人数）
  const workTypeBarData = useMemo(() => {
    const distMap: Record<string, number> = {};
    const workersForChart = chartProjectFilter === 'all' 
      ? allWorkers 
      : allWorkers.filter(w => w.project_id === chartProjectFilter);
    
    workersForChart.forEach(w => {
      if (w.work_type) {
        distMap[w.work_type] = (distMap[w.work_type] || 0) + 1;
      }
    });
    return Object.entries(distMap)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [allWorkers, chartProjectFilter]);

  // 饼图数据：根据项目筛选
  const workTypeDistribution = useMemo(() => {
    const distMap: Record<string, number> = {};
    const workersForChart = chartProjectFilter === 'all' 
      ? allWorkers 
      : allWorkers.filter(w => w.project_id === chartProjectFilter);
    
    workersForChart.forEach(w => {
      if (w.work_type) {
        distMap[w.work_type] = (distMap[w.work_type] || 0) + 1;
      }
    });
    return Object.entries(distMap)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [allWorkers, chartProjectFilter]);

  // 柱状图标题
  const chartTitle = chartProjectFilter === 'all' ? '工种人数统计' : 
    (projects.find(p => p.id === chartProjectFilter)?.name || '工种人数统计');

  // 按项目统计人数
  const projectStats = useMemo(() => {
    const statsMap: Record<number, { 
      projectId: number; 
      projectName: string; 
      inService: number; 
      left: number; 
      total: number;
    }> = {};

    // 初始化所有项目
    projects.forEach(p => {
      statsMap[p.id] = {
        projectId: p.id,
        projectName: p.name,
        inService: 0,
        left: 0,
        total: 0,
      };
    });

    // 统计无项目的工人
    statsMap[0] = {
      projectId: 0,
      projectName: '未分配项目',
      inService: 0,
      left: 0,
      total: 0,
    };

    // 遍历工人统计
    allWorkers.forEach(w => {
      const pid = w.project_id || 0;
      if (!statsMap[pid]) {
        statsMap[pid] = {
          projectId: pid,
          projectName: w.project_name || '未知项目',
          inService: 0,
          left: 0,
          total: 0,
        };
      }
      statsMap[pid].total++;
      if (w.status === 'left') {
        statsMap[pid].left++;
      } else {
        statsMap[pid].inService++;
      }
    });

    // 转换为数组并排序（有工人的项目在前，按总人数降序）
    return Object.values(statsMap)
      .filter(s => s.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [allWorkers, projects]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.project_id) {
      toast({
        title: '请选择所属项目',
        description: '工人必须归属于一个项目，否则无法导入月度工资、也不会计入项目成本',
        variant: 'error',
      });
      return;
    }
    try {
      const url = editingWorker ? `/api/workers/${editingWorker.id}` : '/api/workers';
      const method = editingWorker ? 'PUT' : 'POST';
      const submitData = {
        ...formData,
        project_id: formData.project_id ? parseInt(formData.project_id) : null,
        entry_date: formData.entry_date || null,
        leave_date: formData.leave_date || null,
        team_name: formData.team_name || null,
        is_blacklist: formData.is_blacklist,
        remark: formData.remark || null,
      };
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(submitData),
      });
      if (res.ok) {
        setDialogOpen(false);
        setEditingWorker(null);
        setFormData({ name: '', work_type: '', id_card: '', phone: '', bank_card: '', project_id: '', entry_date: '', leave_date: '', team_name: '', is_blacklist: false, remark: '' });
        fetchWorkers();
      } else {
        const error = await res.json();
        toast({ title: error.error || '操作失败', variant: 'error' });
      }
    } catch (error) {
      console.error('保存失败:', error);
      toast({ title: '保存失败', variant: 'error' });
    }
  };

  const handleEdit = (worker: Worker) => {
    setEditingWorker(worker);
    setFormData({
      name: worker.name,
      work_type: worker.work_type || '',
      id_card: worker.id_card || '',
      phone: worker.phone || '',
      bank_card: worker.bank_card || '',
      project_id: worker.project_id ? worker.project_id.toString() : '',
      entry_date: worker.entry_date ? worker.entry_date.split('T')[0] : '',
      leave_date: worker.leave_date || '',
      team_name: worker.team_name || '',
      is_blacklist: worker.is_blacklist || false,
      remark: worker.remark || '',
    });
    setDialogOpen(true);
  };

  const handleDelete = async (id: number) => {
    if (!(await confirm({
      title: '确定要删除此工人吗？',
      description: '若该工人在出勤、工资核算或工资发放中已有数据，将无法删除。',
      variant: 'destructive',
    }))) return;
    try {
      const res = await fetch(`/api/workers/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchWorkers();
        setSelectedIds(prev => {
          const newSet = new Set(prev);
          newSet.delete(id);
          return newSet;
        });
      } else {
        const data = await res.json().catch(() => ({}));
        toast({ title: data.error || '删除失败', variant: 'error' });
      }
    } catch (error) {
      toast({ title: '删除失败', variant: 'error' });
    }
  };

  const handleToggleStatus = async (worker: Worker) => {
    const newStatus = worker.status === 'left' ? 'in_service' : 'left';
    const actionText = newStatus === 'left' ? '退场' : '返场';
    if (!(await confirm({ title: `确定要${actionText}此工人吗？`, variant: 'destructive' }))) return;
    
    try {
      const res = await fetch(`/api/workers/${worker.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        fetchWorkers();
      } else {
        const error = await res.json();
        toast({ title: error.error || `${actionText}失败` });
      }
    } catch (error) {
      toast({ title: `${actionText}失败` });
    }
  };

  const openAddDialog = () => {
    setEditingWorker(null);
    setFormData({ name: '', work_type: '', id_card: '', phone: '', bank_card: '', project_id: '', entry_date: '', leave_date: '', team_name: '', is_blacklist: false, remark: '' });
    setDialogOpen(true);
  };

  const getProjectName = (projectId: number | null) => {
    if (!projectId) return '-';
    const project = projects.find(p => p.id === projectId);
    return project?.name || '-';
  };

  const handleSelectAll = () => {
    if (selectedIds.size === workers.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(workers.map(w => w.id)));
    }
  };

  const handleSelectOne = (id: number) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  };

  const handleBatchLeave = async () => {
    if (selectedIds.size === 0) return toast({ title: '请先选择要退场的工人', variant: 'error' });
    if (!(await confirm({ title: `确定要将选中的 ${selectedIds.size} 个工人标记为退场吗？`, variant: 'destructive' }))) return;
    try {
      const res = await fetch('/api/workers/batch-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ids: Array.from(selectedIds), field: 'status', value: 'left' }),
      });
      if (res.ok) {
        setSelectedIds(new Set());
        fetchWorkers();
      } else {
        const error = await res.json();
        toast({ title: error.error || '批量退场失败', variant: 'error' });
      }
    } catch (error) {
      toast({ title: '批量退场失败', variant: 'error' });
    }
  };

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return toast({ title: '请先选择要删除的工人', variant: 'error' });
    if (!(await confirm({ title: `确定要删除选中的 ${selectedIds.size} 个工人吗？`, variant: 'destructive' }))) return;
    try {
      const res = await fetch('/api/workers/batch-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      if (res.ok) {
        setSelectedIds(new Set());
        fetchWorkers();
      }
    } catch (error) {
      toast({ title: '批量删除失败', variant: 'error' });
    }
  };

  const handleOpenTransfer = async (worker: Worker) => {
    setTransferWorker(worker);
    setTransferProjectId('');
    setTransferDialogOpen(true);
    // Load existing assignments
    try {
      const res = await fetch(`/api/worker-assignments?worker_id=${worker.id}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setTransferAssignments(data.assignments || []);
      }
    } catch { /* ignore */ }
  };

  const handleTransfer = async () => {
    if (!transferWorker || !transferProjectId) return toast({ title: '请选择目标项目' });
    try {
      const res = await fetch('/api/worker-assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          worker_id: transferWorker.id,
          project_id: parseInt(transferProjectId),
          action: 'transfer',
          source_project_id: transferWorker.project_id || null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: '调动成功', description: data.message });
        setTransferDialogOpen(false);
        fetchWorkers();
      } else {
        toast({ title: '调动失败', description: data.error, variant: 'error' });
      }
    } catch {
      toast({ title: '调动失败', description: '网络错误', variant: 'error' });
    }
  };

  const handleLeaveAssignment = async (assignmentId: number) => {
    if (!(await confirm({ title: '确定要退场该项目吗？', variant: 'destructive' }))) return;
    try {
      const res = await fetch(`/api/worker-assignments?id=${assignmentId}`, { method: 'DELETE', credentials: 'include' });
      if (res.ok) {
        toast({ title: '退场成功' });
        // Refresh assignments
        if (transferWorker) {
          const res2 = await fetch(`/api/worker-assignments?worker_id=${transferWorker.id}`, { credentials: 'include' });
          if (res2.ok) {
            const data = await res2.json();
            setTransferAssignments(data.assignments || []);
          }
        }
        fetchWorkers();
      }
    } catch { /* ignore */ }
  };

  const openBatchEditDialog = (presetField?: string) => {
    if (selectedIds.size === 0) return toast({ title: '请先选择要修改的工人', variant: 'error' });
    setBatchEditField(presetField || '');
    setBatchEditValue('');
    setBatchEditDialogOpen(true);
  };

  const handleBatchEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchEditField) return toast({ title: '请选择要修改的字段' });
    try {
      const res = await fetch('/api/workers/batch-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ids: Array.from(selectedIds), field: batchEditField, value: batchEditValue || null }),
      });
      if (res.ok) {
        setBatchEditDialogOpen(false);
        setSelectedIds(new Set());
        fetchWorkers();
      }
    } catch (error) {
      toast({ title: '批量修改失败', variant: 'error' });
    }
  };

  const handleWpsSync = async () => {
    setWpsSyncing(true);
    try {
      const res = await fetch('/api/integrations/wps/workers/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'WPS 同步失败');

      const summary = data.summary || {};
      toast({
        title: data.success ? 'WPS 同步完成' : 'WPS 同步检查完成',
        description: data.success
          ? formatWpsSyncSummary(summary, data.bindingResults)
          : data.message || '请到 WPS 配置页查看项目绑定结果',
        variant: data.success ? 'default' : 'warning',
      });
      await fetchWorkers();
    } catch (error) {
      toast({
        title: 'WPS 同步失败',
        description: error instanceof Error ? error.message : '同步 WPS 花名册失败',
        variant: 'error',
      });
    } finally {
      setWpsSyncing(false);
    }
  };

  const handleExport = () => {
    const headers = ['姓名', '工种', '身份证号', '联系方式', '银行卡号', '入职日期', '所属项目', '状态', '黑名单', '备注'];
    const rows = workers.map(w => [
      w.name, 
      w.work_type || '', 
      w.id_card || '', 
      w.phone || '', 
      w.bank_card || '', 
      w.entry_date ? w.entry_date.split('T')[0] : '',
      getProjectName(w.project_id),
      w.is_blacklist ? '黑名单' : w.status === 'left' ? '退场' : w.status === 'archived' ? '已归档' : '在场',
      w.is_blacklist ? '是' : '否',
      w.remark || ''
    ]);
    const csvContent = [headers, ...rows].map(row => row.join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `花名册_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  const downloadTemplate = () => {
    const projectNames = projects.map(p => p.name).join('、');
    const template = `姓名,工种,身份证号,联系方式,银行卡号,入职日期,所属项目,备注
张三,木工,320102199001011234,13800138000,6222021234567890123,2026-01-15,${projects[0]?.name || '项目名称'},无
李四,钢筋工,320102199002022345,13900139000,6222021234567890124,2026-02-20,${projects[0]?.name || '项目名称'},优秀员工`;
    const blob = new Blob(['\ufeff' + template], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = '花名册导入模板.csv';
    link.click();
  };

  return (
    <div className="space-y-5">
      {/* 页面标题 */}
      <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-all duration-500 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        <div>
          <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--foreground)' }}>花名册</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>工人基本信息管理</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex sm:flex-wrap sm:justify-end">
          <Button variant="outline" onClick={downloadTemplate} className="btn-secondary h-9 w-full sm:w-auto">
            <Download className="w-4 h-4 mr-1.5" />下载模板
          </Button>
          <Button variant="outline" onClick={() => setImportDialogOpen(true)} className="btn-secondary h-9 w-full cursor-pointer sm:w-auto">
            <Upload className="w-4 h-4 mr-1.5" />批量导入<span className="text-xs text-muted-foreground ml-1">(CSV/XLSX)</span>
          </Button>
          <Button variant="outline" onClick={handleWpsSync} disabled={wpsSyncing} className="btn-secondary h-9 w-full sm:w-auto">
            <RefreshCw className={`w-4 h-4 mr-1.5 ${wpsSyncing ? 'animate-spin' : ''}`} />WPS同步
          </Button>
          <Button variant="outline" onClick={handleExport} className="btn-secondary h-9 w-full sm:w-auto">
            <Download className="w-4 h-4 mr-1.5" />导出
          </Button>
          <Link href="/workers/import-history">
            <Button variant="outline" className="btn-secondary h-9 w-full sm:w-auto">
              <History className="w-4 h-4 mr-1.5" />导入历史
            </Button>
          </Link>
          <Button 
            variant="outline" 
            onClick={() => setDataManageDialogOpen(true)} 
            className="btn-secondary h-9 w-full sm:w-auto"
          >
            <Database className="w-4 h-4 mr-1.5" />数据管理
          </Button>
        </div>
      </div>

      {unassignedStats.active > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FFE4BA] bg-[#FFF7E8] px-4 py-3">
          <div className="flex items-start gap-2 text-sm text-[#8A4B00]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              有 <b>{unassignedStats.active}</b> 名在场工人尚未分配项目，无法导入月度工资，也不会计入项目成本；请编辑档案选择所属项目。
              {unassignedStats.inactive > 0 ? <span className="ml-1 text-xs opacity-80">（另有 {unassignedStats.inactive} 名已退场/归档工人未分配项目）</span> : null}
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="btn-secondary h-8 shrink-0"
            onClick={() => {
              setSearchName('');
              setFilterWorkType('all');
              setFilterStatus('all');
              setFilterProject('unassigned');
            }}
          >
            只查看未分配工人
          </Button>
        </div>
      ) : null}

      {/* 新增/编辑对话框 */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogTrigger asChild>
          <Button onClick={openAddDialog} className="btn-primary h-9 w-full sm:w-auto">
            <Plus className="w-4 h-4 mr-1.5" />新增工人
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="dialog-header">{editingWorker ? '编辑工人' : '新增工人'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>姓名 *</Label><Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="mt-1.5" required /></div>
              <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>工种</Label><Input value={formData.work_type} onChange={(e) => setFormData({ ...formData, work_type: e.target.value })} placeholder="如：木工、钢筋工" className="mt-1.5" /></div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>身份证号</Label><Input value={formData.id_card} onChange={(e) => setFormData({ ...formData, id_card: e.target.value })} maxLength={18} className="mt-1.5" /></div>
              <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>联系方式</Label><Input value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="mt-1.5" /></div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>银行卡号</Label><Input value={formData.bank_card} onChange={(e) => setFormData({ ...formData, bank_card: e.target.value })} className="mt-1.5" /></div>
              <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>入职日期</Label><Input type="date" value={formData.entry_date} onChange={(e) => setFormData({ ...formData, entry_date: e.target.value })} className="mt-1.5" /></div>
              <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>退场日期</Label><Input type="date" value={formData.leave_date || ''} onChange={(e) => setFormData({ ...formData, leave_date: e.target.value })} className="mt-1.5" /></div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>所属项目 *</Label>
                <Select value={formData.project_id} onValueChange={(value) => setFormData({ ...formData, project_id: value })}>
                  <SelectTrigger className="mt-1.5"><SelectValue placeholder="请选择项目（必选）" /></SelectTrigger>
                  <SelectContent>{projects.map((p) => (<SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>))}</SelectContent>
                </Select>
                <p className="mt-1 text-xs text-[var(--color-text-3)]">必选。未分配项目的工人无法导入月度工资。</p>
              </div>
              <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>所属班组</Label><Input value={formData.team_name} onChange={(e) => setFormData({ ...formData, team_name: e.target.value })} placeholder="如：木工班、钢筋班" className="mt-1.5" /></div>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox 
                id="is_blacklist" 
                checked={formData.is_blacklist}
                onCheckedChange={(checked) => setFormData({ ...formData, is_blacklist: checked as boolean })}
              />
              <Label htmlFor="is_blacklist" className="text-sm cursor-pointer" style={{ color: formData.is_blacklist ? '#F53F3F' : 'var(--foreground)' }}>
                加入黑名单
              </Label>
            </div>
            <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>备注</Label><Input value={formData.remark} onChange={(e) => setFormData({ ...formData, remark: e.target.value })} placeholder="记录重要信息" className="mt-1.5" /></div>
            <div className="grid grid-cols-2 gap-2 pt-3 border-t sm:flex sm:justify-end sm:gap-3" style={{ borderColor: 'var(--border)' }}>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} className="border-[var(--border)]">取消</Button>
              <Button type="submit" className="btn-primary">{editingWorker ? '保存' : '新增'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 统计卡片 */}
      <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 transition-all duration-500 delay-100 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        {loading && !workers.length ? (
          <>
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl" />
          </>
        ) : (
        <>
        <Card className="stat-card stat-card-blue">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>在册工人总数</p>
                <p className="text-3xl font-bold mt-2 stat-number-blue">{stats.inService}</p>
                {stats.left > 0 && <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>已退场: {stats.left} 人</p>}
              </div>
              <div className="stat-icon-container stat-icon-blue">
                <Users className="w-5 h-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="stat-card stat-card-green">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>在场人数</p>
                <p className="text-3xl font-bold mt-2 stat-number-green">{stats.filteredInService}</p>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>当前在场工人</p>
              </div>
              <div className="stat-icon-container stat-icon-green">
                <UserCheck className="w-5 h-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="stat-card stat-card-orange">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>退场人数</p>
                <p className="text-3xl font-bold mt-2 stat-number-orange">{stats.filteredLeft}</p>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>已退场工人</p>
              </div>
              <div className="stat-icon-container stat-icon-orange">
                <LogOut className="w-5 h-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>
        </>
        )}
      </div>

      {/* 图表区域 */}
      {(workTypeBarData.length > 0 || workTypeDistribution.length > 0) && (
        <div className={`grid grid-cols-1 lg:grid-cols-2 gap-4 transition-all duration-500 delay-100 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
          {/* 柱状图：按工种显示人数 */}
          {workTypeBarData.length > 0 && (
            <Card style={{ border: '1px solid #E5E6EB' }}>
              <CardContent className="pt-4 pb-2">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                    <span className="font-semibold" style={{ color: 'var(--foreground)' }}>{chartTitle}</span>
                  </div>
                  <Select value={String(chartProjectFilter)} onValueChange={(v) => setChartProjectFilter(v === 'all' ? 'all' : parseInt(v))}>
                    <SelectTrigger className="w-36 h-8 text-xs">
                      <SelectValue placeholder="选择项目" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">全部项目</SelectItem>
                      {projects.map(p => (
                        <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={workTypeBarData} margin={{ top: 15, right: 5, left: -15, bottom: 5 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-text-3)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-3)' }} allowDecimals={false} />
                    <Tooltip 
                      contentStyle={{ border: '1px solid #E5E6EB', borderRadius: '8px', fontSize: 12 }}
                      formatter={(value: number) => [`${value}人`, '人数']}
                    />
                    <Bar dataKey="value" fill="#165DFF" radius={[4, 4, 0, 0]}>
                      {workTypeBarData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Bar>
                    <LabelList dataKey="value" position="top" style={{ fontSize: 11, fill: 'var(--foreground)', fontWeight: 500 }} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* 饼图：工种占比 */}
          {workTypeDistribution.length > 0 && (
            <Card style={{ border: '1px solid #E5E6EB' }}>
              <CardContent className="pt-4 pb-2">
                <div className="flex items-center gap-2 mb-4">
                  <HardHat className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                  <span className="font-semibold" style={{ color: 'var(--foreground)' }}>工种人数占比</span>
                  {chartProjectFilter !== 'all' && (
                    <span className="text-xs px-2 py-0.5 rounded" style={{ background: '#E8F3FF', color: 'var(--color-primary)' }}>
                      {projects.find(p => p.id === chartProjectFilter)?.name}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <ResponsiveContainer width="100%" height={200} className="sm:!w-[55%]">
                    <PieChart>
                      <Pie
                        data={workTypeDistribution}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={75}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {workTypeDistribution.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ border: '1px solid #E5E6EB', borderRadius: '8px', fontSize: 12 }}
                        formatter={(value: number, name: string) => {
                          const total = workTypeDistribution.reduce((sum, item) => sum + item.value, 0);
                          return [`${value}人 (${((value / total) * 100).toFixed(1)}%)`, name];
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="w-full flex-1 space-y-1.5 max-h-[200px] overflow-y-auto pr-2">
                    {workTypeDistribution.map((item, index) => (
                      <div key={item.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <div className="w-2 h-2 rounded-full" style={{ background: PIE_COLORS[index % PIE_COLORS.length] }} />
                          <span style={{ color: 'var(--color-text-2)' }}>{item.name}</span>
                        </div>
                        <span className="font-medium" style={{ color: 'var(--foreground)' }}>{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* 项目人数统计 */}
      {projectStats.length > 0 && (
        <div className={`transition-all duration-500 delay-100 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
          <Card style={{ border: '1px solid #E5E6EB' }}>
            <div 
              className="flex items-center justify-between px-5 py-3.5 cursor-pointer hover:bg-[var(--color-muted)]"
              onClick={() => setShowProjectStats(!showProjectStats)}
            >
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                <span className="font-semibold" style={{ color: 'var(--foreground)' }}>项目人数统计</span>
                <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>（{projectStats.length} 个项目）</span>
              </div>
              {showProjectStats ? <ChevronUp className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} /> : <ChevronDown className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />}
            </div>
            {showProjectStats && (
              <div className="border-t" style={{ borderColor: 'var(--border)' }}>
                <div className="hidden table-sticky max-h-[68vh] overflow-auto md:block">
                  <table className="w-full">
                    <thead>
                      <tr style={{ background: 'var(--color-muted)' }}>
                        <th className="text-left px-5 py-3 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>项目名称</th>
                        <th className="text-center px-5 py-3 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>在场人数</th>
                        <th className="text-center px-5 py-3 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>退场人数</th>
                        <th className="text-center px-5 py-3 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>总人数</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                      {projectStats.map((proj, index) => {
                        const isHighlighted = highlightProjectId === proj.projectId;
                        return (
                          <tr 
                            key={proj.projectId} 
                            className="hover:bg-[var(--color-muted)] cursor-pointer transition-colors"
                            style={{ 
                              background: isHighlighted ? '#E8F3FF' : index % 2 === 1 ? 'var(--color-muted)' : 'transparent',
                              borderLeft: isHighlighted ? '3px solid #165DFF' : '3px solid transparent'
                            }}
                            onClick={() => {
                              const newProjectId = proj.projectId === 0 ? 'all' : proj.projectId.toString();
                              setFilterProject(newProjectId);
                              setHighlightProjectId(proj.projectId === 0 ? null : proj.projectId);
                            }}
                          >
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-2">
                                <div 
                                  className="w-2 h-2 rounded-full"
                                  style={{ background: proj.projectId === 0 ? 'var(--color-text-3)' : 'var(--color-primary)' }}
                                />
                                <span className="font-medium" style={{ color: 'var(--foreground)' }}>
                                  {proj.projectName}
                                </span>
                                {isHighlighted && <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--color-primary)', color: '#fff' }}>已筛选</span>}
                              </div>
                            </td>
                            <td className="px-5 py-3 text-center">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-sm font-medium" 
                                style={{ background: '#E8FFEA', color: '#00B42A' }}>
                                {proj.inService}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-center">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-sm font-medium" 
                                style={{ background: '#FFF7E8', color: '#FF7D00' }}>
                                {proj.left}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-center">
                              <span className="font-medium" style={{ color: 'var(--foreground)' }}>{proj.total}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="grid gap-2 p-3 md:hidden">
                  {projectStats.map((proj) => {
                    const isHighlighted = highlightProjectId === proj.projectId;
                    return (
                      <button
                        key={proj.projectId}
                        type="button"
                        className="rounded-lg border p-3 text-left transition"
                        style={{
                          borderColor: isHighlighted ? 'var(--color-primary)' : 'var(--border)',
                          background: isHighlighted ? '#E8F3FF' : '#fff',
                        }}
                        onClick={() => {
                          const newProjectId = proj.projectId === 0 ? 'all' : proj.projectId.toString();
                          setFilterProject(newProjectId);
                          setHighlightProjectId(proj.projectId === 0 ? null : proj.projectId);
                        }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate text-sm font-medium" style={{ color: 'var(--foreground)' }}>{proj.projectName}</span>
                          <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>{proj.total}</span>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                          <span className="rounded-md px-2 py-1" style={{ background: '#E8FFEA', color: '#00B42A' }}>在场 {proj.inService}</span>
                          <span className="rounded-md px-2 py-1" style={{ background: '#FFF7E8', color: '#FF7D00' }}>退场 {proj.left}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="px-5 py-2.5 border-t text-xs" style={{ borderColor: 'var(--border)', color: 'var(--color-text-3)' }}>
                  提示：点击项目行可筛选该项目工人
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 筛选栏 */}
      <div className={`transition-all duration-500 delay-150 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        <div className="filter-bar grid gap-2 sm:flex sm:flex-wrap">
          <Filter className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--color-text-3)' }} />
          <div className="relative w-full sm:w-auto sm:flex-shrink-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2" style={{ color: 'var(--color-text-3)' }} />
            <Input placeholder="搜索姓名或工种" value={searchName} onChange={(e) => setSearchName(e.target.value)} className="h-9 w-full pl-9 sm:h-8 sm:w-40" />
          </div>
          <Select value={filterProject} onValueChange={setFilterProject}>
            <SelectTrigger className="h-9 w-full sm:h-8 sm:w-32"><SelectValue placeholder="所属项目" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部项目</SelectItem>
              <SelectItem value="unassigned">未分配项目</SelectItem>
              {projects.map((p) => (<SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>))}
            </SelectContent>
          </Select>
          <Select value={filterWorkType} onValueChange={setFilterWorkType}>
            <SelectTrigger className="h-9 w-full sm:h-8 sm:w-28"><SelectValue placeholder="工种" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部工种</SelectItem>
              {workTypes.map((t) => (<SelectItem key={t} value={t}>{t}</SelectItem>))}
            </SelectContent>
          </Select>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="h-9 w-full sm:h-8 sm:w-24"><SelectValue placeholder="状态" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="in_service">在场</SelectItem>
              <SelectItem value="left">退场</SelectItem>
              <SelectItem value="archived">已归档</SelectItem>
              <SelectItem value="blacklist">黑名单</SelectItem>
            </SelectContent>
          </Select>
          {/* 快速切换按钮 */}
          <div className="grid grid-cols-2 gap-2 sm:ml-auto sm:flex sm:gap-1">
            <Button 
              variant={filterStatus === 'in_service' ? 'default' : 'outline'} 
              size="sm" 
              onClick={() => setFilterStatus(filterStatus === 'in_service' ? 'all' : 'in_service')} 
              className="h-9 px-2 text-xs sm:h-8"
            >
              <UserCheck className="w-3 h-3 mr-1" />在场
            </Button>
            <Button 
              variant={filterStatus === 'left' ? 'default' : 'outline'} 
              size="sm" 
              onClick={() => setFilterStatus(filterStatus === 'left' ? 'all' : 'left')} 
              className="h-9 px-2 text-xs sm:h-8"
            >
              <LogOut className="w-3 h-3 mr-1" />退场
            </Button>
          </div>
          {(searchName || filterProject !== 'all' || filterWorkType !== 'all' || filterStatus !== 'all') && (
            <Button variant="ghost" size="sm" onClick={() => { setSearchName(''); setFilterProject('all'); setFilterWorkType('all'); setFilterStatus('all'); }} className="h-9 sm:h-8" style={{ color: 'var(--color-text-3)' }}>
              <X className="w-4 h-4 mr-1" />重置
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2 border-t pt-2 sm:ml-2 sm:flex sm:items-center sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0" style={{ borderColor: 'var(--border)' }}>
            {selectedIds.size > 0 && (
              <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>已选 {selectedIds.size} 项</span>
            )}
            <Button variant="outline" size="sm" onClick={() => openBatchEditDialog('work_type')} disabled={selectedIds.size === 0} className="h-8"><Pencil className="w-4 h-4 mr-1" />批量补工种</Button>
            <Link href="/workers/duplicates" className="inline-flex h-8 items-center rounded-md border border-[var(--border)] px-3 text-sm hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]">
              重复人员
            </Link>
            <Button variant="outline" size="sm" onClick={handleBatchLeave} disabled={selectedIds.size === 0} className="h-8 text-orange-600 border-orange-300 hover:bg-orange-50"><LogOut className="w-4 h-4 mr-1" />批量退场</Button>
            <Button variant="destructive" size="sm" onClick={handleBatchDelete} disabled={selectedIds.size === 0} className="h-8"><Trash2 className="w-4 h-4 mr-1" />批量删除</Button>
          </div>
        </div>
      </div>

      {/* 工人列表 - 按项目折叠 */}
      <div className={`transition-all duration-500 delay-200 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
        <Card className="overflow-hidden border" style={{ borderColor: 'var(--border)' }}>
          <CardContent className="p-0">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <div className="loading-spinner" />
              </div>
            ) : workers.length > 0 ? (
              <div className="space-y-0">
                {groupedWorkers.map((group) => {
                  const isCollapsed = collapsedProjects.has(group.key);
                  const allSelected = group.workers.every(w => selectedIds.has(w.id));
                  const inServiceCount = group.workers.filter(w => w.status === 'in_service' || !w.status).length;
                  const leftCount = group.workers.filter(w => w.status === 'left').length;
                  const globalStartIndex = workers.indexOf(group.workers[0]);

                  return (
                    <div key={group.key} className="border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
                      {/* 项目标题行 - 可折叠 */}
                      <div
                        className="flex flex-col gap-2 px-4 py-3 cursor-pointer hover:bg-[var(--color-muted)] transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-2.5"
                        style={{ background: 'var(--color-muted)' }}
                        onClick={() => {
                          const newCollapsed = new Set(collapsedProjects);
                          if (isCollapsed) {
                            newCollapsed.delete(group.key);
                          } else {
                            newCollapsed.add(group.key);
                          }
                          setCollapsedProjects(newCollapsed);
                        }}
                      >
                        <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto">
                          <span className={`transition-transform text-[var(--color-text-3)] text-xs ${isCollapsed ? '' : 'rotate-180'}`}>▼</span>
                          <Checkbox
                            checked={allSelected}
                            onCheckedChange={() => {
                              const newSelected = new Set(selectedIds);
                              if (allSelected) {
                                group.workers.forEach(w => newSelected.delete(w.id));
                              } else {
                                group.workers.forEach(w => newSelected.add(w.id));
                              }
                              setSelectedIds(newSelected);
                            }}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <Building2 className="w-4 h-4" style={{ color: group.key === '__unassigned__' ? 'var(--color-text-3)' : 'var(--color-primary)' }} />
                          <span className="min-w-0 flex-1 truncate font-medium sm:flex-none" style={{ color: 'var(--foreground)' }}>{group.projectName}</span>
                          <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>({group.workers.length}人)</span>
                        </div>
                        <div className="flex w-full items-center gap-4 pl-12 text-sm sm:w-auto sm:pl-0">
                          <span style={{ color: 'var(--color-text-3)' }}>在场: <span className="font-medium" style={{ color: '#00B42A' }}>{inServiceCount}</span></span>
                          <span style={{ color: 'var(--color-text-3)' }}>退场: <span className="font-medium" style={{ color: '#FF7D00' }}>{leftCount}</span></span>
                        </div>
                      </div>
                      {/* 项目内明细表格 */}
                      {!isCollapsed && (
                        <>
                        <div className="table-sticky hidden overflow-x-auto max-h-[500px] overflow-y-auto md:block">
                          <Table className="zebra-table">
                            <TableHeader className="sticky top-0 z-10" style={{ background: 'var(--color-muted)' }}>
                              <TableRow style={{ background: 'var(--color-muted)', borderBottom: '1px solid var(--border)' }}>
                                <TableHead className="w-12"></TableHead>
                                <TableHead className="w-12" style={{ color: 'var(--color-text-3)' }}>序号</TableHead>
                                <TableHead style={{ color: 'var(--foreground)' }}>姓名</TableHead>
                                <TableHead style={{ color: 'var(--foreground)' }}>工种</TableHead>
                                <TableHead style={{ color: 'var(--foreground)' }}>身份证号</TableHead>
                                <TableHead style={{ color: 'var(--foreground)' }}>联系方式</TableHead>
                                <TableHead style={{ color: 'var(--foreground)' }}>入职日期</TableHead>
                                <TableHead className="w-20" style={{ color: 'var(--foreground)' }}>状态</TableHead>
                                <TableHead className="text-right" style={{ color: 'var(--foreground)' }}>操作</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {group.workers.slice(0, getVisibleCount(group.key)).map((worker, idx) => (
                                <TableRow key={worker.id} style={{ background: selectedIds.has(worker.id) ? '#E8F3FF' : idx % 2 === 1 ? 'var(--color-muted)' : 'transparent', borderBottom: '1px solid var(--border)' }}>
                                  <TableCell><Checkbox checked={selectedIds.has(worker.id)} onCheckedChange={() => handleSelectOne(worker.id)} /></TableCell>
                                  <TableCell style={{ color: 'var(--color-text-3)' }}>{globalStartIndex + idx + 1}</TableCell>
                                  <TableCell className="font-medium" style={{ color: 'var(--foreground)' }}>
                                    <div className="flex items-center gap-1.5">
                                      <LinkableCell href={`/workers/salaries?worker_id=${worker.id}&worker_name=${encodeURIComponent(worker.name)}`} className="font-medium text-foreground">
                                        {worker.name}
                                      </LinkableCell>
                                      {(worker.person_projects?.length ?? 0) > 1 && (
                                        <button
                                          type="button"
                                          title={`同身份证人员同时任职于 ${worker.person_projects!.length} 个项目，点击查看项目列表`}
                                          onClick={(event) => { event.stopPropagation(); setMultiProjectWorker(worker); }}
                                          className="inline-flex cursor-pointer items-center gap-0.5 px-1.5 py-0.5 rounded text-xs bg-primary/10 text-primary transition hover:bg-primary/20"
                                        >
                                          <ChevronDown className="w-3 h-3" />
                                          跨{worker.person_projects!.length}项目
                                        </button>
                                      )}
                                      {worker.is_blacklist && <StatusBadge tone="danger">黑</StatusBadge>}
                                    </div>
                                  </TableCell>
                                  <TableCell style={{ color: 'var(--color-text-2)' }}>{worker.work_type || '-'}</TableCell>
                                  <TableCell style={{ color: 'var(--color-text-2)' }}>{worker.id_card || '-'}</TableCell>
                                  <TableCell style={{ color: 'var(--color-text-2)' }}>{worker.phone || '-'}</TableCell>
                                  <TableCell style={{ color: 'var(--color-text-2)' }}>{worker.entry_date ? worker.entry_date.split('T')[0] : '-'}</TableCell>
                                  <TableCell>
                                    <StatusBadge
                                      tone={
                                        worker.is_blacklist
                                          ? 'danger'
                                          : worker.status === 'left'
                                            ? 'warning'
                                            : worker.status === 'archived'
                                              ? 'neutral'
                                              : 'success'
                                      }
                                    >
                                      {worker.is_blacklist ? '黑名单' : worker.status === 'left' ? '退场' : worker.status === 'archived' ? '已归档' : '在场'}
                                    </StatusBadge>
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <div className="flex justify-end gap-1.5">
                                      <Button size="sm" variant="ghost" onClick={() => handleEdit(worker)} className="h-7 px-2" style={{ color: 'var(--color-primary)' }} aria-label="编辑"><Pencil className="w-4 h-4" /></Button>
                                      <Button 
                                        size="sm" 
                                        variant="ghost" 
                                        onClick={() => handleToggleStatus(worker)} 
                                        className="h-7 px-2" 
                                        style={{ color: worker.status === 'left' ? '#00B42A' : '#FF7D00' }}
                                        title={worker.status === 'left' ? '返场' : '退场'}
                                      >
                                        {worker.status === 'left' ? <UserPlus className="w-4 h-4" /> : <LogOut className="w-4 h-4" />}
                                      </Button>
                                      <Button size="sm" variant="ghost" onClick={() => handleOpenTransfer(worker)} className="h-7 px-2" style={{ color: '#165DFF' }} title="调动"><Building2 className="w-4 h-4" /></Button>
                                      <Button size="sm" variant="ghost" onClick={() => handleDelete(worker.id)} className="h-7 px-2" style={{ color: '#F53F3F' }} aria-label="删除"><Trash2 className="w-4 h-4" /></Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                        {group.workers.length > getVisibleCount(group.key) ? (
                          <div className="flex justify-center border-t py-2" style={{ borderColor: 'var(--border)' }}>
                            <button
                              type="button"
                              onClick={() => showMoreRows(group.key)}
                              className="text-xs font-medium hover:underline"
                              style={{ color: 'var(--color-primary)' }}
                            >
                              显示更多（已显示 {Math.min(getVisibleCount(group.key), group.workers.length)} / {group.workers.length} 人）
                            </button>
                          </div>
                        ) : null}
                        <div className="grid gap-3 p-3 md:hidden">
                          {group.workers.slice(0, getVisibleCount(group.key)).map((worker) => (
                            <article
                              key={worker.id}
                              className="rounded-lg border bg-white p-3"
                              style={{
                                borderColor: selectedIds.has(worker.id) ? 'var(--color-primary)' : 'var(--border)',
                                background: selectedIds.has(worker.id) ? '#F5F8FF' : '#fff',
                              }}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex min-w-0 items-start gap-2">
                                  <Checkbox checked={selectedIds.has(worker.id)} onCheckedChange={() => handleSelectOne(worker.id)} />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <LinkableCell href={`/workers/salaries?worker_id=${worker.id}&worker_name=${encodeURIComponent(worker.name)}`} className="truncate text-sm font-semibold text-foreground">
                                        {worker.name}
                                      </LinkableCell>
                                      {worker.is_blacklist && <StatusBadge tone="danger">黑</StatusBadge>}
                                    </div>
                                    <div className="mt-1 text-xs" style={{ color: 'var(--color-text-3)' }}>{worker.work_type || '-'} / {worker.phone || '-'}</div>
                                  </div>
                                </div>
                                <StatusBadge
                                  tone={
                                    worker.is_blacklist
                                      ? 'danger'
                                      : worker.status === 'left'
                                        ? 'warning'
                                        : worker.status === 'archived'
                                          ? 'neutral'
                                          : 'success'
                                  }
                                >
                                  {worker.is_blacklist ? '黑名单' : worker.status === 'left' ? '退场' : worker.status === 'archived' ? '已归档' : '在场'}
                                </StatusBadge>
                              </div>
                              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                                <div className="rounded-md bg-[var(--color-muted)] p-2">
                                  <div style={{ color: 'var(--color-text-3)' }}>身份证</div>
                                  <div className="mt-1 truncate" style={{ color: 'var(--foreground)' }}>{worker.id_card || '-'}</div>
                                </div>
                                <div className="rounded-md bg-[var(--color-muted)] p-2">
                                  <div style={{ color: 'var(--color-text-3)' }}>入场日期</div>
                                  <div className="mt-1" style={{ color: 'var(--foreground)' }}>{worker.entry_date ? worker.entry_date.split('T')[0] : '-'}</div>
                                </div>
                              </div>
                              <div className="mt-3 grid grid-cols-4 gap-2">
                                <Button size="sm" variant="outline" onClick={() => handleEdit(worker)} className="h-8 px-0" style={{ color: 'var(--color-primary)' }} aria-label="编辑"><Pencil className="w-4 h-4" /></Button>
                                <Button size="sm" variant="outline" onClick={() => handleToggleStatus(worker)} className="h-8 px-0" style={{ color: worker.status === 'left' ? '#00B42A' : '#FF7D00' }} aria-label="切换状态">
                                  {worker.status === 'left' ? <UserPlus className="w-4 h-4" /> : <LogOut className="w-4 h-4" />}
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => handleOpenTransfer(worker)} className="h-8 px-0" style={{ color: '#165DFF' }}><Building2 className="w-4 h-4" /></Button>
                                <Button size="sm" variant="outline" onClick={() => handleDelete(worker.id)} className="h-8 px-0" style={{ color: '#F53F3F' }} aria-label="删除"><Trash2 className="w-4 h-4" /></Button>
                              </div>
                            </article>
                          ))}
                        </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-state-icon">
                  <Users className="w-8 h-8" style={{ color: 'var(--color-text-3)' }} />
                </div>
                <p className="empty-state-title">暂无工人数据</p>
                <p className="empty-state-description">点击“新增工人”按钮添加</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 批量修改对话框 */}
      <Dialog open={batchEditDialogOpen} onOpenChange={setBatchEditDialogOpen}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto">
          <DialogHeader><DialogTitle className="dialog-header">批量修改（已选 {selectedIds.size} 项）</DialogTitle></DialogHeader>
          <form onSubmit={handleBatchEdit} className="space-y-4">
            <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>选择要修改的字段</Label>
              <Select value={batchEditField} onValueChange={setBatchEditField}>
                <SelectTrigger className="mt-1.5"><SelectValue placeholder="选择字段" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="work_type">工种</SelectItem>
                  <SelectItem value="project_id">所属项目</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {batchEditField === 'work_type' && <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>工种</Label><Input value={batchEditValue} onChange={(e) => setBatchEditValue(e.target.value)} className="mt-1.5" /></div>}
            {batchEditField === 'project_id' && <div><Label className="text-sm" style={{ color: 'var(--foreground)' }}>所属项目</Label>
              <Select value={batchEditValue} onValueChange={setBatchEditValue}>
                <SelectTrigger className="mt-1.5"><SelectValue placeholder="选择项目" /></SelectTrigger>
                <SelectContent>{projects.map((p) => (<SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>))}</SelectContent>
              </Select>
            </div>}
            <div className="grid grid-cols-2 gap-2 pt-3 border-t sm:flex sm:justify-end sm:gap-3" style={{ borderColor: 'var(--border)' }}>
              <Button type="button" variant="outline" onClick={() => setBatchEditDialogOpen(false)} className="border-[var(--border)]">取消</Button>
              <Button type="submit" disabled={!batchEditField} className="btn-primary">确认修改</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 批量导入对话框 — key 保证 React 不会因 fiber reconciliation 销毁重建组件实例 */}
      <WorkerImportDialog
        key="worker-import-dialog-instance"
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        projects={projects}
        defaultProjectId={filterProject !== 'all' ? filterProject : ''}
        onSuccess={fetchWorkers}
      />

      {/* 数据管理对话框 */}
      <WorkerDataManageDialog
        open={dataManageDialogOpen}
        onOpenChange={setDataManageDialogOpen}
        currentCount={allWorkers.length}
        onSuccess={fetchWorkers}
      />

      {/* 调动对话框 */}
      <Dialog open={transferDialogOpen} onOpenChange={setTransferDialogOpen}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>工人调动</DialogTitle>
            <DialogDescription>
              将 <span className="font-semibold" style={{ color: 'var(--color-primary)' }}>{transferWorker?.name}</span> 调动到其他项目，原项目的工资记录不会丢失
            </DialogDescription>
          </DialogHeader>
          
          {/* 现有项目分配 */}
          {transferAssignments.length > 0 && (
            <div className="mb-4">
              <h4 className="text-sm font-medium mb-2" style={{ color: 'var(--color-text-3)' }}>当前项目分配</h4>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {transferAssignments.map((a: { id: number; project_id: number; project_name: string; status: string; start_date: string | null }) => (
                  <div key={a.id} className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: 'var(--color-muted)' }}>
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
                      <span className="text-sm">{a.project_name}</span>
                      <StatusBadge tone={a.status === 'active' ? 'success' : 'neutral'}>
                        {a.status === 'active' ? '在项目中' : '已退场'}
                      </StatusBadge>
                    </div>
                    {a.status === 'active' && (
                      <Button size="sm" variant="ghost" onClick={() => handleLeaveAssignment(a.id)} className="h-6 px-2 text-xs" style={{ color: '#F53F3F' }}>
                        退场
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 调动到新项目 */}
          <div className="space-y-3">
            <h4 className="text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>调动到新项目</h4>
            <select 
              value={transferProjectId} 
              onChange={e => setTransferProjectId(e.target.value)}
              className="w-full h-9 px-3 rounded-md border border-[var(--border)] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">选择目标项目...</option>
              {projects
                .filter(p => !transferAssignments.some((a: { project_id: number; status: string }) => a.project_id === p.id && a.status === 'active'))
                .map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
            </select>
          </div>

          <DialogFooter className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button variant="outline" onClick={() => setTransferDialogOpen(false)}>取消</Button>
            <Button onClick={handleTransfer} disabled={!transferProjectId} style={{ background: 'var(--color-primary)' }}>确认调动</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 同身份证多项目任职弹窗 */}
      <Dialog open={!!multiProjectWorker} onOpenChange={(open) => { if (!open) setMultiProjectWorker(null); }}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              <span className="font-semibold" style={{ color: 'var(--color-primary)' }}>{multiProjectWorker?.name}</span>
              的项目任职
            </DialogTitle>
            <DialogDescription>
              该人员（身份证 {multiProjectWorker?.id_card || '-'}）同时任职于 {multiProjectWorker?.person_projects?.length ?? 0} 个项目
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {multiProjectWorker?.person_projects?.map((project, idx) => {
              if (!project.id) return null;
              const current = project.id === multiProjectWorker.project_id;
              return (
                <Link
                  key={`${project.id}-${idx}`}
                  href={`/workers/salaries?project_id=${project.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 transition hover:bg-muted/60"
                  style={{ background: current ? 'var(--color-primary)/8' : 'var(--color-muted)', borderBottom: '1px solid var(--border)' }}
                  onClick={() => setMultiProjectWorker(null)}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="w-4 h-4 shrink-0" style={{ color: 'var(--color-primary)' }} />
                    <span className="truncate text-sm font-medium" style={{ color: 'var(--foreground)' }}>
                      {project.name || '(未分配项目)'}
                    </span>
                    {current && (
                      <span className="shrink-0 rounded px-1.5 py-0.5 text-xs" style={{ background: 'var(--color-primary)/15', color: 'var(--color-primary)' }}>
                        当前
                      </span>
                    )}
                  </div>
                  <StatusBadge tone={project.status === 'left' ? 'warning' : 'success'}>
                    {project.status === 'left' ? '退场' : '在场'}
                  </StatusBadge>
                </Link>
              );
            })}
            {(multiProjectWorker?.person_projects?.length ?? 0) === 0 && (
              <div className="py-6 text-center text-sm" style={{ color: 'var(--color-text-3)' }}>暂无项目任职记录</div>
            )}
          </div>
          <DialogFooter className="mt-2">
            <Button variant="outline" onClick={() => setMultiProjectWorker(null)}>关闭</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
