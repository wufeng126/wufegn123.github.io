import {
  MISC_MATERIAL_CATEGORIES,
  type MiscMaterialCategory,
} from '@/lib/misc-material-categories';

export type MaterialStatus = 'draft' | 'reviewed' | 'voided';

export const CATEGORY_OPTIONS: string[] = [...MISC_MATERIAL_CATEGORIES];

// 分类配色（圆点 + 浅底）
export const CATEGORY_STYLES: Record<string, { dot: string; bg: string; color: string }> = {
  '五金电料': { dot: '#165DFF', bg: '#F5EDFF', color: '#531DAB' },
  '电线电气': { dot: '#165DFF', bg: '#E8F3FF', color: '#0E42D2' },
  '水暖管件': { dot: '#0FC6C2', bg: '#E8FFFB', color: '#0B8A87' },
  '焊接耗材': { dot: '#F77234', bg: '#FFF3E8', color: '#C45418' },
  '劳保安全': { dot: '#00B42A', bg: '#E8FFEA', color: '#008A39' },
  '油料化工': { dot: '#D4A017', bg: '#FFF9E0', color: '#8A6D0B' },
  '周转辅材': { dot: '#8D6E4A', bg: '#F5EDE3', color: '#6B4F2F' },
  '其他材料': { dot: '#A9AEB8', bg: '#F7F8FA', color: '#6B7280' },
  '大型机具': { dot: '#F53F3F', bg: '#FFECE8', color: '#CB272D' },
  '小型工具': { dot: '#86909C', bg: '#F2F3F5', color: '#4E5969' },
  '运费': { dot: '#0E7FA8', bg: '#E3F4FB', color: '#0A5F80' },
  '施工杂费': { dot: '#D9735B', bg: '#FDEEE9', color: '#A84E38' },
};

export function categoryStyle(cat: string | null | undefined) {
  const key = cat || '其他材料';
  return CATEGORY_STYLES[key] || CATEGORY_STYLES['其他材料'];
}

export const statusMeta: Record<MaterialStatus, { label: string; color: string; background: string }> = {
  draft: { label: '草稿', color: '#D46B08', background: '#FFF7E8' },
  reviewed: { label: '已审核', color: '#008A39', background: '#E8FFEA' },
  voided: { label: '已作废', color: '#86909C', background: '#F2F3F5' },
};

// 类型定义
export interface MiscMaterial {
  id: number;
  project_id: number;
  material_name: string;
  specification: string | null;
  unit: string | null;
  quantity: string;
  unit_price: string;
  total_price: string;
  purchase_date: string;
  supplier: string | null;
  remark: string | null;
  status: MaterialStatus;
  category?: string | null;
  subcategory?: string | null;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  created_at: string;
  projects: { name: string } | null;
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Stats {
  totalCount: number;
  totalAmount: number;
  reviewedCount: number;
  reviewedAmount: number;
  draftCount: number;
  draftAmount: number;
  voidedCount: number;
  voidedAmount: number;
  projectStats: Record<string, number>;
  categoryStats?: Record<string, { count: number; amount: number }>;
  subcategoryStats?: Record<string, { count: number; amount: number }>;
}

export type AssistMode = 'image' | 'voice' | 'text';

export interface RecognitionDraft {
  project_id?: string;
  material_name?: string;
  category?: string;
  subcategory?: string | null;
  specification?: string;
  unit?: string;
  quantity?: string;
  unit_price?: string;
  purchase_date?: string;
  supplier?: string;
  remark?: string;
  warnings?: string[];
}

export interface SpeechRecognitionAlternative {
  transcript: string;
}

export interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternative | undefined;
}

export interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function getClientErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

// 新增/编辑表单状态
export interface MiscMaterialForm {
  project_id: string;
  material_name: string;
  category: MiscMaterialCategory | '';
  subcategory: string;
  specification: string;
  unit: string;
  quantity: string;
  unit_price: string;
  purchase_date: string;
  supplier: string;
  remark: string;
}

// 当天日期 YYYY-MM-DD
export function getTodayDate() {
  return new Date().toISOString().split('T')[0];
}

// 格式化金额
export function formatAmount(amount: number | string) {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  return isNaN(num) ? '0.00' : num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// 格式化日期
export function formatDate(dateStr: string) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString('zh-CN');
}
