// 证件管理页共享类型、常量与纯工具函数
// 依赖方向：page → _components → _lib（本文件不依赖 React / 组件）

// 类型定义
export interface Attachment {
  key: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
}

export interface Certificate {
  id: number;
  name: string;
  certificate_number: string;
  owner_type: string;
  owner_name: string;
  issue_date: string;
  expiry_date: string;
  remark: string | null;
  created_at: string;
  status: 'normal' | 'expiring' | 'expired';
  attachments: Attachment[];
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Stats {
  totalCount: number;
  companyCount: number;
  personnelCount: number;
  expiringCount: number;
  expiredCount: number;
  normalCount: number;
}

export interface CertificateFormState {
  name: string;
  certificateNumber: string;
  ownerType: string;
  ownerName: string;
  issueDate: string;
  expiryDate: string;
  remark: string;
}

// 默认值
export const DEFAULT_CERTIFICATE_STATS: Stats = {
  totalCount: 0,
  companyCount: 0,
  personnelCount: 0,
  expiringCount: 0,
  expiredCount: 0,
  normalCount: 0,
};

export const DEFAULT_CERTIFICATE_PAGINATION: Pagination = {
  page: 1,
  pageSize: 10,
  total: 0,
  totalPages: 0,
};

export const createEmptyCertificateForm = (): CertificateFormState => ({
  name: '',
  certificateNumber: '',
  ownerType: 'company',
  ownerName: '',
  issueDate: '',
  expiryDate: '',
  remark: '',
});

// 获取状态样式
export const getStatusStyle = (status: string) => {
  switch (status) {
    case 'expired':
      return 'bg-red-50 text-red-600 border-red-200';
    case 'expiring':
      return 'bg-amber-50 text-amber-600 border-amber-200';
    default:
      return 'bg-green-50 text-green-600 border-green-200';
  }
};

// 获取状态文本
export const getStatusText = (status: string) => {
  switch (status) {
    case 'expired':
      return '已过期';
    case 'expiring':
      return '即将到期';
    default:
      return '正常';
  }
};

// 计算剩余天数
export const getRemainingDays = (expiryDate: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  const diffTime = expiry.getTime() - today.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

// 判断是否为图片文件
export const isImageFile = (fileName: string) => {
  return /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(fileName);
};

// 格式化文件大小
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

// 导出证件数据：构建 CSV 文本（不含 BOM，由调用方拼装 Blob）
export const buildCertificatesExportCsv = (certificates: Certificate[]) => {
  const headers = ['证件名称', '证件编号', '归属类型', '关联名称', '发证日期', '到期日期', '状态', '附件数', '备注'];
  const rows = certificates.map(c => [
    c.name,
    c.certificate_number,
    c.owner_type === 'company' ? '公司证件' : '人员证件',
    c.owner_name,
    c.issue_date,
    c.expiry_date,
    c.status === 'normal' ? '正常' : c.status === 'expiring' ? '即将到期' : '已过期',
    c.attachments?.length || 0,
    c.remark || '',
  ]);

  return [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
};

// 从异常中取出提示文案
export const getErrorMessage = (error: unknown, fallback: string) => {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
};
