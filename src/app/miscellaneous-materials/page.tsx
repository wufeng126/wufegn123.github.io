'use client';
import { useToast } from '@/hooks/use-toast';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  guessMiscCategory,
  isValidSubcategory,
  type MiscMaterialCategory,
} from '@/lib/misc-material-categories';
import {
  getClientErrorMessage,
  getTodayDate,
  type AssistMode,
  type MaterialStatus,
  type MiscMaterial,
  type MiscMaterialForm,
  type Pagination,
  type RecognitionDraft,
  type SpeechRecognitionConstructor,
  type SpeechRecognitionEventLike,
  type Stats,
} from './_lib/misc-shared';
import { PageHeaderActions } from './_components/page-header-actions';
import { MaterialSummaryCards } from './_components/stats-cards';
import { MaterialFilters } from './_components/material-filters';
import { ProjectAmountStatsCard, CategoryAmountStatsCard } from './_components/material-stats';
import { MaterialListCard } from './_components/material-list';
import { AssistDialog } from './_components/assist-dialog';
import { MaterialFormDialog } from './_components/material-form-dialog';
import { DeleteMaterialDialog } from './_components/delete-material-dialog';
import { ImportDialog } from './_components/import-dialog';

export default function MiscMaterialsPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-64"><div className="text-center" style={{ color: 'var(--color-text-3)' }}>加载中...</div></div>}>
      <MiscMaterialsContent />
    </Suspense>
  );
}

function MiscMaterialsContent() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  
  const [materials, setMaterials] = useState<MiscMaterial[]>([]);
  const [projects, setProjects] = useState<Array<{ id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const [stats, setStats] = useState<Stats>({
    totalCount: 0,
    totalAmount: 0,
    reviewedCount: 0,
    reviewedAmount: 0,
    draftCount: 0,
    draftAmount: 0,
    voidedCount: 0,
    voidedAmount: 0,
    projectStats: {},
    categoryStats: {},
    subcategoryStats: {},
  });
  
  // 筛选条件
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [materialName, setMaterialName] = useState('');
  const [specification, setSpecification] = useState('');
  const [purchaser, setPurchaser] = useState('');
  const [status, setStatus] = useState<'all' | MaterialStatus>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('all');
  // 分类统计卡下钻展开的一级分类
  const [expandedStatCategory, setExpandedStatCategory] = useState<string | null>(null);
  // 看板统计（不随分类/子类/状态筛选变化，保证下钻面板数据完整）
  const [boardStats, setBoardStats] = useState<{
    categoryStats?: Record<string, { count: number; amount: number }>;
    subcategoryStats?: Record<string, { count: number; amount: number }>;
  }>({});
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  // 对话框状态
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [assistDialogOpen, setAssistDialogOpen] = useState(false);
  const [currentMaterial, setCurrentMaterial] = useState<MiscMaterial | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);
  const [recognizing, setRecognizing] = useState(false);
  const [aiClassifying, setAiClassifying] = useState(false);
  const [listening, setListening] = useState(false);
  
  // 导入相关
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{success: number; failed: number; errors: string[]} | null>(null);

  // 智能录入
  const [assistMode, setAssistMode] = useState<AssistMode>('image');
  const [assistFile, setAssistFile] = useState<File | null>(null);
  const [assistText, setAssistText] = useState('');
  const [assistRawText, setAssistRawText] = useState('');
  const [assistWarnings, setAssistWarnings] = useState<string[]>([]);
  
  // 表单
  const [form, setForm] = useState<MiscMaterialForm>({
    project_id: '',
    material_name: '',
    category: '' as MiscMaterialCategory | '',
    subcategory: '',
    specification: '',
    unit: '',
    quantity: '',
    unit_price: '',
    purchase_date: getTodayDate(),
    supplier: '',
    remark: '',
  });

  useEffect(() => {
    // 从URL获取项目ID
    queueMicrotask(() => {
    const projectIdParam = searchParams.get('projectId');
    if (projectIdParam) {
      setSelectedProjectId(projectIdParam);
    }
    
    fetchProjects();
    fetchMaterials();
    fetchStats();
    fetchBoardStats();
    });
  }, [searchParams]);

  // 任意筛选条件变化（含项目、日期、分类/子类、状态、名称/规格/采购人）统一自动查询，
  // 明细 + 顶部金额卡片(stats) + 分类看板(boardStats) 同源同步刷新，保证"未筛选/筛选后"各卡片口径一致。
  // 首次挂载由上方 searchParams effect 负责加载，这里跳过避免重复请求。
  const isFirstFilterRun = useRef(true);
  useEffect(() => {
    if (isFirstFilterRun.current) {
      isFirstFilterRun.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchMaterials(1);
      fetchStats();
      fetchBoardStats();
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedProjectId,
    startDate,
    endDate,
    selectedCategory,
    selectedSubcategory,
    status,
    materialName,
    specification,
    purchaser,
  ]);

  const buildFilterParams = (includePaging = false, page = 1) => {
    const params = new URLSearchParams();
    if (includePaging) {
      params.append('page', page.toString());
      params.append('pageSize', pagination.pageSize.toString());
    }
    if (selectedProjectId !== 'all') params.append('projectId', selectedProjectId);
    if (materialName.trim()) params.append('materialName', materialName.trim());
    if (specification.trim()) params.append('specification', specification.trim());
    if (purchaser.trim()) params.append('purchaser', purchaser.trim());
    if (status !== 'all') params.append('status', status);
    if (selectedCategory !== 'all') params.append('category', selectedCategory);
    if (selectedCategory !== 'all' && selectedSubcategory !== 'all') params.append('subcategory', selectedSubcategory);
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    return params;
  };

  // 获取项目列表
  async function fetchProjects() {
    try {
      const response = await fetch('/api/projects?includeWarehouse=1');
      const data = await response.json();
      setProjects(data.projects || []);
    } catch (error) {
      console.error('获取项目列表失败:', error);
    }
  };

  // 获取材料列表
  async function fetchMaterials(page: number = pagination.page) {
    try {
      setLoading(true);
      const params = buildFilterParams(true, page);
      
      const response = await fetch(`/api/miscellaneous-materials?${params}`);
      const data = await response.json();
      
      if (data.materials) {
        setMaterials(data.materials);
        setPagination(data.pagination || { page: 1, pageSize: 20, total: 0, totalPages: 0 });
      }
      if (data.stats) {
        setStats(data.stats);
      }
    } catch (error) {
      console.error('获取材料列表失败:', error);
      toast({
        title: '获取失败',
        description: '无法获取材料列表',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  // 获取统计数据
  async function fetchStats() {
    try {
      const params = buildFilterParams();
      
      const response = await fetch(`/api/miscellaneous-materials?${params}`);
      const data = await response.json();
      if (data.stats) {
        setStats(data.stats);
      }
    } catch (error) {
      console.error('获取统计数据失败:', error);
    }
  };

  // 获取看板统计（仅项目+日期范围，不随分类/子类/状态筛选变化）
  async function fetchBoardStats() {
    try {
      const params = new URLSearchParams();
      params.append('page', '1');
      params.append('pageSize', '1');
      if (selectedProjectId !== 'all') params.append('projectId', selectedProjectId);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      const response = await fetch(`/api/miscellaneous-materials?${params}`);
      const data = await response.json();
      if (data.stats) {
        setBoardStats({
          categoryStats: data.stats.categoryStats || {},
          subcategoryStats: data.stats.subcategoryStats || {},
        });
      }
    } catch (error) {
      console.error('获取看板统计失败:', error);
    }
  };

  // 重置表单
  const resetForm = () => {
    setForm({
      project_id: '',
      material_name: '',
      category: '',
      subcategory: '',
      specification: '',
      unit: '',
      quantity: '',
      unit_price: '',
      purchase_date: getTodayDate(),
      supplier: '',
      remark: '',
    });
  }

  const resetAssist = (mode: AssistMode) => {
    setAssistMode(mode);
    setAssistFile(null);
    setAssistText('');
    setAssistRawText('');
    setAssistWarnings([]);
  };

  const openAssistDialog = (mode: AssistMode) => {
    resetAssist(mode);
    setAssistDialogOpen(true);
  };

  const applyRecognitionDraft = (draft: RecognitionDraft) => {
    const guessed = guessMiscCategory(draft.material_name || '');
    const category = (draft.category as MiscMaterialCategory) || guessed.category;
    const subcategory =
      draft.subcategory && isValidSubcategory(category, draft.subcategory)
        ? draft.subcategory
        : (draft.category ? null : guessed.subcategory) || '';
    setForm({
      project_id: draft.project_id || (selectedProjectId !== 'all' ? selectedProjectId : ''),
      material_name: draft.material_name || '',
      category,
      subcategory: subcategory || '',
      specification: draft.specification || '',
      unit: draft.unit || '',
      quantity: draft.quantity || '',
      unit_price: draft.unit_price || '',
      purchase_date: draft.purchase_date || getTodayDate(),
      supplier: draft.supplier || '',
      remark: draft.remark || assistRawText || '',
    });
    setAssistDialogOpen(false);
    setAddDialogOpen(true);
  };

  const handleAiClassify = async () => {
    const name = form.material_name.trim();
    if (!name) {
      toast({ title: '请先输入材料名称', variant: 'error' });
      return;
    }
    try {
      setAiClassifying(true);
      const response = await fetch('/api/ai/classify-material', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const json = await response.json();
      if (!response.ok || !json.category) {
        throw new Error(json.error || '识别失败');
      }
      setForm(prev => ({
        ...prev,
        category: json.category as MiscMaterialCategory,
        subcategory: json.subcategory && isValidSubcategory(json.category, json.subcategory) ? json.subcategory : '',
      }));
      toast({
        title: `已识别为「${json.category}${json.subcategory ? `/${json.subcategory}` : ''}」`,
        description: json.source === 'ai' ? '由 AI 判断，保存前可手动调整' : '按名称关键词匹配，保存前可手动调整',
      });
    } catch (error: unknown) {
      toast({ title: '分类识别失败', description: getClientErrorMessage(error, '请手动选择分类'), variant: 'error' });
    } finally {
      setAiClassifying(false);
    }
  };

  const handleRecognizeMaterial = async () => {
    if (assistMode === 'image' && !assistFile) {
      toast({ title: '请选择照片', description: '请先拍照或上传材料票据照片', variant: 'error' });
      return;
    }
    if (assistMode === 'voice' && !assistFile && !assistText.trim()) {
      toast({ title: '请先录入语音', description: '可点击开始语音输入，或直接输入文字', variant: 'error' });
      return;
    }
    if (assistMode === 'text' && !assistText.trim()) {
      toast({ title: '请输入内容', description: '请先输入需要提炼的材料信息', variant: 'error' });
      return;
    }

    try {
      setRecognizing(true);
      setAssistWarnings([]);

      const formData = new FormData();
      formData.append('mode', assistMode);
      if (assistText.trim()) formData.append('text', assistText.trim());
      if (assistFile) formData.append('file', assistFile);

      const response = await fetch('/api/miscellaneous-materials/recognize', {
        method: 'POST',
        body: formData,
      });
      const json = await response.json();
      if (!response.ok || json.success === false) {
        throw new Error(json.error || '识别失败');
      }

      const data = json.data || {};
      const drafts: RecognitionDraft[] = Array.isArray(data.drafts) ? data.drafts : [];
      setAssistRawText(data.rawText || '');
      setAssistWarnings(Array.isArray(data.warnings) ? data.warnings : []);

      if (drafts.length === 0) {
        toast({ title: '未提炼出材料记录', description: '请调整文字后重试，或手动新增材料', variant: 'error' });
        return;
      }

      applyRecognitionDraft(drafts[0]);
      toast({
        title: '已生成材料草稿',
        description: drafts.length > 1 ? `识别到 ${drafts.length} 条，已填入第 1 条，请核对后保存` : '请核对项目、数量、单价后保存',
      });
    } catch (error: unknown) {
      toast({
        title: '识别失败',
        description: getClientErrorMessage(error, '请稍后重试，或手动录入'),
        variant: 'error',
      });
    } finally {
      setRecognizing(false);
    }
  };

  const startVoiceInput = () => {
    const recognitionWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRecognitionImpl = recognitionWindow.SpeechRecognition || recognitionWindow.webkitSpeechRecognition;
    if (!SpeechRecognitionImpl) {
      toast({
        title: '当前浏览器不支持语音输入',
        description: '可以手动输入语音内容，系统仍会自动提炼材料信息',
        variant: 'error',
      });
      return;
    }

    const recognition = new SpeechRecognitionImpl();
    recognition.lang = 'zh-CN';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      toast({ title: '语音识别失败', description: '请重新录入或手动输入文字', variant: 'error' });
    };
    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      const transcript = Array.from(event.results || [])
        .map(result => result?.[0]?.transcript || '')
        .join('');
      setAssistText(prev => [prev, transcript].filter(Boolean).join('\n'));
    };
    recognition.start();
  };

  // 新增材料
  const handleAdd = async () => {
    if (!form.project_id || !form.material_name || !form.quantity || !form.unit_price) {
      toast({
        title: '请填写必填项',
        description: '项目、材料名称、数量、单价为必填项',
        variant: 'error',
      });
      return;
    }
    
    try {
      setSaving(true);
      const response = await fetch('/api/miscellaneous-materials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: parseInt(form.project_id),
          material_name: form.material_name,
          category: form.category || guessMiscCategory(form.material_name).category,
          subcategory:
            form.category && form.subcategory && isValidSubcategory(form.category, form.subcategory)
              ? form.subcategory
              : null,
          specification: form.specification || null,
          unit: form.unit || null,
          quantity: parseFloat(form.quantity),
          unit_price: parseFloat(form.unit_price),
          purchase_date: form.purchase_date,
          supplier: form.supplier || null,
          remark: form.remark || null,
        }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        toast({
          title: '添加成功',
          description: '材料记录已添加',
        });
        setAddDialogOpen(false);
        resetForm();
        fetchMaterials();
        fetchStats();
        fetchBoardStats();
      } else {
        toast({
          title: '添加失败',
          description: data.error || '未知错误',
          variant: 'error',
        });
      }
    } catch (error: unknown) {
      toast({
        title: '添加失败',
        description: getClientErrorMessage(error, '操作失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // 编辑材料
  const handleEdit = async () => {
    if (!currentMaterial) return;
    
    if (!form.project_id || !form.material_name || !form.quantity || !form.unit_price) {
      toast({
        title: '请填写必填项',
        description: '项目、材料名称、数量、单价为必填项',
        variant: 'error',
      });
      return;
    }
    
    try {
      setSaving(true);
      const response = await fetch('/api/miscellaneous-materials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentMaterial.id,
          project_id: parseInt(form.project_id),
          material_name: form.material_name,
          category: form.category || currentMaterial.category || guessMiscCategory(form.material_name).category,
          subcategory:
            form.category && form.subcategory && isValidSubcategory(form.category, form.subcategory)
              ? form.subcategory
              : null,
          specification: form.specification || null,
          unit: form.unit || null,
          quantity: parseFloat(form.quantity),
          unit_price: parseFloat(form.unit_price),
          purchase_date: form.purchase_date,
          supplier: form.supplier || null,
          remark: form.remark || null,
        }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        toast({
          title: '修改成功',
          description: '材料记录已更新',
        });
        setEditDialogOpen(false);
        setCurrentMaterial(null);
        resetForm();
        fetchMaterials();
        fetchStats();
        fetchBoardStats();
      } else {
        toast({
          title: '修改失败',
          description: data.error || '未知错误',
          variant: 'error',
        });
      }
    } catch (error: unknown) {
      toast({
        title: '修改失败',
        description: getClientErrorMessage(error, '操作失败'),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (material: MiscMaterial, nextStatus: MaterialStatus) => {
    if (material.status === 'voided') {
      toast({ title: '记录已作废', description: '已作废记录不可再次变更', variant: 'error' });
      return;
    }

    try {
      setStatusUpdatingId(material.id);
      const response = await fetch('/api/miscellaneous-materials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: material.id, status: nextStatus }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || '状态更新失败');
      }

      toast({
        title: nextStatus === 'reviewed' ? '审核成功' : nextStatus === 'draft' ? '已反审核' : '已作废',
        description: nextStatus === 'reviewed'
          ? '该记录已纳入成本中心和经营月报'
          : nextStatus === 'draft'
            ? '记录已退回草稿，可重新核对后审核'
            : '记录已保留留痕，不再计入正式统计',
      });
      await fetchMaterials(pagination.page);
      await fetchStats();
      await fetchBoardStats();
    } catch (error: unknown) {
      toast({
        title: '状态更新失败',
        description: getClientErrorMessage(error, '请稍后重试'),
        variant: 'error',
      });
    } finally {
      setStatusUpdatingId(null);
    }
  };

  // 删除材料
  const handleDelete = async () => {
    if (!currentMaterial) return;
    
    try {
      const response = await fetch(`/api/miscellaneous-materials?id=${currentMaterial.id}`, {
        method: 'DELETE',
      });
      
      const data = await response.json();
      
      if (response.ok) {
        toast({
          title: '删除成功',
          description: '材料记录已删除',
        });
        setDeleteDialogOpen(false);
        setCurrentMaterial(null);
        fetchMaterials();
        fetchStats();
        fetchBoardStats();
      } else {
        toast({
          title: '删除失败',
          description: data.error || '未知错误',
          variant: 'error',
        });
      }
    } catch (error: unknown) {
      toast({
        title: '删除失败',
        description: getClientErrorMessage(error, '操作失败'),
        variant: 'error',
      });
    }
  };

  // 导出台账
  const handleExport = async () => {
    try {
      const params = buildFilterParams();
      
      const response = await fetch(`/api/miscellaneous-materials/export?${params}`);
      
      if (!response.ok) {
        throw new Error('导出失败');
      }
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `零星材料统计_${getTodayDate()}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      toast({
        title: '导出成功',
        description: '文件已下载',
      });
    } catch (error: unknown) {
      toast({
        title: '导出失败',
        description: getClientErrorMessage(error, '操作失败'),
        variant: 'error',
      });
    }
  };

  // 导入Excel
  const handleImport = async () => {
    if (!importFile) {
      toast({
        title: '请选择文件',
        description: '请先选择要导入的Excel文件',
        variant: 'error',
      });
      return;
    }
    
    try {
      setImporting(true);
      setImportResult(null);
      
      const formData = new FormData();
      formData.append('file', importFile);
      
      const response = await fetch('/api/miscellaneous-materials/import', {
        method: 'POST',
        body: formData,
      });
      
      const data = await response.json();
      
      if (response.ok) {
        const importedCount = data.count || 0;
        const importErrors = data.errors || [];
        setImportResult({
          success: importedCount,
          failed: importErrors.length,
          errors: importErrors,
        });
        
        if (importedCount > 0) {
          fetchMaterials();
          fetchStats();
        }
      } else {
        toast({
          title: '导入失败',
          description: data.error || '未知错误',
          variant: 'error',
        });
      }
    } catch (error: unknown) {
      toast({
        title: '导入失败',
        description: getClientErrorMessage(error, '操作失败'),
        variant: 'error',
      });
    } finally {
      setImporting(false);
    }
  };

  // 打开编辑对话框
  const openEditDialog = (material: MiscMaterial) => {
    if (material.status === 'voided') {
      toast({ title: '记录已作废', description: '已作废记录不可编辑', variant: 'error' });
      return;
    }
    // 免审核策略：草稿/已审核均可直接修改（已作废除外）
    setCurrentMaterial(material);
    const editCategory = (material.category as MiscMaterialCategory) || guessMiscCategory(material.material_name).category;
    setForm({
      project_id: material.project_id.toString(),
      material_name: material.material_name,
      category: editCategory,
      subcategory:
        material.subcategory && isValidSubcategory(editCategory, material.subcategory)
          ? material.subcategory
          : '',
      specification: material.specification || '',
      unit: material.unit || '',
      quantity: material.quantity,
      unit_price: material.unit_price,
      purchase_date: material.purchase_date,
      supplier: material.supplier || '',
      remark: material.remark || '',
    });
    setEditDialogOpen(true);
  };

  return (
    <div className="space-y-5 p-3 sm:p-4 md:p-6" style={{ backgroundColor: 'var(--color-muted)', minHeight: 'calc(100vh - 64px)' }}>
      <PageHeaderActions
        onOpenAssist={openAssistDialog}
        onOpenImport={() => setImportDialogOpen(true)}
        onExport={handleExport}
        onAdd={() => {
          resetForm();
          setAddDialogOpen(true);
        }}
      />

      <MaterialSummaryCards stats={stats} />

      <MaterialFilters
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectedProjectIdChange={setSelectedProjectId}
        materialName={materialName}
        onMaterialNameChange={setMaterialName}
        specification={specification}
        onSpecificationChange={setSpecification}
        purchaser={purchaser}
        onPurchaserChange={setPurchaser}
        status={status}
        onStatusChange={setStatus}
        selectedCategory={selectedCategory}
        onCategoryChange={(v) => {
          setSelectedCategory(v);
          setSelectedSubcategory('all');
        }}
        selectedSubcategory={selectedSubcategory}
        onSubcategoryChange={setSelectedSubcategory}
        startDate={startDate}
        onStartDateChange={setStartDate}
        endDate={endDate}
        onEndDateChange={setEndDate}
        onSearch={() => {
          fetchMaterials(1);
          fetchStats();
          fetchBoardStats();
        }}
        onReset={() => {
          setSelectedProjectId('all');
          setMaterialName('');
          setSpecification('');
          setPurchaser('');
          setStatus('all');
          setSelectedCategory('all');
          setSelectedSubcategory('all');
          setExpandedStatCategory(null);
          setStartDate('');
          setEndDate('');
        }}
      />

      <ProjectAmountStatsCard stats={stats} />

      <CategoryAmountStatsCard
        boardStats={boardStats}
        selectedCategory={selectedCategory}
        selectedSubcategory={selectedSubcategory}
        expandedStatCategory={expandedStatCategory}
        onExpandedStatCategoryChange={setExpandedStatCategory}
        onSelectCategory={(cat) => {
          setSelectedCategory(cat);
          setSelectedSubcategory('all');
        }}
        onSelectSubcategory={(cat, subcategory) => {
          setSelectedCategory(cat);
          setSelectedSubcategory(subcategory);
        }}
      />

      <MaterialListCard
        materials={materials}
        loading={loading}
        pagination={pagination}
        statusUpdatingId={statusUpdatingId}
        onPageChange={(page) => {
          void fetchMaterials(page);
        }}
        onStatusChange={handleStatusChange}
        onEdit={openEditDialog}
        onDelete={(material) => {
          setCurrentMaterial(material);
          setDeleteDialogOpen(true);
        }}
      />

      <AssistDialog
        open={assistDialogOpen}
        onOpenChange={setAssistDialogOpen}
        assistMode={assistMode}
        onModeChange={resetAssist}
        onAssistFileChange={setAssistFile}
        assistText={assistText}
        onAssistTextChange={setAssistText}
        assistRawText={assistRawText}
        assistWarnings={assistWarnings}
        recognizing={recognizing}
        listening={listening}
        onStartVoiceInput={startVoiceInput}
        onRecognize={handleRecognizeMaterial}
      />

      {/* 新增对话框 */}
      <MaterialFormDialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        title="新增零星材料"
        projects={projects}
        form={form}
        setForm={setForm}
        saving={saving}
        aiClassifying={aiClassifying}
        onAiClassify={handleAiClassify}
        onSave={handleAdd}
      />

      {/* 编辑对话框 */}
      <MaterialFormDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        title="编辑零星材料"
        projects={projects}
        form={form}
        setForm={setForm}
        saving={saving}
        aiClassifying={aiClassifying}
        onAiClassify={handleAiClassify}
        onSave={handleEdit}
      />

      {/* 删除确认对话框 */}
      <DeleteMaterialDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        materialName={currentMaterial?.material_name}
        onConfirm={handleDelete}
      />

      {/* 导入对话框 */}
      <ImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        importFile={importFile}
        onFileChange={(file) => {
          setImportFile(file);
          setImportResult(null);
        }}
        importResult={importResult}
        importing={importing}
        onImport={handleImport}
      />
    </div>
  );
}
