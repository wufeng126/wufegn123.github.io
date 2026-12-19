'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Download, Plus, Trash2, FileText, Pencil } from 'lucide-react';
import { useConfirm } from '@/hooks/use-confirm';
import { usePermission } from '@/contexts/permission-context';
import { authFetch } from '@/lib/auth-client';
import {
  SUPPLIER_PAYMENT_TYPES,
  getSupplierPaymentTypeLabel as getPaymentTypeLabel,
  normalizeSupplierPaymentType,
} from '@/lib/supplier-payment-types';

interface Supplier {
  id: number;
  name: string;
  type?: string;
}

interface Project {
  id: number;
  name: string;
}

interface Contract {
  id: number;
  contract_name: string;
  contract_no?: string;
  supplier_id: number;
  supplier_name?: string;
  project_id?: number | null;
  project_name?: string;
}

interface SettlementOption {
  id: number;
  contract_id: number;
  settlement_no: string;
  settlement_type?: string;
  payable_amount?: number;
  settlement_amount?: number;
  status?: string;
}

interface Payment {
  id: number;
  payment_no?: string;
  supplier_id?: number;
  supplier_name?: string;
  project_id?: number | null;
  project_name?: string;
  contract_id: number;
  contract_name?: string;
  payment_amount: number;
  payment_date?: string;
  payment_type?: string;
  payment_method?: string;
  status?: string;
  remark?: string;
  contract?: Contract;
  settlement_id?: number | null;
  settlement?: SettlementOption | null;
}

const PAYMENT_METHODS = [
  { value: '银行转账', label: '银行转账' },
  { value: '现金', label: '现金' },
  { value: '支票', label: '支票' },
  { value: '商业汇票', label: '商业汇票' },
];

const formatCurrency = (value: number | string | null | undefined) => {
  const num = Number(value || 0);
  return `¥${num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

// L8 修复：金额加 Number.isFinite 兜底，避免异常值显示"NaN万"
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const formatWan = (value: number | string | null | undefined) => {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (num == null || !Number.isFinite(num)) return '-';
  return `${(num / 10000).toFixed(1)}万`;
};

const formatDate = (value?: string | null) => {
  if (!value) return '-';
  return value.split('T')[0];
};

const getStatusLabel = (value?: string | null) => {
  if (!value || value === 'completed') return '有效';
  if (value === 'voided') return '已作废';
  return value;
};

const isEffectivePayment = (payment: Payment) => {
  const status = String(payment.status || '').trim().toLowerCase();
  return status !== 'voided' && status !== '作废' && status !== 'pending' && status !== '待确认';
};

const getSettlementStatusLabel = (status?: string | null) => {
  if (status === 'reviewed') return '已审核';
  if (status === 'voided') return '已作废';
  return '未审核';
};

const isReviewedSettlement = (status?: string | null) => {
  const value = String(status || '').trim();
  if (!value) return false;
  if (value === 'voided') return false;
  return (
    value === 'reviewed' ||
    value === 'approved' ||
    value === 'complete' ||
    value === 'completed' ||
    value === 'paid' ||
    value === '已提交' ||
    value === '已审核' ||
    value === '已结算'
  );
};
const isVoidedSettlement = (status?: string | null) => status === 'voided';

const csvCell = (value: string | number | null | undefined) => {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
};

export default function PaymentsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { hasAnyPermission, isLoading: permissionLoading } = usePermission();
  const canCreatePayment = hasAnyPermission(['supplier_payments:create', 'supplier_payments:edit']);
  const canDeletePayment = hasAnyPermission(['supplier_payments:delete', 'supplier_payments:edit']);
  const canEditPayment = hasAnyPermission(['supplier_payments:edit', 'supplier_payments:create']);
  const newPaymentQueryAppliedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [contractsLoaded, setContractsLoaded] = useState(false);
  const [settlements, setSettlements] = useState<SettlementOption[]>([]);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);

  const [filterProject, setFilterProject] = useState<string>(() => searchParams.get('project_id') || 'all');
  const [filterSupplier, setFilterSupplier] = useState<string>(() => searchParams.get('supplier_id') || 'all');
  const [filterContract, setFilterContract] = useState<string>(() => searchParams.get('contract_id') || 'all');
  const [filterSettlement, setFilterSettlement] = useState<string>(() => searchParams.get('settlement_id') || 'all');
  const [filterType, setFilterType] = useState<string>('all');
  // 时间快捷筛选：all / month（本月）/ quarter（近3个月）/ year（今年）
  const [filterPeriod, setFilterPeriod] = useState<'all' | 'month' | 'quarter' | 'year'>('all');
  const [searchKeyword, setSearchKeyword] = useState('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    supplier_id: '',
    contract_id: '',
    settlement_ids: [] as string[],
    amount: '',
    payment_date: localToday(),
    payment_type: 'progress',
    payment_method: '银行转账',
    remark: '',
  });

  const projectNameById = useMemo(() => {
    return new Map(projects.map((project) => [Number(project.id), project.name]));
  }, [projects]);

  const getProjectName = useCallback((payment: Payment) => {
    const projectId = payment.project_id || payment.contract?.project_id;
    if (!projectId) return '-';
    return payment.project_name || payment.contract?.project_name || projectNameById.get(Number(projectId)) || '-';
  }, [projectNameById]);

  const getContractName = (payment: Payment) => {
    return payment.contract?.contract_name || payment.contract_name || '-';
  };

  const availableContracts = useMemo(() => {
    return contracts.filter((contract) => {
      if (filterProject !== 'all' && Number(contract.project_id) !== Number(filterProject)) return false;
      if (filterSupplier !== 'all' && Number(contract.supplier_id) !== Number(filterSupplier)) return false;
      return true;
    });
  }, [contracts, filterProject, filterSupplier]);

  const availableFilterSettlements = useMemo(() => {
    return settlements.filter((settlement) => {
      if (filterContract !== 'all' && Number(settlement.contract_id) !== Number(filterContract)) return false;
      if (filterContract === 'all') {
        const contract = contracts.find((item) => Number(item.id) === Number(settlement.contract_id));
        if (filterProject !== 'all' && Number(contract?.project_id) !== Number(filterProject)) return false;
        if (filterSupplier !== 'all' && Number(contract?.supplier_id) !== Number(filterSupplier)) return false;
      }
      return true;
    });
  }, [contracts, filterContract, filterProject, filterSupplier, settlements]);

  const formContracts = useMemo(() => {
    return contracts.filter((contract) => {
      if (formData.supplier_id && Number(contract.supplier_id) !== Number(formData.supplier_id)) return false;
      return true;
    });
  }, [contracts, formData.supplier_id]);

  const formSettlements = useMemo(() => {
    if (!formData.contract_id) return [];
    return settlements.filter((settlement) => Number(settlement.contract_id) === Number(formData.contract_id));
  }, [settlements, formData.contract_id]);

  const selectedFormSettlements = useMemo(() => {
    const selectedIds = new Set(formData.settlement_ids.map((id) => Number(id)));
    return formSettlements.filter((settlement) => selectedIds.has(Number(settlement.id)));
  }, [formData.settlement_ids, formSettlements]);

  const getSettlementPaidAmount = useCallback((settlementId: number) => {
    return payments
      .filter((payment) => Number(payment.settlement_id) === Number(settlementId) && isEffectivePayment(payment))
      .reduce((sum, payment) => sum + Number(payment.payment_amount || 0), 0);
  }, [payments]);

  const getSettlementRemainingAmount = useCallback((settlement: SettlementOption) => {
    return Math.max(0, Number(settlement.payable_amount || 0) - getSettlementPaidAmount(Number(settlement.id)));
  }, [getSettlementPaidAmount]);

  const selectedFormSettlementPaid = useMemo(() => {
    return selectedFormSettlements.reduce((sum, settlement) => sum + getSettlementPaidAmount(Number(settlement.id)), 0);
  }, [getSettlementPaidAmount, selectedFormSettlements]);

  const selectedFormSettlementPayable = useMemo(() => {
    return selectedFormSettlements.reduce((sum, settlement) => sum + Number(settlement.payable_amount || 0), 0);
  }, [selectedFormSettlements]);

  const selectedFormSettlementRemaining = useMemo(() => {
    return selectedFormSettlements.reduce((sum, settlement) => sum + getSettlementRemainingAmount(settlement), 0);
  }, [getSettlementRemainingAmount, selectedFormSettlements]);

  const fetchProjects = useCallback(async () => {
    try {
      const res = await authFetch('/api/projects');
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects || []);
      }
    } catch (error) {
      console.error(error);
    }
  }, []);

  const fetchSuppliers = useCallback(async () => {
    try {
      const res = await authFetch('/api/suppliers');
      if (res.ok) {
        const data = await res.json();
        setSuppliers(data.suppliers || []);
      }
    } catch (error) {
      console.error(error);
    }
  }, []);

  const fetchContracts = useCallback(async () => {
    setContractsLoaded(false);
    try {
      const res = await authFetch('/api/supplier-contracts');
      if (res.ok) {
        const data = await res.json();
        setContracts(data.contracts || []);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setContractsLoaded(true);
    }
  }, []);

  const fetchSettlements = useCallback(async () => {
    try {
      const res = await authFetch('/api/supplier-contracts/settlements');
      if (res.ok) {
        const data = await res.json();
        setSettlements(data.settlements || []);
      }
    } catch (error) {
      console.error(error);
    }
  }, []);

  // 请求序号：快速切换筛选时丢弃过期响应，避免旧数据覆盖新结果
  const requestSeqRef = useRef(0);
  const fetchPayments = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (filterProject !== 'all') params.set('project_id', filterProject);
      if (filterSupplier !== 'all') params.set('supplier_id', filterSupplier);
      if (filterContract !== 'all') params.set('contract_id', filterContract);
      if (filterSettlement !== 'all') params.set('settlement_id', filterSettlement);
      const res = await authFetch(`/api/supplier-contracts/payments?${params}`);
      if (!res.ok) {
        throw new Error(`付款数据加载失败（${res.status}）`);
      }
      const data = await res.json();
      if (seq !== requestSeqRef.current) return;
      setPayments(data.payments || []);
    } catch (error) {
      if (seq !== requestSeqRef.current) return;
      console.error(error);
      setLoadError(error instanceof Error ? error.message : '付款数据加载失败，请重试');
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [filterProject, filterSupplier, filterContract, filterSettlement]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchProjects();
    fetchSuppliers();
    fetchContracts();
    fetchSettlements();
  }, [fetchProjects, fetchSuppliers, fetchContracts, fetchSettlements]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchPayments();
  }, [fetchPayments]);

  useEffect(() => {
    const targetPaymentId = searchParams.get('payment_id');
    if (!targetPaymentId || selectedPayment) return;
    const target = payments.find((payment) => Number(payment.id) === Number(targetPaymentId));
    if (target) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedPayment(target);
    }
  }, [payments, searchParams, selectedPayment]);

  useEffect(() => {
    if (newPaymentQueryAppliedRef.current || searchParams.get('new') !== '1') return;
    const contractId = searchParams.get('contract_id');
    const supplierId = searchParams.get('supplier_id');
    if (!contractId && !supplierId) return;
    if (permissionLoading) return;
    if (!canCreatePayment) {
      newPaymentQueryAppliedRef.current = true;
      toast.error('当前账号没有新增付款权限，请联系管理员开通供应商付款新增权限');
      return;
    }
    if (!contractsLoaded) return;

    const settlementId = searchParams.get('settlement_id') || '';
    const settlement = settlementId
      ? settlements.find((item) => Number(item.id) === Number(settlementId))
      : null;
    const contractFromParam = contractId ? contracts.find((item) => Number(item.id) === Number(contractId)) : null;
    const contractFromSettlement = settlement
      ? contracts.find((item) => Number(item.id) === Number(settlement.contract_id))
      : null;
    const supplierContracts = supplierId
      ? contracts.filter((item) => Number(item.supplier_id) === Number(supplierId))
      : [];
    const autoSelectedContract = contractFromParam || contractFromSettlement || (supplierContracts.length === 1 ? supplierContracts[0] : null);

    if (contractId && !contractFromParam) {
      toast.error('未找到对应合同，请重新选择本次付款合同');
    } else if (supplierId && !autoSelectedContract) {
      if (supplierContracts.length > 1) {
        toast.info('该供应商有多个合同，请选择本次付款对应合同');
      } else {
        toast.error('该供应商暂无合同，请先维护合同后再新增付款');
      }
    }

    newPaymentQueryAppliedRef.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFormData({
      supplier_id: autoSelectedContract ? String(autoSelectedContract.supplier_id) : String(supplierId || ''),
      contract_id: autoSelectedContract ? String(autoSelectedContract.id) : '',
      settlement_ids: settlement && isReviewedSettlement(settlement.status) && !isVoidedSettlement(settlement.status)
        ? [String(settlement.id)]
        : [],
      amount: '',
      payment_date: localToday(),
      payment_type: normalizeSupplierPaymentType(settlement?.settlement_type),
      payment_method: '银行转账',
      remark: settlement?.settlement_no ? `关联结算单：${settlement.settlement_no}` : '',
    });
    setDialogOpen(true);
  }, [canCreatePayment, contracts, contractsLoaded, permissionLoading, searchParams, settlements]);

  const confirm = useConfirm();

  const filteredData = useMemo(() => {
    return payments.filter((payment) => {
      if (filterType !== 'all' && payment.payment_type !== filterType) return false;
      if (filterPeriod !== 'all') {
        const date = formatDate(payment.payment_date);
        const now = new Date();
        if (filterPeriod === 'month') {
          if (!date.startsWith(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`)) return false;
        } else if (filterPeriod === 'quarter') {
          const start = new Date(now);
          start.setMonth(start.getMonth() - 2);
          start.setDate(1);
          if (date < `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-01`) return false;
        } else if (filterPeriod === 'year') {
          if (!date.startsWith(String(now.getFullYear()))) return false;
        }
      }
      if (searchKeyword) {
        const keyword = searchKeyword.toLowerCase();
        const fields = [
          payment.payment_no,
          payment.supplier_name,
          getContractName(payment),
          getProjectName(payment),
          payment.settlement?.settlement_no,
          payment.remark,
        ];
        if (!fields.some((field) => String(field || '').toLowerCase().includes(keyword))) return false;
      }
      return true;
    });
  }, [payments, filterType, filterPeriod, searchKeyword, getProjectName]);

  const stats = useMemo(() => {
    const effectiveRows = filteredData.filter(isEffectivePayment);
    const total = effectiveRows.reduce((sum, payment) => sum + Number(payment.payment_amount || 0), 0);
    const linkedAmount = effectiveRows
      .filter((payment) => payment.settlement_id)
      .reduce((sum, payment) => sum + Number(payment.payment_amount || 0), 0);
    const nowDate = new Date();
    const thisMonth = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}`;
    const monthAmount = effectiveRows
      .filter((payment) => formatDate(payment.payment_date).startsWith(thisMonth))
      .reduce((sum, payment) => sum + Number(payment.payment_amount || 0), 0);
    return {
      total,
      count: effectiveRows.length,
      linkedAmount,
      unlinkedAmount: Math.max(0, total - linkedAmount),
      monthAmount,
    };
  }, [filteredData]);

  const resetForm = () => {
    setFormData({
      supplier_id: '',
      contract_id: '',
      settlement_ids: [],
      amount: '',
      payment_date: localToday(),
      payment_type: 'progress',
      payment_method: '银行转账',
      remark: '',
    });
  };

  const openCreateDialog = () => {
    if (permissionLoading) {
      toast.info('权限加载中，请稍后再试');
      return;
    }
    if (!canCreatePayment) {
      toast.error('当前账号没有新增付款权限，请联系管理员开通供应商付款新增权限');
      return;
    }
    // 打开弹窗时刷新结算单，避免拿到旧状态（如结算单刚被审核/作废）导致无法勾选
    fetchSettlements();
    setDialogOpen(true);
  };

  const openEditDialog = (payment: Payment) => {
    if (!canEditPayment) {
      toast.error('当前账号没有编辑付款权限，请联系管理员');
      return;
    }
    fetchSettlements();
    setEditingPayment(payment);
    setFormData({
      supplier_id: payment.supplier_id ? String(payment.supplier_id) : '',
      contract_id: payment.contract_id ? String(payment.contract_id) : '',
      settlement_ids: payment.settlement_id ? [String(payment.settlement_id)] : [],
      amount: String(payment.payment_amount ?? ''),
      payment_date: formatDate(payment.payment_date) || localToday(),
      payment_type: payment.payment_type || 'progress',
      payment_method: payment.payment_method || '银行转账',
      remark: payment.remark || '',
    });
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingPayment(null);
    resetForm();
  };

  const handleSupplierChange = (supplierId: string) => {
    const supplierContracts = contracts.filter((contract) => Number(contract.supplier_id) === Number(supplierId));
    const onlyContract = supplierContracts.length === 1 ? supplierContracts[0] : null;
    setFormData((prev) => ({
      ...prev,
      supplier_id: supplierId,
      contract_id: onlyContract ? String(onlyContract.id) : '',
      settlement_ids: [],
    }));
  };

  const handleContractChange = (contractId: string) => {
    const contract = contracts.find((item) => Number(item.id) === Number(contractId));
    setFormData((prev) => ({
      ...prev,
      contract_id: contractId,
      supplier_id: contract ? String(contract.supplier_id) : prev.supplier_id,
      settlement_ids: [],
    }));
  };

  const handleSettlementToggle = (settlementId: string, checked: boolean) => {
    const settlement = settlements.find((item) => Number(item.id) === Number(settlementId));
    setFormData((prev) => ({
      ...prev,
      settlement_ids: checked
        ? [...new Set([...prev.settlement_ids, settlementId])]
        : prev.settlement_ids.filter((id) => id !== settlementId),
      payment_type: checked && prev.settlement_ids.length === 0 && settlement
        ? normalizeSupplierPaymentType(settlement.settlement_type)
        : prev.payment_type,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!canCreatePayment) {
      toast.error('当前账号没有新增付款权限，请联系管理员开通供应商付款新增权限');
      return;
    }
    if (!formData.supplier_id) {
      toast.error('请选择供应商');
      return;
    }
    if (formContracts.length === 0) {
      toast.error('该供应商暂无合同，请先维护合同后再新增付款');
      return;
    }
    if (!formData.contract_id) {
      toast.error('请选择本次付款对应合同');
      return;
    }
    if (!formData.amount || Number(formData.amount) <= 0) {
      toast.error('请输入有效的付款金额');
      return;
    }

    setSubmitting(true);
    try {
      const res = editingPayment
        ? await authFetch(`/api/supplier-contracts/payments/${editingPayment.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              settlement_id: formData.settlement_ids[0] ? Number(formData.settlement_ids[0]) : null,
              payment_amount: Number(formData.amount),
              payment_date: formData.payment_date,
              payment_method: formData.payment_method,
              remark: formData.remark || null,
            }),
          })
        : await authFetch('/api/supplier-contracts/payments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contract_id: Number(formData.contract_id),
              settlement_ids: formData.settlement_ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0),
              settlement_id: formData.settlement_ids[0] ? Number(formData.settlement_ids[0]) : null,
              payment_amount: Number(formData.amount),
              payment_date: formData.payment_date,
              payment_type: formData.payment_type,
              payment_method: formData.payment_method,
              remark: formData.remark || null,
            }),
          });

      const data = await res.json().catch(() => null);
      if (res.ok) {
        const warnings: string[] = data?.warnings || [];
        if (warnings.length) {
          toast.success(`付款已保存。${warnings.join('；')}`);
        } else {
          toast.success('付款记录保存成功');
        }
        closeDialog();
        fetchPayments();
      } else {
        const message = data?.error || `保存失败（接口状态 ${res.status}${res.status === 403 ? '：当前账号没有新增付款权限' : ''}）`;
        toast.error(message);
      }
    } catch (error) {
      // 区分网络中断 / 请求超时（AbortError）/ 其他异常，确保任何情况下都有明确提示，杜绝静默失败
      if (error instanceof DOMException && error.name === 'AbortError') {
        toast.error('保存请求超时，请检查网络后重试');
      } else if (error instanceof TypeError && error.message.includes('fetch')) {
        toast.error('网络异常，保存失败，请检查网络连接后重试');
      } else {
        const message = error instanceof Error ? error.message : '保存失败';
        toast.error(`保存失败：${message}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!canDeletePayment) {
      toast.error('当前账号没有删除付款权限');
      return;
    }
    if (!(await confirm({
      title: '确定要删除此付款记录吗？',
      description: '删除后会影响供应商成本与未付金额统计。',
      variant: 'destructive',
    }))) return;
    try {
      const res = await authFetch(`/api/supplier-contracts/payments/${id}`, { method: 'DELETE' });
      if (res.ok) {
        toast.success('删除成功');
        fetchPayments();
      } else {
        const data = await res.json();
        toast.error(data.error || '删除失败');
      }
    } catch {
      toast.error('删除失败');
    }
  };

  const goToSettlementLedger = useCallback((payment: Payment) => {
    const params = new URLSearchParams();
    params.set('tab', 'settlements');
    const projectId = payment.project_id || payment.contract?.project_id;
    const supplierId = payment.supplier_id || payment.contract?.supplier_id;
    if (projectId) params.set('project_id', String(projectId));
    if (supplierId) params.set('supplier_id', String(supplierId));
    params.set('contract_id', String(payment.contract_id));
    if (payment.settlement_id) params.set('settlement_id', String(payment.settlement_id));
    router.push(`/supplier-expense?${params.toString()}`);
  }, [router]);

  const handleExport = () => {
    const headers = ['项目', '供应商', '合同', '付款单号', '关联结算单', '付款日期', '付款类型', '付款金额', '付款方式', '状态', '备注'];
    const rows = filteredData.map((payment) => [
      getProjectName(payment),
      payment.supplier_name || '',
      getContractName(payment),
      payment.payment_no || '',
      payment.settlement?.settlement_no || '',
      formatDate(payment.payment_date),
      getPaymentTypeLabel(payment.payment_type),
      payment.payment_amount,
      payment.payment_method || '',
      getStatusLabel(payment.status),
      payment.remark || '',
    ]);
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `供应商付款台账_${localToday()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('导出成功');
  };

  return (
    <div className="container mx-auto space-y-4 px-3 py-4 sm:px-4 md:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">供应商付款台账</h1>
          <p className="mt-1 text-sm text-muted-foreground">按项目、供应商、合同和结算单核对付款记录。</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex">
          <Button variant="outline" onClick={handleExport} className="w-full sm:w-auto">
            <Download className="mr-1 h-4 w-4" /> 导出
          </Button>
          <Button onClick={openCreateDialog} className="w-full sm:w-auto">
            <Plus className="mr-1 h-4 w-4" /> 新增付款
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-white p-3">
            <div className="text-xs text-muted-foreground">累计付款</div>
            <div className="mt-1 text-xl font-bold text-emerald-600">{formatWan(stats.total)}</div>
          </div>
          <div className="rounded-xl border border-border bg-white p-3">
            <div className="text-xs text-muted-foreground">本月付款</div>
            <div className="mt-1 text-xl font-bold text-[var(--color-primary)]">{formatWan(stats.monthAmount)}</div>
          </div>
          <div className="rounded-xl border border-border bg-white p-3">
            <div className="text-xs text-muted-foreground">有效笔数</div>
            <div className="mt-1 text-xl font-bold">{stats.count}</div>
          </div>
          <div className="rounded-xl border border-border bg-white p-3">
            <div className="text-xs text-muted-foreground">未关联结算付款</div>
            <div className="mt-1 text-xl font-bold text-amber-600">{formatWan(stats.unlinkedAmount)}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-white px-4 py-2 text-xs text-muted-foreground">
          <span>关联结算付款 <b className="text-[var(--color-primary)]">{formatWan(stats.linkedAmount)}</b></span>
          <span>未关联结算付款 <b className="text-amber-600">{formatWan(stats.unlinkedAmount)}</b></span>
        </div>
      </div>

      <Card>
        <CardContent className="px-3 pt-3">
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <Select value={filterProject} onValueChange={(value) => { setFilterProject(value); setFilterContract('all'); setFilterSettlement('all'); }}>
              <SelectTrigger className="w-full sm:w-[160px]"><SelectValue placeholder="项目" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部项目</SelectItem>
                {projects.map((project) => <SelectItem key={project.id} value={String(project.id)}>{project.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterSupplier} onValueChange={(value) => { setFilterSupplier(value); setFilterContract('all'); setFilterSettlement('all'); }}>
              <SelectTrigger className="w-full sm:w-[150px]"><SelectValue placeholder="供应商" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部供应商</SelectItem>
                {suppliers.map((supplier) => <SelectItem key={supplier.id} value={String(supplier.id)}>{supplier.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterContract} onValueChange={(value) => { setFilterContract(value); setFilterSettlement('all'); }}>
              <SelectTrigger className="w-full sm:w-[180px]"><SelectValue placeholder="合同" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部合同</SelectItem>
                {availableContracts.map((contract) => (
                  <SelectItem key={contract.id} value={String(contract.id)}>{contract.contract_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterSettlement} onValueChange={setFilterSettlement}>
              <SelectTrigger className="w-full sm:w-[180px]"><SelectValue placeholder="关联结算" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部结算单</SelectItem>
                {availableFilterSettlements.map((settlement) => (
                  <SelectItem key={settlement.id} value={String(settlement.id)}>
                    {settlement.settlement_no}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="w-full sm:w-[130px]"><SelectValue placeholder="付款类型" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                {SUPPLIER_PAYMENT_TYPES.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input
              placeholder="搜索项目/供应商/合同/结算单..."
              value={searchKeyword}
              onChange={(event) => setSearchKeyword(event.target.value)}
              className="min-w-0 flex-1"
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {([
              ['all', '全部时间'],
              ['month', '本月'],
              ['quarter', '近3个月'],
              ['year', '今年'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilterPeriod(value)}
                className={`rounded-full border px-3 py-1 text-xs transition ${filterPeriod === value ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white' : 'border-border bg-white text-muted-foreground hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="divide-y md:hidden">
            {loading ? (
              <div className="py-8 text-center text-sm text-muted-foreground">加载中...</div>
            ) : filteredData.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">暂无付款记录</div>
            ) : (
              filteredData.map((payment) => (
                <div
                  key={payment.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedPayment(payment)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') setSelectedPayment(payment);
                  }}
                  className="space-y-3 p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{payment.supplier_name || '-'}</p>
                      <p className="mt-1 truncate text-xs text-muted-foreground">{getProjectName(payment)} / {getContractName(payment)}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold text-green-600">{formatCurrency(payment.payment_amount)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{formatDate(payment.payment_date)}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-md bg-muted/50 p-2">
                      <p className="text-muted-foreground">付款类型</p>
                      <Badge variant={payment.payment_type === 'progress' ? 'default' : payment.payment_type === 'final' ? 'secondary' : 'outline'} className="mt-1">
                        {getPaymentTypeLabel(payment.payment_type)}
                      </Badge>
                    </div>
                    <div className="rounded-md bg-muted/50 p-2">
                      <p className="text-muted-foreground">关联结算</p>
                      <p className="mt-1 truncate font-medium">{payment.settlement?.settlement_no || '未关联'}</p>
                    </div>
                  </div>
                  {payment.remark && <p className="line-clamp-2 text-xs text-muted-foreground">{payment.remark}</p>}
                  {(canDeletePayment || canEditPayment) && (
                    <div className="flex justify-end gap-1">
                      {canEditPayment && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(event) => { event.stopPropagation(); openEditDialog(payment); }}
                          className="text-[var(--color-primary)]"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canDeletePayment && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(event) => { event.stopPropagation(); handleDelete(payment.id); }}
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
          <div className="hidden table-sticky max-h-[68vh] overflow-auto md:block">
            <Table className="min-w-[1100px]">
              <TableHeader>
                <TableRow>
                  <TableHead>付款单号</TableHead>
                  <TableHead>项目</TableHead>
                  <TableHead>供应商 / 合同</TableHead>
                  <TableHead>关联结算</TableHead>
                  <TableHead>付款日期</TableHead>
                  <TableHead>类型</TableHead>
                  <TableHead className="text-right">付款金额</TableHead>
                  <TableHead>方式</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead className="text-center">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={10} className="py-8 text-center">加载中...</TableCell></TableRow>
                ) : loadError ? (
                  <TableRow>
                    <TableCell colSpan={10} className="py-8 text-center text-red-500">
                      {loadError}
                      <button type="button" onClick={() => fetchPayments()} className="ml-2 underline">重试</button>
                    </TableCell>
                  </TableRow>
                ) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="py-8 text-center">暂无付款记录</TableCell></TableRow>
                ) : (
                  filteredData.map((payment) => (
                    <TableRow key={payment.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setSelectedPayment(payment)}>
                      <TableCell className="font-mono text-xs">{payment.payment_no || '-'}</TableCell>
                      <TableCell className="max-w-[160px] truncate" title={getProjectName(payment)}>{getProjectName(payment)}</TableCell>
                      <TableCell className="max-w-[240px]">
                        <div className="truncate font-medium" title={payment.supplier_name}>{payment.supplier_name || '-'}</div>
                        <div className="truncate text-xs text-muted-foreground" title={getContractName(payment)}>{getContractName(payment)}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{payment.settlement?.settlement_no || '未关联'}</TableCell>
                      <TableCell>{formatDate(payment.payment_date)}</TableCell>
                      <TableCell>
                        <Badge variant={payment.payment_type === 'progress' ? 'default' : payment.payment_type === 'final' ? 'secondary' : 'outline'}>
                          {getPaymentTypeLabel(payment.payment_type)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-bold text-green-600">{formatCurrency(payment.payment_amount)}</TableCell>
                      <TableCell>{payment.payment_method || '-'}</TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                            payment.status === 'voided'
                              ? 'bg-[var(--color-muted)] text-[var(--color-text-3)] line-through'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {getStatusLabel(payment.status)}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button variant="ghost" size="sm" onClick={(event) => { event.stopPropagation(); setSelectedPayment(payment); }}>
                          <FileText className="h-4 w-4 text-blue-600" />
                        </Button>
                        {canEditPayment && (
                          <Button variant="ghost" size="sm" onClick={(event) => { event.stopPropagation(); openEditDialog(payment); }} className="text-[var(--color-primary)]" aria-label="编辑">
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {canDeletePayment && (
                          <Button variant="ghost" size="sm" onClick={(event) => { event.stopPropagation(); handleDelete(payment.id); }} className="text-red-600 hover:text-red-700" aria-label="删除">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!selectedPayment} onOpenChange={(open) => { if (!open) setSelectedPayment(null); }}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>付款详情核对</DialogTitle>
          </DialogHeader>
          {selectedPayment && (
            <div className="space-y-5">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--color-muted)]/70 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold">{selectedPayment.payment_no || '-'}</span>
                      <Badge variant={selectedPayment.status === 'voided' ? 'outline' : 'default'}>{getStatusLabel(selectedPayment.status)}</Badge>
                      <Badge variant={selectedPayment.payment_type === 'progress' ? 'default' : selectedPayment.payment_type === 'final' ? 'secondary' : 'outline'}>
                        {getPaymentTypeLabel(selectedPayment.payment_type)}
                      </Badge>
                    </div>
                    <div className="mt-2 text-sm text-[var(--color-text-2)]">
                      {getProjectName(selectedPayment)} / {selectedPayment.supplier_name || '-'}
                    </div>
                    <div className="mt-1 truncate text-sm text-[var(--color-text-3)]">{getContractName(selectedPayment)}</div>
                  </div>
                  <div className="text-sm text-[var(--color-text-3)]">
                    付款日期：<span className="font-medium text-[var(--foreground)]">{formatDate(selectedPayment.payment_date)}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="button" variant="outline" size="sm" onClick={() => goToSettlementLedger(selectedPayment)}>
                  查看关联结算
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-[var(--border)] p-3">
                  <div className="text-xs text-muted-foreground">付款金额</div>
                  <div className="mt-1 text-base font-semibold text-green-600">{formatCurrency(selectedPayment.payment_amount)}</div>
                </div>
                <div className="rounded-lg border border-[var(--border)] p-3">
                  <div className="text-xs text-muted-foreground">付款方式</div>
                  <div className="mt-1 text-base font-semibold">{selectedPayment.payment_method || '-'}</div>
                </div>
                <div className="rounded-lg border border-[var(--border)] p-3">
                  <div className="text-xs text-muted-foreground">关联结算单</div>
                  <div className="mt-1 text-base font-semibold">{selectedPayment.settlement?.settlement_no || '未关联'}</div>
                </div>
                <div className="rounded-lg border border-[var(--border)] p-3">
                  <div className="text-xs text-muted-foreground">关联结算应付</div>
                  <div className="mt-1 text-base font-semibold text-blue-600">{formatCurrency(selectedPayment.settlement?.payable_amount)}</div>
                </div>
              </div>

              {selectedPayment.remark && (
                <div className="rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--color-text-2)]">
                  <div className="mb-1 text-xs text-muted-foreground">备注</div>
                  {selectedPayment.remark}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingPayment ? '编辑付款记录' : '新增付款记录'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>供应商 <span className="text-red-500">*</span></Label>
              <Select value={formData.supplier_id} onValueChange={handleSupplierChange}>
                <SelectTrigger><SelectValue placeholder="请选择供应商" /></SelectTrigger>
                <SelectContent>
                  {suppliers.map((supplier) => <SelectItem key={supplier.id} value={String(supplier.id)}>{supplier.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>对应合同 <span className="text-red-500">*</span></Label>
              <Select value={formData.contract_id} onValueChange={handleContractChange} disabled={!formData.supplier_id}>
                <SelectTrigger><SelectValue placeholder={formData.supplier_id ? '请选择合同' : '请先选择供应商'} /></SelectTrigger>
                <SelectContent>
                  {formContracts.map((contract) => (
                    <SelectItem key={contract.id} value={String(contract.id)}>
                      {contract.contract_name} {contract.contract_no && `(${contract.contract_no})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {formData.supplier_id && formContracts.length === 0 && (
                <p className="text-xs text-orange-600">该供应商暂无合同，请先到合同台账维护合同后再新增付款。</p>
              )}
              {formData.supplier_id && formContracts.length > 1 && !formData.contract_id && (
                <p className="text-xs text-muted-foreground">该供应商存在多个合同，请选择本次付款对应合同。</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label>关联结算单</Label>
                {formData.settlement_ids.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-muted-foreground"
                    onClick={() => setFormData((prev) => ({ ...prev, settlement_ids: [] }))}
                  >
                    清空已选
                  </Button>
                )}
              </div>
              {!formData.contract_id ? (
                <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--color-muted)] px-3 py-4 text-sm text-muted-foreground">
                  请先选择合同，再关联对应结算单。
                </div>
              ) : formSettlements.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--color-muted)] px-3 py-4 text-sm text-muted-foreground">
                  当前合同暂无结算单，可直接按合同级付款保存。
                </div>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-[var(--border)] bg-white p-2">
                  {formSettlements.map((settlement) => {
                    const settlementId = String(settlement.id);
                    const paidAmount = getSettlementPaidAmount(Number(settlement.id));
                    const remainingAmount = getSettlementRemainingAmount(settlement);
                    const reviewed = isReviewedSettlement(settlement.status);
                    const voided = isVoidedSettlement(settlement.status);
                    const disabled = voided || !reviewed || remainingAmount <= 0;
                    const checked = formData.settlement_ids.includes(settlementId);
                    const checkboxId = `supplier-payment-settlement-${settlement.id}`;
                    return (
                      <div
                        key={settlement.id}
                        className={`rounded-md border p-3 transition ${
                          checked
                            ? 'border-blue-200 bg-blue-50/70'
                            : disabled
                              ? 'border-[var(--border)] bg-[var(--color-muted)]/70 opacity-80'
                              : 'border-[var(--border)] hover:border-blue-100 hover:bg-blue-50/30'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <Checkbox
                            id={checkboxId}
                            checked={checked}
                            disabled={disabled}
                            onCheckedChange={(value) => handleSettlementToggle(settlementId, value === true)}
                            className="mt-1"
                          />
                          <div
                            className={`min-w-0 flex-1 space-y-2 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                            role="button"
                            tabIndex={disabled ? -1 : 0}
                            onClick={() => {
                              if (!disabled) handleSettlementToggle(settlementId, !checked);
                            }}
                            onKeyDown={(event) => {
                              if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
                                event.preventDefault();
                                handleSettlementToggle(settlementId, !checked);
                              }
                            }}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-[var(--foreground)]">{settlement.settlement_no || `#${settlement.id}`}</span>
                              <Badge variant={reviewed ? 'default' : voided ? 'outline' : 'secondary'}>{getSettlementStatusLabel(settlement.status)}</Badge>
                              <Badge variant="outline">{getPaymentTypeLabel(settlement.settlement_type)}</Badge>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-xs">
                              <div>
                                <div className="text-muted-foreground">应付</div>
                                <div className="mt-0.5 font-semibold text-blue-700">{formatCurrency(settlement.payable_amount)}</div>
                              </div>
                              <div>
                                <div className="text-muted-foreground">已付</div>
                                <div className="mt-0.5 font-semibold text-green-700">{formatCurrency(paidAmount)}</div>
                              </div>
                              <div>
                                <div className="text-muted-foreground">剩余</div>
                                <div className="mt-0.5 font-semibold text-orange-700">{formatCurrency(remainingAmount)}</div>
                              </div>
                            </div>
                            {disabled && (
                              <div className="text-xs text-muted-foreground">
                                {voided ? '已作废结算单不能关联付款' : !reviewed ? '未审核结算单需先审核后才能关联付款' : '该结算单已无剩余未付金额'}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {selectedFormSettlements.length > 0 && (
                <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3 text-sm">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="text-xs text-muted-foreground">所选应付</div>
                      <div className="mt-1 font-semibold text-blue-700">{formatCurrency(selectedFormSettlementPayable)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">已登记付款</div>
                      <div className="mt-1 font-semibold text-green-700">{formatCurrency(selectedFormSettlementPaid)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">剩余未付</div>
                      <div className="mt-1 font-semibold text-orange-700">{formatCurrency(selectedFormSettlementRemaining)}</div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs text-muted-foreground">
                      已选 {selectedFormSettlements.length} 张结算单，保存后按剩余未付金额自动分摊。
                    </div>
                    {selectedFormSettlementRemaining > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="bg-white"
                        onClick={() => setFormData((prev) => ({ ...prev, amount: String(selectedFormSettlementRemaining) }))}
                      >
                        填入剩余未付
                      </Button>
                    )}
                  </div>
                  {Number(formData.amount || 0) > selectedFormSettlementRemaining && selectedFormSettlementRemaining > 0 && (
                    <div className="mt-2 rounded-md border border-orange-200 bg-orange-50 px-2 py-1 text-xs text-orange-700">
                      当前付款金额大于所选结算单剩余未付，超出部分会按合同级付款保存，请核对是否为预付款。
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>付款日期</Label>
                <Input type="date" value={formData.payment_date} onChange={(event) => setFormData((prev) => ({ ...prev, payment_date: event.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>付款金额 <span className="text-red-500">*</span></Label>
                <Input type="number" placeholder="0.00" value={formData.amount} onChange={(event) => setFormData((prev) => ({ ...prev, amount: event.target.value }))} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>付款类型</Label>
                <Select value={formData.payment_type} onValueChange={(value) => setFormData((prev) => ({ ...prev, payment_type: value }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SUPPLIER_PAYMENT_TYPES.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>付款方式</Label>
                <Select value={formData.payment_method} onValueChange={(value) => setFormData((prev) => ({ ...prev, payment_method: value }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((method) => <SelectItem key={method.value} value={method.value}>{method.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>备注</Label>
              <Textarea
                placeholder="可填写付款说明、银行流水号等"
                value={formData.remark}
                onChange={(event) => setFormData((prev) => ({ ...prev, remark: event.target.value }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 sm:flex sm:justify-end">
              <Button type="button" variant="outline" onClick={closeDialog} disabled={submitting}>取消</Button>
              <Button type="submit" disabled={submitting}>{submitting ? '保存中...' : '保存'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
