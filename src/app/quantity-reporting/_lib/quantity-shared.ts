// 类型定义
export interface Project {
  id: number;
  name: string;
  year: number;
  status: string;
  contract_amount: string | null;
}

export interface WorkItemSubitem {
  id: number;
  project_id: number;
  project_name: string;
  subitem_name: string;
  unit: string;
  budget_quantity: string;
  completed_quantity: string;
  settlement_quantity: string | null;
  contract_price: string | null;
  limit_price: string | null;
  remark: string | null;
}

export interface InternalAddonTemplate {
  id: number;
  name: string;
  unit: string;
  default_price: string | null;
  remark: string | null;
}

export interface ProjectInternalAddon {
  id: number;
  project_id: number;
  template_id: number | null;
  name: string;
  unit: string;
  unit_price: string | null;
  remark: string | null;
  total_quantity?: string;
  total_amount?: string;
}

export type ProgressExpectedRecord = {
  subitem_id: number;
  expected_quantity: number;
  matched_quantity: number;
  task_count: number;
  completed_task_count: number;
  latest_progress: number;
  task_labels: string[];
  unit: string;
};

export type DashboardStatus = '正常' | '对上偏慢' | '对下偏快' | '重点关注';
export type EntryWorkbenchMode = 'client' | 'internal' | 'additional';
export type QuantityView = 'summary' | 'entry';
export type QuantityEntryPanel = 'monthly' | 'ledger';

export interface ProjectDashboardRow {
  project: Project;
  itemCount: number;
  budgetAmount: number;
  reportAmount: number;
  settlementBudgetAmount: number;
  settlementAmount: number;
  reportRemainingAmount: number;
  settlementRemainingAmount: number;
  reportProgress: number;
  settlementProgress: number;
  amountGap: number;
  quantityGap: number;
  status: DashboardStatus;
  warning: string;
}

export const toNumber = (value: string | number | null | undefined) => {
  const parsed = typeof value === 'number' ? value : parseFloat(value || '0');
  return Number.isFinite(parsed) ? parsed : 0;
};

export const clampProgress = (value: number) => Math.max(0, Math.min(value, 100));

export const ENTRY_WORKBENCH_MODES: Array<{
  key: EntryWorkbenchMode;
  label: string;
  description: string;
  activeClass: string;
}> = [
  {
    key: 'client',
    label: '对上报量',
    description: '按合同清单录入本月向甲方报量',
    activeClass: 'border-blue-500 bg-blue-50 text-blue-700',
  },
  {
    key: 'internal',
    label: '对下结算',
    description: '按预算工程量清单录入本月对下结算',
    activeClass: 'border-emerald-500 bg-emerald-50 text-emerald-700',
  },
  {
    key: 'additional',
    label: '内部附加清单',
    description: '只参与金额统计，不参与工程量差异',
    activeClass: 'border-amber-500 bg-amber-50 text-amber-700',
  },
];
