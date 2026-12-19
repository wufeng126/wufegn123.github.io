// 签证管理页共享类型、常量与纯工具函数
// 依赖方向：page → _components → _lib（本文件不依赖 React / 组件）

// 类型定义
export interface Project {
  id: number;
  name: string;
  status: string;
}

export interface ProjectManager {
  id: number;
  name: string;
  username?: string | null;
  managed_project_ids?: number[];
}

export interface Visa {
  id: number;
  visa_number: string;
  visa_name: string;
  project_id: number;
  occurrence_date: string;
  visa_quantity: string | null;
  visa_unit: string | null;
  visa_amount: string;
  status: string;
  handler: string | null;
  remark: string | null;
  attachments: string | null;
  created_at: string;
  projects: { name: string };
  // 审核相关字段
  review_comment?: string | null;
  reject_reason?: string | null;
  reviewer_id?: number | null;
  reviewer_name?: string | null;
  reviewed_at?: string | null;
  submitter_id?: number | null;
  submitter_name?: string | null;
  submitted_at?: string | null;
  current_responsible_user_id?: number | null;
  current_responsible_name?: string | null;
  budget_user_id?: number | null;
  budget_user_name?: string | null;
  project_manager_user_id?: number | null;
  project_manager_name?: string | null;
  workflow_step_updated_at?: string | null;
  signed_at?: string | null;
  business_confirmed_at?: string | null;
  completed_at?: string | null;
  workflow_comment?: string | null;
}

export interface VisaFormData {
  visa_number: string;
  visa_name: string;
  project_id: string;
  occurrence_date: string;
  visa_quantity: string;
  visa_unit: string;
  visa_amount: string;
  status: string;
  handler: string;
  remark: string;
  project_manager_user_id: string;
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Stats {
  totalCount: number;
  completedCount: number;
  confirmedCount: number;
  pendingCount: number;
  totalAmount: number;
  completedRate: number;
  relatedProjects: number;
  activeProjectsCount: number;
  currentMonthNew: number;
  currentMonthCompleted: number;
  currentMonthAmount: number;
  overdueCount: number;
  warningCount: number;
  newGrowth: string;
  completedGrowth: string;
  amountGrowth: string;
}

export interface MonthlyData {
  month: string;
  monthLabel: string;
  newCount: number;
  completedCount: number;
  amount: number;
}

export interface ActiveProjectWithVisa {
  id: number;
  name: string;
  visaCount: number;
}

export interface Attachment {
  id: string;
  visa_id: string;
  file_name: string;
  file_key: string;
  file_size: number;
  file_type: string;
  created_at: string;
}

export interface RiskWarning {
  type: 'overdue' | 'warning' | 'normal';
  text: string;
  days: number;
}

export interface VisaChartDatum {
  name: string;
  '新增签证': number;
  '已完成签证': number;
  '涉及金额': number;
}

// 常量
export const VISA_STATUS_LABELS: Record<string, string> = {
  '已提交': '已提交',
  '已签字': '已签字',
  '待预算员确认': '待预算员确认',
  '待办理': '待办理',
  '已完成': '已完成',
  '已结算': '已完成',
  '已完结': '已完成',
  '已驳回': '已驳回',
};

export const VISA_DONE_STATUSES = ['已完成', '已结算', '已完结'] as const;

export const ATTACHMENT_ACCEPT = 'image/*,.pdf,.doc,.docx,.xls,.xlsx';

export const DEFAULT_VISA_STATS: Stats = {
  totalCount: 0,
  completedCount: 0,
  confirmedCount: 0,
  pendingCount: 0,
  totalAmount: 0,
  completedRate: 0,
  relatedProjects: 0,
  activeProjectsCount: 0,
  currentMonthNew: 0,
  currentMonthCompleted: 0,
  currentMonthAmount: 0,
  overdueCount: 0,
  warningCount: 0,
  newGrowth: '0',
  completedGrowth: '0',
  amountGrowth: '0',
};

export const DEFAULT_VISA_PAGINATION: Pagination = {
  page: 1,
  pageSize: 10,
  total: 0,
  totalPages: 0,
};

// 签证状态 / 权限纯函数
export const getVisaStatusLabel = (status: string) => VISA_STATUS_LABELS[status] || status;
export const isDoneVisaStatus = (status?: string | null) => VISA_DONE_STATUSES.includes(status as (typeof VISA_DONE_STATUSES)[number]);
export const canEditVisa = (status?: string | null) => ['草稿', '待办理', '已提交', '已驳回'].includes(status || '');
export const canDeleteVisa = (status?: string | null) => !isDoneVisaStatus(status);
export const getErrorMessage = (error: unknown, fallback: string) => error instanceof Error && error.message ? error.message : fallback;

export const getStatusFilterLabel = (status: string) => {
  if (status === 'active') return '流转中';
  if (status === 'done') return '已完成';
  return getVisaStatusLabel(status);
};

// 项目经理筛选：未配置 managed_project_ids 视为可负责全部项目
export const getManagersForProject = (projectManagers: ProjectManager[], projectId: string) => {
  const pid = Number(projectId);
  if (!pid) return projectManagers;
  return projectManagers.filter((manager) => {
    const ids = manager.managed_project_ids || [];
    return ids.length === 0 || ids.includes(pid);
  });
};

// 获取状态样式
export const getStatusStyle = (status: string) => {
  switch (status) {
    case '已提交':
      return 'bg-amber-50 text-amber-600 border-amber-200';
    case '已签字':
      return 'bg-blue-50 text-blue-600 border-blue-200';
    case '待预算员确认':
      return 'bg-purple-50 text-purple-600 border-purple-200';
    case '已完成':
    case '已结算':
    case '已完结':
      return 'bg-green-50 text-green-600 border-green-200';
    case '已驳回':
      return 'bg-red-50 text-red-600 border-red-200';
    default:
      return 'bg-[var(--color-muted)] text-[var(--color-text-2)] border-[var(--border)]';
  }
};

// 计算风险预警
export const getRiskWarning = (visa: Visa): RiskWarning => {
  if (visa.status === '已驳回') {
    return { type: 'normal', text: '', days: 0 };
  }
  if (isDoneVisaStatus(visa.status)) {
    return { type: 'normal', text: '', days: 0 };
  }
  if (visa.status === '待预算员确认') {
    return { type: 'warning', text: '待预算确认', days: 0 };
  }

  if ((visa.status === '已提交' || visa.status === '已签字') && (visa.workflow_step_updated_at || visa.submitted_at)) {
    const submitDate = new Date(visa.workflow_step_updated_at || visa.submitted_at || '');
    const today = new Date();
    const diffTime = today.getTime() - submitDate.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const prefix = visa.status === '已提交' ? '待签字' : '待商务确认';

    if (diffDays > 7) {
      return { type: 'overdue', text: `${prefix} ${diffDays}天`, days: diffDays };
    } else if (diffDays > 3) {
      return { type: 'warning', text: `${prefix} ${diffDays}天`, days: diffDays };
    }
  }

  return { type: 'normal', text: '', days: 0 };
};

// 生成签证编号
export const generateVisaNumber = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `VZ-${year}${month}-${random}`;
};

// 图表数据格式化
export const buildVisaChartData = (monthlyData: MonthlyData[]): VisaChartDatum[] => monthlyData.map(item => ({
  name: item.monthLabel,
  '新增签证': item.newCount,
  '已完成签证': item.completedCount,
  '涉及金额': item.amount / 10000,
}));

// 导出签证数据：构建 CSV 文本（不含 BOM，由调用方拼装 Blob）
export const buildVisaExportCsv = (visas: Visa[]) => {
  const headers = ['签证编号', '签证名称', '关联项目', '发生日期', '工程量', '单位', '签证金额', '状态', '办理人', '备注'];
  const rows = visas.map(v => [
    v.visa_number,
    v.visa_name,
    v.projects?.name || '',
    v.occurrence_date,
    v.visa_quantity || '',
    v.visa_unit || '',
    v.visa_amount,
    v.status,
    v.handler || '',
    v.remark || '',
  ]);

  return [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
};

// 格式化文件大小
export const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
};

// 获取文件图标颜色
export const getFileColor = (fileType: string) => {
  const type = fileType.toLowerCase();
  if (type.includes('pdf')) return '#E53E3E';
  if (type.includes('word') || type.includes('doc')) return '#3182CE';
  if (type.includes('excel') || type.includes('xls')) return '#38A169';
  if (type.includes('image') || type.includes('png') || type.includes('jpg') || type.includes('jpeg')) return '#D69E2E';
  return '#718096';
};
