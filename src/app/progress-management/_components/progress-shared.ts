export type ProjectStatus = '正常推进' | '轻微滞后' | '重点关注';
export type EditorMode = 'plan' | 'quantity';
export type PlanViewMode = 'month' | 'overall';

export type PlanMonth = {
  id: string;
  label: string;
  period: string;
  range: [number, number];
  focus: string;
};

export type FoundationOptions = {
  areas: string[];
  floors: string[];
  phases: string[];
  processes: string[];
  responsibilities: string[];
  dependencies: string[];
};

export type Project = {
  id: number;
  name: string;
  manager: string;
  budgeter: string;
  status: ProjectStatus;
  currentPeriod: string;
};

export type PlanTask = {
  id: number;
  projectId: number;
  yearMonth?: string;
  wbs: string;
  phase: string;
  area: string;
  floor: string;
  process: string;
  ownerRole: string;
  dependency: string;
  logic: 'FS' | 'SS' | 'FF';
  planStartDate?: string;
  planEndDate?: string;
  actualStartDate?: string;
  actualEndDate?: string;
  planStart: number;
  planEnd: number;
  actualStart: number;
  actualEnd: number;
  actualProgress: number;
  plannedQty: number;
  actualQty: number;
  reportedQty: number;
  unit: string;
  subitemId?: number | null;
  quantityItem: string;
  issue: string;
  nextAction: string;
  isKey?: boolean;
};

export type Milestone = {
  projectId: number;
  label: string;
  position: number;
  status: '已完成' | '进行中' | '预警';
};

export type DragState = {
  taskId: number;
  kind: 'plan' | 'actual';
  pointerStartX: number;
  start: number;
  end: number;
  width: number;
};

export type QuantitySubitem = {
  id: number;
  subitem_name: string;
  unit: string;
  budget_quantity: string | number | null;
  project_id: number;
};

export type ProgressApiResponse = {
  projects: Array<{ id: number; name: string; status?: string }>;
  selectedProjectId: number | null;
  foundations: {
    area?: string[];
    floor?: string[];
    phase?: string[];
    process?: string[];
    dependency?: string[];
    responsibility?: string[];
  };
  tasks: Array<{
    id: number;
    project_id: number;
    year_month: string;
    wbs: string;
    phase: string;
    area: string;
    floor: string;
    process: string;
    owner_role: string;
    dependency: string;
    logic: 'FS' | 'SS' | 'FF';
    plan_start_date: string;
    plan_end_date: string;
    actual_start_date: string | null;
    actual_end_date: string | null;
    actual_progress: number;
    issue: string;
    next_action: string;
    is_key: boolean;
    subitem_id: number | null;
    quantity_item: string;
    matched_quantity: number;
    unit: string;
  }>;
  subitems: QuantitySubitem[];
};

export const currentMonthId = new Date().toISOString().slice(0, 7);

export const defaultPlanMonths: PlanMonth[] = [0, 1, 2].map((offset, index) => {
  const id = addMonths(currentMonthId, offset);
  return {
    id,
    label: getMonthLabel(id),
    period: getMonthPeriod(id),
    range: [Math.round(index * (100 / 3)), Math.round((index + 1) * (100 / 3))] as [number, number],
    focus: '编辑计划后自动显示本月安排',
  };
});

export const defaultProjectBaseInfo: FoundationOptions = {
  areas: [],
  floors: [],
  phases: [],
  processes: [],
  responsibilities: [],
  dependencies: [],
};

export const projects: Project[] = [];

export const initialTasks: PlanTask[] = [];

export const milestones: Milestone[] = [];

export const emptyProject: Project = {
  id: 0,
  name: '暂无可用项目',
  manager: '',
  budgeter: '',
  status: mapStatus(),
  currentPeriod: '',
};

// 今日在计划时间轴中的位置（0-100），按真实日期动态计算，替代写死的固定值
export function computeTodayPosition(months: Array<{ period?: string }>): number {
  const parsePeriod = (s: string) => {
    const m = s.match(/(\d{4})\.(\d{2})\.(\d{2})/);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  };
  const first = months.length ? parsePeriod(months[0].period || '') : null;
  const last = months.length > 1 ? parsePeriod(months[months.length - 1].period || '') : null;
  if (!first || !last || last.getTime() <= first.getTime()) return 50;
  const now = new Date();
  const ratio = (now.getTime() - first.getTime()) / (last.getTime() - first.getTime());
  return Math.round(clamp(ratio, 0, 1) * 100);
}

export const todayPosition = computeTodayPosition(defaultPlanMonths);

export function formatQty(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function getDaysInPlanMonth(monthId: string) {
  const [year, month] = monthId.split('-').map(Number);
  if (!year || !month) return 31;
  return new Date(year, month, 0).getDate();
}

export function positionToMonthDate(value: number, month: PlanMonth) {
  const [start, end] = month.range;
  const days = getDaysInPlanMonth(month.id);
  const ratio = clamp((value - start) / Math.max(1, end - start), 0, 1);
  const day = clamp(Math.round(ratio * (days - 1)) + 1, 1, days);
  return `${month.id}-${String(day).padStart(2, '0')}`;
}

export function monthDateToPosition(value: string, month: PlanMonth) {
  const [start, end] = month.range;
  const days = getDaysInPlanMonth(month.id);
  const day = Number(value.slice(-2)) || 1;
  const ratio = (clamp(day, 1, days) - 1) / Math.max(1, days - 1);
  return clamp(Math.round(start + ratio * (end - start)), start, end);
}

export function getLogicLabel(logic: PlanTask['logic']) {
  if (logic === 'SS') return '可同步推进';
  if (logic === 'FF') return '需要同步完成';
  return '上一道完成后开始';
}

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function getPlannedProgress(task: PlanTask) {
  if (todayPosition >= task.planEnd) return 100;
  if (todayPosition <= task.planStart) return 0;
  return Math.round(((todayPosition - task.planStart) / (task.planEnd - task.planStart)) * 100);
}

export function getTaskState(task: PlanTask) {
  const plannedProgress = getPlannedProgress(task);

  if (task.actualProgress >= 100 && task.actualEnd <= task.planEnd + 3) {
    return {
      label: '完成',
      className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      actualBar: 'bg-emerald-500',
    };
  }
  if (task.actualProgress + 10 < plannedProgress || task.actualEnd > task.planEnd + 4) {
    return {
      label: '滞后',
      className: 'border-rose-200 bg-rose-50 text-rose-700',
      actualBar: 'bg-rose-500',
    };
  }
  if (task.actualProgress > 0) {
    return {
      label: '推进中',
      className: 'border-primary/20 bg-accent text-primary',
      actualBar: 'bg-primary',
    };
  }
  return {
    label: '未开始',
    className: 'border-border bg-muted/50 text-muted-foreground',
    actualBar: 'bg-border',
  };
}

export function getStatusClass(status: ProjectStatus) {
  if (status === '正常推进') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === '轻微滞后') return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-rose-200 bg-rose-50 text-rose-700';
}

// P0-4 三态对比状态展示（计划 vs 实际 vs 完成量）
export const COMPARISON_STATUS_META: Record<string, { label: string; className: string }> = {
  completed: { label: '完成', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  overdue: { label: '逾期', className: 'border-rose-200 bg-rose-50 text-rose-700' },
  lagging: { label: '滞后', className: 'border-rose-200 bg-rose-50 text-rose-700' },
  on_track: { label: '推进中', className: 'border-primary/20 bg-accent text-primary' },
  not_started: { label: '未开始', className: 'border-border bg-muted/50 text-muted-foreground' },
};

export function average(values: number[]) {
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export function taskInMonth(task: PlanTask, month: PlanMonth) {
  const [start, end] = month.range;
  return task.planStart <= end && task.planEnd >= start;
}

export function addMonths(monthId: string, offset: number) {
  const [year, month] = monthId.split('-').map(Number);
  const date = new Date(year || new Date().getFullYear(), (month || 1) - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthLabel(monthId: string) {
  const [year, month] = monthId.split('-');
  return `${year}年${Number(month)}月计划`;
}

export function getMonthPeriod(monthId: string) {
  const days = getDaysInPlanMonth(monthId);
  return `${monthId.replace('-', '.')} .01 - ${monthId.replace('-', '.')}.${String(days).padStart(2, '0')}`.replace(' .', '.');
}

export function buildPlanMonths(tasks: PlanTask[]): PlanMonth[] {
  const taskMonths = Array.from(new Set(tasks.map((task) => task.yearMonth || task.planStartDate?.slice(0, 7)).filter(Boolean))) as string[];
  const baseMonth = taskMonths[0] || new Date().toISOString().slice(0, 7);
  const monthIds = taskMonths.length > 0
    ? taskMonths.sort()
    : [baseMonth, addMonths(baseMonth, 1), addMonths(baseMonth, 2)];
  const step = 100 / Math.max(1, monthIds.length);

  return monthIds.map((monthId, index) => ({
    id: monthId,
    label: getMonthLabel(monthId),
    period: getMonthPeriod(monthId),
    range: [Math.round(index * step), Math.round((index + 1) * step)] as [number, number],
    focus: '点击编辑计划维护本月楼栋、楼层和工序安排',
  }));
}

export function getMonthShortLabel(monthId: string) {
  const month = Number(monthId.slice(5, 7));
  return `${month}月`;
}

export function getMonthTimeline(monthId: string) {
  const days = getDaysInPlanMonth(monthId);
  const month = Number(monthId.slice(5, 7));
  return [1, 5, 10, 15, 20, 25, days].map((day) => `${month}/${day}`);
}

export function mapStatus(status?: string): ProjectStatus {
  if (!status || ['在建', '正常', '正常推进'].includes(status)) return '正常推进';
  if (status.includes('滞后') || status.includes('关注')) return '轻微滞后';
  return '正常推进';
}

export function mapFoundations(foundations: ProgressApiResponse['foundations']): FoundationOptions {
  return {
    areas: foundations.area?.length ? foundations.area : defaultProjectBaseInfo.areas,
    floors: foundations.floor?.length ? foundations.floor : defaultProjectBaseInfo.floors,
    phases: foundations.phase?.length ? foundations.phase : defaultProjectBaseInfo.phases,
    processes: foundations.process?.length ? foundations.process : defaultProjectBaseInfo.processes,
    responsibilities: foundations.responsibility?.length ? foundations.responsibility : defaultProjectBaseInfo.responsibilities,
    dependencies: foundations.dependency?.length ? foundations.dependency : defaultProjectBaseInfo.dependencies,
  };
}

export function mapApiTasks(tasks: ProgressApiResponse['tasks'], months: PlanMonth[]): PlanTask[] {
  return tasks.map((task) => {
    const yearMonth = task.year_month || task.plan_start_date.slice(0, 7);
    const month = months.find((item) => item.id === yearMonth) || months[0] || defaultPlanMonths[0];
    const planStart = monthDateToPosition(task.plan_start_date, month);
    const planEnd = monthDateToPosition(task.plan_end_date, month);
    const actualStart = task.actual_start_date ? monthDateToPosition(task.actual_start_date, month) : planStart;
    const actualEnd = task.actual_end_date ? monthDateToPosition(task.actual_end_date, month) : Math.min(planEnd, planStart + 4);

    return {
      id: task.id,
      projectId: task.project_id,
      yearMonth,
      wbs: task.wbs || '',
      phase: task.phase || '主体结构',
      area: task.area || '',
      floor: task.floor || '',
      process: task.process || '',
      ownerRole: task.owner_role || '项目经理负责协调现场资源',
      dependency: task.dependency || '上一道工序完成后开始',
      logic: task.logic || 'FS',
      planStartDate: task.plan_start_date,
      planEndDate: task.plan_end_date,
      actualStartDate: task.actual_start_date || task.plan_start_date,
      actualEndDate: task.actual_end_date || task.plan_start_date,
      planStart,
      planEnd: Math.max(planEnd, planStart + 2),
      actualStart,
      actualEnd: Math.max(actualEnd, actualStart + 2),
      actualProgress: Number(task.actual_progress || 0),
      plannedQty: Number(task.matched_quantity || 0),
      actualQty: 0,
      reportedQty: 0,
      unit: task.unit || '',
      subitemId: task.subitem_id,
      quantityItem: task.quantity_item || '',
      issue: task.issue || '等待施工日志回填实际进度',
      nextAction: task.next_action || '项目经理按现场推进情况更新',
      isKey: task.is_key,
    };
  });
}
