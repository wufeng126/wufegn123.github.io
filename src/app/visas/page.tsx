'use client';

import { useToast } from '@/hooks/use-toast';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useConfirm } from '@/hooks/use-confirm';
import { compressImageFile } from '@/lib/image-compress';
import {
  DEFAULT_VISA_PAGINATION,
  DEFAULT_VISA_STATS,
  buildVisaChartData,
  buildVisaExportCsv,
  generateVisaNumber,
  getErrorMessage,
  getManagersForProject,
} from './_lib/visas-shared';
import type {
  ActiveProjectWithVisa,
  Attachment,
  MonthlyData,
  Pagination,
  Project,
  ProjectManager,
  Stats,
  Visa,
} from './_lib/visas-shared';
import { VisaOverview } from './_components/visa-overview';
import { VisaTrendSection } from './_components/visa-trend-section';
import { VisaListSection } from './_components/visa-list-section';
import { VisaAddDialog } from './_components/visa-add-dialog';
import { VisaEditDialog } from './_components/visa-edit-dialog';
import { VisaDetailDialog } from './_components/visa-detail-dialog';
import { VisaDeleteDialog } from './_components/visa-delete-dialog';
import { VisaReviewDialog } from './_components/visa-review-dialog';
import { VisaRejectDialog } from './_components/visa-reject-dialog';
export default function VisasPage() {
  const searchParams = useSearchParams();
  const statusFromUrl = searchParams.get('status');
  const todoFromUrl = searchParams.get('todo');
  const projectFromUrl = searchParams.get('projectId') || searchParams.get('project_id');
  const targetVisaId = searchParams.get('visa_id') || searchParams.get('visaId');
  const { toast } = useToast();
  const [visas, setVisas] = useState<Visa[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectManagers, setProjectManagers] = useState<ProjectManager[]>([]);
  const [loading, setLoading] = useState(true);
  const [showContent, setShowContent] = useState(false);
  const [stats, setStats] = useState<Stats>(DEFAULT_VISA_STATS);
  const [monthlyData, setMonthlyData] = useState<MonthlyData[]>([]);
  const [activeProjectsWithVisa, setActiveProjectsWithVisa] = useState<ActiveProjectWithVisa[]>([]);
  const [pagination, setPagination] = useState<Pagination>(DEFAULT_VISA_PAGINATION);

  // 筛选条件
  const [searchKeyword, setSearchKeyword] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projectFromUrl || 'all');
  const [selectedStatus, setSelectedStatus] = useState<string>(statusFromUrl || (todoFromUrl === 'mine' ? 'active' : 'all'));
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // 对话框状态
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [currentVisa, setCurrentVisa] = useState<Visa | null>(null);
  const [openedVisaId, setOpenedVisaId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // 附件相关状态
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const [uploading, setUploading] = useState(false);

  // 新增对话框附件状态
  const [addDialogAttachments, setAddDialogAttachments] = useState<File[]>([]);
  const [addDialogUploading, setAddDialogUploading] = useState(false);

  // 审核对话框状态
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [reviewComment, setReviewComment] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  // 表单数据
  const [form, setForm] = useState({
    visa_number: '',
    visa_name: '',
    project_id: '',
    occurrence_date: '',
    visa_quantity: '',
    visa_unit: '',
    visa_amount: '',
    status: '已提交',
    handler: '',
    remark: '',
    project_manager_user_id: '',
  });

  // 点击统计卡片筛选状态
  const handleStatsCardClick = (status: string) => {
    setSelectedStatus(status);
    // 滚动到列表区域
    setTimeout(() => {
      document.getElementById('visa-list-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  // 点击项目卡片筛选项目
  const handleProjectClick = (projectId: number) => {
    setSelectedProjectId(projectId.toString());
    // 滚动到列表区域
    setTimeout(() => {
      document.getElementById('visa-list-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const fetchProjects = async () => {
    try {
      const res = await fetch('/api/projects');
      const data = await res.json();
      setProjects(data.projects || []);
    } catch (error) {
      console.error('获取项目失败:', error);
    }
  };

  const fetchProjectManagers = async (projectId?: string) => {
    try {
      const params = new URLSearchParams();
      if (projectId) params.append('projectId', projectId);
      const res = await fetch(`/api/visas/project-managers${params.toString() ? `?${params.toString()}` : ''}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '获取项目经理失败');
      setProjectManagers(data.managers || []);
    } catch (error) {
      console.error('获取项目经理失败:', error);
      setProjectManagers([]);
    }
  };
  const handleProjectChange = (projectId: string) => {
    const managers = getManagersForProject(projectManagers, projectId);
    const currentManagerStillValid = managers.some((manager) => String(manager.id) === form.project_manager_user_id);
    setForm({
      ...form,
      project_id: projectId,
      project_manager_user_id: currentManagerStillValid ? form.project_manager_user_id : '',
    });
  };

  const fetchVisas = async (page = pagination.page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedProjectId !== 'all') params.append('projectId', selectedProjectId);
      if (selectedStatus !== 'all') params.append('status', selectedStatus);
      if (todoFromUrl) params.append('todo', todoFromUrl);
      if (searchKeyword) params.append('keyword', searchKeyword);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      params.append('page', page.toString());
      params.append('pageSize', pagination.pageSize.toString());

      const res = await fetch(`/api/visas?${params.toString()}`);
      const data = await res.json();

      if (res.ok) {
        setVisas(data.visas || []);
        setPagination(data.pagination || DEFAULT_VISA_PAGINATION);
        setStats(data.stats || DEFAULT_VISA_STATS);
        setMonthlyData(data.monthlyData || []);
        setActiveProjectsWithVisa(data.activeProjectsWithVisa || []);
      } else {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error('获取签证失败:', error);
      toast({
        title: '获取失败',
        description: getErrorMessage(error, '获取签证列表失败'),
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  // 获取附件列表
  const loadAttachments = async (visaId: string) => {
    setLoadingAttachments(true);
    try {
      const res = await fetch(`/api/visas/attachments?visaId=${visaId}`);
      const data = await res.json();
      if (res.ok) {
        setAttachments(data.attachments || []);
      }
    } catch (error) {
      console.error('获取附件失败:', error);
    } finally {
      setLoadingAttachments(false);
    }
  };

  // 处理文件选择上传
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    const visaId = currentVisa?.id;
    if (!visaId) return;
    
    setUploading(true);
    
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        // 图片压缩后再上传
        const uploadFile = await compressImageFile(file, { maxSize: 1600, quality: 0.8 });
        const formData = new FormData();
        formData.append('visaId', String(visaId));
        formData.append('file', uploadFile);
        if (currentVisa?.status === '已提交') {
          formData.append('replace', 'true');
        }
        
        const res = await fetch('/api/visas/attachments/upload', {
          method: 'POST',
          body: formData,
          credentials: 'include',
        });
        
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || '上传失败');
        }
      }
      
      // 重新加载附件
      loadAttachments(String(visaId));
      toast({
        title: currentVisa?.status === '已提交' ? '签字附件已替换' : '上传成功',
        description: currentVisa?.status === '已提交' ? '已保留最新签字附件' : `成功上传 ${files.length} 个附件`,
      });
    } catch (err) {
      console.error(err);
      toast({ title: err instanceof Error ? err.message : '上传失败', variant: 'error' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  // 处理新增对话框文件选择
  const handleAddDialogFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    
    // 验证文件类型和大小
    const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 
                        'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                        'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
    const maxSize = 10 * 1024 * 1024; // 10MB
    
    const validFiles: File[] = [];
    for (const file of files) {
      if (file.size > maxSize) {
        toast({
          title: '文件过大',
          description: `${file.name} 超过 10MB 限制`,
          variant: 'error',
        });
        continue;
      }
      validFiles.push(file);
    }
    
    setAddDialogAttachments(prev => [...prev, ...validFiles]);
    e.target.value = ''; // 清空 input
  };

  // 删除新增对话框中的附件
  const removeAddDialogAttachment = (index: number) => {
    setAddDialogAttachments(prev => prev.filter((_, i) => i !== index));
  };

  // 删除附件
  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!(await confirm({ title: '确定要删除此附件吗？', variant: 'destructive' }))) return;
    
    try {
      const res = await fetch(`/api/visas/attachments/${attachmentId}`, {
        method: 'DELETE',
      });
      
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || '删除失败');
      }
      
      toast({
        title: '删除成功',
        description: '附件已删除',
      });
      
      // 刷新附件列表
      if (currentVisa) {
        loadAttachments(String(currentVisa.id));
      }
    } catch (error) {
      toast({
        title: '删除失败',
        description: getErrorMessage(error, '删除失败'),
        variant: 'error',
      });
    }
  };
  const handleExport = () => {
    // 构建CSV数据
    const csvContent = buildVisaExportCsv(visas);
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `签证数据_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    
    toast({
      title: '导出成功',
      description: `已导出 ${visas.length} 条签证数据`,
    });
  };

  // 重置筛选
  const handleReset = () => {
    setSearchKeyword('');
    setSelectedProjectId('all');
    setSelectedStatus('all');
    setStartDate('');
    setEndDate('');
    fetchVisas(1);
  };

  // 分页
  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      fetchVisas(newPage);
    }
  };

  // 打开新增对话框
  const handleAdd = () => {
    const defaultProjectId = projects[0]?.id.toString() || '';
    const managers = getManagersForProject(projectManagers, defaultProjectId);
    setForm({
      visa_number: generateVisaNumber(),
      visa_name: '',
      project_id: defaultProjectId,
      occurrence_date: new Date().toISOString().split('T')[0],
      visa_quantity: '',
      visa_unit: '',
      visa_amount: '',
      status: '已提交',
      handler: '',
      remark: '',
      project_manager_user_id: managers.length === 1 ? String(managers[0].id) : '',
    });
    setAddDialogOpen(true);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchProjects();
      fetchProjectManagers();
      fetchVisas();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => setShowContent(true), 50);
      return () => clearTimeout(timer);
    }
  }, [loading]);

  // 监听状态筛选变化
  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchVisas(1);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedStatus]);

  // 监听其他筛选条件变化（防抖）
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchVisas(1);
    }, 300); // 300ms 防抖
    return () => clearTimeout(timer);
  }, [searchKeyword, selectedProjectId, startDate, endDate]);

  // 通知入口自动打开签证详情
  useEffect(() => {
    if (!targetVisaId || loading || openedVisaId === targetVisaId) return;

    const openTargetVisa = async () => {
      const listTarget = visas.find(visa => visa.id.toString() === targetVisaId);
      if (listTarget) {
        setCurrentVisa(listTarget);
        setViewDialogOpen(true);
        setOpenedVisaId(targetVisaId);
        await loadAttachments(String(listTarget.id));
        return;
      }

      try {
        const res = await fetch(`/api/visas/${targetVisaId}`, { credentials: 'include' });
        const data = await res.json();
        if (!res.ok || !data.visa) return;

        setCurrentVisa(data.visa);
        setViewDialogOpen(true);
        setOpenedVisaId(targetVisaId);
        await loadAttachments(String(data.visa.id));
      } catch (error) {
        console.error('打开通知签证详情失败:', error);
      }
    };

    void openTargetVisa();
  }, [targetVisaId, loading, openedVisaId, visas]);

  const confirm = useConfirm();
  // 打开编辑对话框
  const handleEdit = (visa: Visa) => {
    setCurrentVisa(visa);
    setForm({
      visa_number: visa.visa_number,
      visa_name: visa.visa_name,
      project_id: visa.project_id.toString(),
      occurrence_date: visa.occurrence_date,
      visa_quantity: visa.visa_quantity || '',
      visa_unit: visa.visa_unit || '',
      visa_amount: visa.visa_amount,
      status: visa.status,
      handler: visa.handler || '',
      remark: visa.remark || '',
      project_manager_user_id: visa.project_manager_user_id ? String(visa.project_manager_user_id) : '',
    });
    setEditDialogOpen(true);
  };

  // 打开查看对话框
  const handleView = async (visa: Visa) => {
    setCurrentVisa(visa);
    setViewDialogOpen(true);
    // 加载附件
    await loadAttachments(String(visa.id));
  };

  // 预览附件
  const handlePreview = (att: Attachment) => {
    window.open(`/api/visas/attachments/${att.id}/download?token=preview`, '_blank');
  };

  // 下载附件
  const handleDownload = (att: Attachment) => {
    window.location.href = `/api/visas/attachments/${att.id}/download?token=download`;
  };

  // 打开删除确认对话框
  const handleDeleteConfirm = (visa: Visa) => {
    setCurrentVisa(visa);
    setDeleteDialogOpen(true);
  };

  // 保存新增
  const handleSaveAdd = async () => {
    if (!form.visa_number || !form.visa_name || !form.project_id || !form.occurrence_date || !form.visa_amount || (form.status !== '草稿' && !form.project_manager_user_id)) {
      toast({
        title: '验证失败',
        description: '请填写所有必填项，并选择项目经理负责人',
        variant: 'error',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/visas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      // 如果有附件，先上传
      const visaId = data.visa?.id || data.id;
      if (addDialogAttachments.length > 0 && visaId) {
        for (const file of addDialogAttachments) {
          const formData = new FormData();
          formData.append('visaId', String(visaId));
          formData.append('file', file);
          
          const uploadRes = await fetch('/api/visas/attachments/upload', {
            method: 'POST',
            body: formData,
            credentials: 'include',
          });
          
          if (!uploadRes.ok) {
            const uploadData = await uploadRes.json();
            console.error('附件上传失败:', uploadData.error);
          }
        }
      }

      toast({
        title: '创建成功',
        description: addDialogAttachments.length > 0 
          ? `签证已创建，${addDialogAttachments.length} 个附件已上传` 
          : '签证已成功创建',
      });
      setAddDialogOpen(false);
      setAddDialogAttachments([]); // 清空附件列表
      fetchVisas(1);
    } catch (error) {
      toast({
        title: '创建失败',
        description: getErrorMessage(error, '创建签证失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // 保存编辑
  const handleSaveEdit = async () => {
    if (!currentVisa || !form.visa_number || !form.visa_name || !form.project_id || !form.occurrence_date || !form.visa_amount || (form.status !== '草稿' && !form.project_manager_user_id)) {
      toast({
        title: '验证失败',
        description: '请填写所有必填项，并选择项目经理负责人',
        variant: 'error',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/visas/${currentVisa.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      toast({
        title: '更新成功',
        description: '签证已成功更新',
      });
      setEditDialogOpen(false);
      fetchVisas(pagination.page);
    } catch (error) {
      toast({
        title: '更新失败',
        description: getErrorMessage(error, '更新签证失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // 删除签证
  const handleDelete = async () => {
    if (!currentVisa) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/visas/${currentVisa.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      toast({
        title: '删除成功',
        description: '签证已成功删除',
      });
      setDeleteDialogOpen(false);
      fetchVisas(pagination.page);
    } catch (error) {
      toast({
        title: '删除失败',
        description: getErrorMessage(error, '删除签证失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // 提交签证
  const handleSubmit = async (visa: Visa) => {
    if (!(await confirm({
      title: `确定要提交签证 "${visa.visa_number}" 吗？`,
      description: '提交后将推送给项目经理办理签字。',
      variant: 'destructive',
    }))) return;
    
    setSaving(true);
    try {
      const res = await fetch(`/api/visas/${visa.id}/submit`, {
        method: 'POST',
        credentials: 'include',
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      
      toast({
        title: '提交成功',
        description: '签证已提交给项目经理办理签字',
      });
      fetchVisas(pagination.page);
    } catch (error) {
      toast({
        title: '提交失败',
        description: getErrorMessage(error, '提交签证失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // 打开流转对话框
  const handleReview = async (visa: Visa) => {
    setCurrentVisa(visa);
    setReviewComment('');
    await loadAttachments(String(visa.id));
    setReviewDialogOpen(true);
  };

  // 推进签证流转
  const handleApprove = async () => {
    if (!currentVisa) return;
    if (currentVisa.status === '已提交' && attachments.length === 0) {
      toast({
        title: '请先上传签字附件',
        description: '甲方工程部签字后，需要上传最新签字附件再确认签字。',
        variant: 'error',
      });
      return;
    }

    const action = currentVisa.status === '已签字' ? 'business_confirmed' : 'signed';
    const successTitle = currentVisa.status === '已签字' ? '已提交预算员确认' : '已确认签字';
    const successDescription = currentVisa.status === '已签字'
      ? '签证已进入预算员确认计入结算环节'
      : '签证已进入甲方商务确认环节';
    
    setSaving(true);
    try {
      const res = await fetch(`/api/visas/${currentVisa.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          action,
          review_comment: reviewComment 
        }),
        credentials: 'include',
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      
      toast({
        title: successTitle,
        description: successDescription,
      });
      setReviewDialogOpen(false);
      fetchVisas(pagination.page);
    } catch (error) {
      toast({
        title: '流转失败',
        description: getErrorMessage(error, '签证流转操作失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // 打开驳回对话框
  const handleReject = () => {
    setRejectReason('');
    setReviewDialogOpen(false);
    setRejectDialogOpen(true);
  };

  // 确认驳回
  const handleConfirmReject = async () => {
    if (!currentVisa || !rejectReason.trim()) {
      toast({
        title: '验证失败',
        description: '请填写驳回原因',
        variant: 'error',
      });
      return;
    }
    
    setSaving(true);
    try {
      const res = await fetch(`/api/visas/${currentVisa.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          action: 'reject',
          reject_reason: rejectReason 
        }),
        credentials: 'include',
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      
      toast({
        title: '已驳回',
        description: '签证已被驳回',
      });
      setRejectDialogOpen(false);
      fetchVisas(pagination.page);
    } catch (error) {
      toast({
        title: '驳回失败',
        description: getErrorMessage(error, '驳回操作失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // 预算员确认签证已计入结算
  const handleSettle = async (visa: Visa) => {
    if (!(await confirm({
      title: `确定甲方商务已将签证 "${visa.visa_number}" 计入结算吗？`,
      description: '确认后流程将完成。',
      variant: 'destructive',
    }))) return;
    
    setSaving(true);
    try {
      const res = await fetch(`/api/visas/${visa.id}/settle`, {
        method: 'POST',
        credentials: 'include',
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      
      toast({
        title: '确认完成',
        description: '签证流程已完成',
      });
      fetchVisas(pagination.page);
    } catch (error) {
      toast({
        title: '确认失败',
        description: getErrorMessage(error, '确认完成操作失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };
  const chartData = buildVisaChartData(monthlyData);
  return (
    <div className="space-y-5">
      <VisaOverview
        showContent={showContent}
        stats={stats}
        selectedStatus={selectedStatus}
        selectedProjectId={selectedProjectId}
        projects={projects}
        onStatusChange={setSelectedStatus}
        onProjectChange={setSelectedProjectId}
        onAdd={handleAdd}
        onExport={handleExport}
        onStatsCardClick={handleStatsCardClick}
        onResetProjectAndStatus={() => { setSelectedProjectId('all'); setSelectedStatus('all'); }}
      />

      <VisaTrendSection
        showContent={showContent}
        activeProjectsWithVisa={activeProjectsWithVisa}
        selectedProjectId={selectedProjectId}
        stats={stats}
        chartData={chartData}
        onProjectClick={handleProjectClick}
        onSelectAllProjects={() => setSelectedProjectId('all')}
      />

      <VisaListSection
        showContent={showContent}
        selectedStatus={selectedStatus}
        selectedProjectId={selectedProjectId}
        projects={projects}
        searchKeyword={searchKeyword}
        startDate={startDate}
        endDate={endDate}
        loading={loading}
        visas={visas}
        pagination={pagination}
        onSearchKeywordChange={setSearchKeyword}
        onProjectChange={setSelectedProjectId}
        onStatusChange={setSelectedStatus}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
        onReset={handleReset}
        onRefresh={() => fetchVisas(pagination.page)}
        onPageChange={handlePageChange}
        onView={handleView}
        onEdit={handleEdit}
        onDelete={handleDeleteConfirm}
        onReview={handleReview}
        onSettle={handleSettle}
      />

      <VisaAddDialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        form={form}
        projects={projects}
        projectManagers={projectManagers}
        saving={saving}
        attachments={addDialogAttachments}
        onChange={setForm}
        onProjectChange={handleProjectChange}
        onFileSelect={handleAddDialogFileSelect}
        onRemoveAttachment={removeAddDialogAttachment}
        onCancel={() => { setAddDialogOpen(false); setAddDialogAttachments([]); }}
        onSave={handleSaveAdd}
      />

      <VisaEditDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        form={form}
        projects={projects}
        projectManagers={projectManagers}
        saving={saving}
        onChange={setForm}
        onProjectChange={handleProjectChange}
        onCancel={() => setEditDialogOpen(false)}
        onSave={handleSaveEdit}
      />

      <VisaDetailDialog
        open={viewDialogOpen}
        onOpenChange={setViewDialogOpen}
        visa={currentVisa}
        attachments={attachments}
        loadingAttachments={loadingAttachments}
        uploading={uploading}
        onFileSelect={handleFileSelect}
        onPreview={handlePreview}
        onDownload={handleDownload}
        onDeleteAttachment={handleDeleteAttachment}
        onEdit={handleEdit}
        onReview={handleReview}
        onSettle={handleSettle}
      />

      <VisaDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        visa={currentVisa}
        saving={saving}
        onConfirm={handleDelete}
      />

      <VisaReviewDialog
        open={reviewDialogOpen}
        onOpenChange={setReviewDialogOpen}
        visa={currentVisa}
        reviewComment={reviewComment}
        saving={saving}
        onReviewCommentChange={setReviewComment}
        onReject={handleReject}
        onApprove={handleApprove}
      />

      <VisaRejectDialog
        open={rejectDialogOpen}
        onOpenChange={setRejectDialogOpen}
        visa={currentVisa}
        rejectReason={rejectReason}
        saving={saving}
        onRejectReasonChange={setRejectReason}
        onCancel={() => setRejectDialogOpen(false)}
        onConfirm={handleConfirmReject}
      />
    </div>
  );
}
