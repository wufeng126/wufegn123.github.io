'use client';

import type { ReactNode } from 'react';
import { FileSpreadsheet, PencilLine, Plus, Save, X } from 'lucide-react';
import { DatePickerField } from './date-picker-field';
import {
  getDaysInPlanMonth,
  getLogicLabel,
  getTaskState,
  monthDateToPosition,
  positionToMonthDate,
  type EditorMode,
  type FoundationOptions,
  type PlanMonth,
  type PlanTask,
  type Project,
  type QuantitySubitem,
} from './progress-shared';

export function EditorDetailPage({
  mode,
  project,
  selectedMonth,
  task,
  tasks,
  onClose,
  onModeChange,
  onAddTask,
  onTaskSelect,
  onTaskChange,
  onSelectedTaskChange,
  foundations,
  onFoundationsChange,
  subitems,
  saving,
  onSave,
}: {
  mode: EditorMode;
  project: Project;
  selectedMonth: PlanMonth;
  task: PlanTask;
  tasks: PlanTask[];
  onClose: () => void;
  onModeChange: (mode: EditorMode) => void;
  onAddTask: () => void;
  onTaskSelect: (taskId: number) => void;
  onTaskChange: (taskId: number, patch: Partial<PlanTask>) => void;
  onSelectedTaskChange: (patch: Partial<PlanTask>) => void;
  foundations: FoundationOptions;
  onFoundationsChange: (foundations: FoundationOptions) => void;
  subitems: QuantitySubitem[];
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-muted">
      <div className="mx-auto flex min-h-screen w-full max-w-[1440px] flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="sticky top-0 z-10 rounded-lg border border-border bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="text-xs text-muted-foreground">{project.name}</div>
              <h2 className="mt-1 text-xl font-semibold tracking-normal">
                {mode === 'plan' ? '进度计划编辑详情' : '工程量匹配详情'}
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onModeChange('plan')}
                className={`inline-flex h-9 min-w-[108px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition ${
                  mode === 'plan'
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white text-foreground hover:border-border'
                }`}
              >
                <PencilLine className="h-4 w-4" />
                编辑计划
              </button>
              <button
                type="button"
                onClick={() => onModeChange('quantity')}
                className={`inline-flex h-9 min-w-[120px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition ${
                  mode === 'quantity'
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white text-foreground hover:border-border'
                }`}
              >
                <FileSpreadsheet className="h-4 w-4" />
                工程量匹配
              </button>
              <button
                type="button"
                onClick={onAddTask}
                className="inline-flex h-9 min-w-[108px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-border bg-white px-3 text-sm font-medium text-foreground transition hover:border-border"
              >
                <Plus className="h-4 w-4" />
                新增工序
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="inline-flex h-9 min-w-[108px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-primary px-3 text-sm font-medium text-white"
              >
                <Save className="h-4 w-4" />
                {saving ? '保存中' : '保存'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-white text-muted-foreground transition hover:border-border hover:text-foreground"
                aria-label="关闭编辑详情"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <ProjectFoundationPanel foundations={foundations} onChange={onFoundationsChange} />

        <div className="grid flex-1 grid-cols-1 gap-4 py-4 xl:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="rounded-lg border border-border bg-white p-3 shadow-sm xl:sticky xl:top-24 xl:self-start">
            <div className="px-1 pb-2 text-sm font-semibold text-foreground">工序列表</div>
            <div className="space-y-2">
              {tasks.map((item) => {
                const state = getTaskState(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTaskSelect(item.id)}
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      item.id === task.id
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-white text-foreground hover:border-border'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{item.floor} {item.process}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${
                          item.id === task.id ? 'bg-white/15 text-white' : state.className
                        }`}
                      >
                        {state.label}
                      </span>
                    </div>
                    <div className={`mt-1 text-xs ${item.id === task.id ? 'text-white/65' : 'text-muted-foreground'}`}>
                      {item.wbs} · {item.phase} · {getLogicLabel(item.logic)}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="rounded-lg border border-border bg-white p-4 shadow-sm">
            {mode === 'plan' ? (
              <PlanEditor task={task} selectedMonth={selectedMonth} foundations={foundations} onChange={onSelectedTaskChange} />
            ) : (
              <QuantityEditor
                tasks={tasks}
                selectedTaskId={task.id}
                subitems={subitems}
                onSelect={onTaskSelect}
                onChange={onTaskChange}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export function ProjectFoundationPanel({
  foundations,
  onChange,
}: {
  foundations: FoundationOptions;
  onChange: (foundations: FoundationOptions) => void;
}) {
  function updateList(key: keyof FoundationOptions, value: string) {
    onChange({
      ...foundations,
      [key]: value
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean),
    });
  }

  return (
    <section className="mt-4 rounded-lg border border-border bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="text-sm font-semibold text-foreground">当前项目基础信息</div>
          <div className="mt-1 text-sm text-muted-foreground">
            先维护楼栋、楼层和工序库，后续编辑月计划时直接下拉选择，施工日志也按这些基础项自动带出。
          </div>
        </div>
        <button type="button" className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-white px-3 text-sm font-medium text-foreground">
          <Plus className="h-4 w-4" />
          保存时同步基础项
        </button>
      </div>
      <div className="mt-4 grid gap-3 xl:grid-cols-3">
        <FoundationGroup title="楼栋 / 区段" items={foundations.areas} value={foundations.areas.join('\n')} onChange={(value) => updateList('areas', value)} />
        <FoundationGroup title="层数 / 区段" items={foundations.floors} value={foundations.floors.join('\n')} onChange={(value) => updateList('floors', value)} />
        <FoundationGroup title="工序库" items={foundations.processes} value={foundations.processes.join('\n')} onChange={(value) => updateList('processes', value)} />
      </div>
    </section>
  );
}

export function FoundationGroup({
  title,
  items,
  value,
  onChange,
}: {
  title: string;
  items: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/50 p-3">
      <div className="mb-2 text-xs font-medium text-muted-foreground">{title}</div>
      <div className="flex flex-wrap gap-2">
        {items.slice(0, 7).map((item) => (
          <span key={item} className="rounded-md border border-border bg-white px-2.5 py-1 text-xs text-foreground">
            {item}
          </span>
        ))}
      </div>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-3 min-h-[92px] w-full resize-y rounded-lg border border-border bg-white px-3 py-2 text-xs leading-5 text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
      />
    </div>
  );
}

export function PlanEditor({
  task,
  selectedMonth,
  foundations,
  onChange,
}: {
  task: PlanTask;
  selectedMonth: PlanMonth;
  foundations: FoundationOptions;
  onChange: (patch: Partial<PlanTask>) => void;
}) {
  const durationDays = Math.max(1, Math.round(((task.planEnd - task.planStart) / 100) * 31));
  const planStartDate = task.planStartDate || positionToMonthDate(task.planStart, selectedMonth);
  const planEndDate = task.planEndDate || positionToMonthDate(task.planEnd, selectedMonth);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 rounded-lg bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="text-xs font-medium text-muted-foreground">当前编辑计划条</div>
          <div className="mt-1 truncate text-base font-semibold text-foreground">
            {task.wbs} · {task.area} {task.floor} {task.process}
          </div>
        </div>
        <div className="inline-flex h-9 shrink-0 items-center rounded-lg border border-border bg-white px-3 text-sm font-semibold text-foreground">
          计划工期约 {durationDays} 天
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_1fr_0.85fr]">
        <div className="rounded-lg border border-border p-4">
          <PlanSectionTitle title="计划基础项" subtitle="从当前项目基础信息中选择，减少手写和错字" />
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextInput label="WBS 编号" value={task.wbs} onChange={(value) => onChange({ wbs: value })} />
            <SelectInput label="施工阶段" value={task.phase} options={foundations.phases} onChange={(value) => onChange({ phase: value })} />
            <SelectInput label="楼栋 / 区段" value={task.area} options={foundations.areas} onChange={(value) => onChange({ area: value })} />
            <SelectInput label="层数 / 区段" value={task.floor} options={foundations.floors} onChange={(value) => onChange({ floor: value })} />
            <div className="sm:col-span-2">
              <SelectInput label="工序名称" value={task.process} options={foundations.processes} onChange={(value) => onChange({ process: value })} />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-border p-4">
          <PlanSectionTitle title="计划排程" subtitle="直接选择开始和结束日期，甘特图自动生成计划条" />
          <div className="mt-3 space-y-3">
            <DatePickerField
              label="计划开始日期"
              value={planStartDate}
              min={`${selectedMonth.id}-01`}
              max={`${selectedMonth.id}-${String(getDaysInPlanMonth(selectedMonth.id)).padStart(2, '0')}`}
              onChange={(value) => onChange({
                yearMonth: value.slice(0, 7),
                planStartDate: value,
                planStart: Math.min(monthDateToPosition(value, selectedMonth), task.planEnd - 4),
              })}
            />
            <DatePickerField
              label="计划结束日期"
              value={planEndDate}
              min={`${selectedMonth.id}-01`}
              max={`${selectedMonth.id}-${String(getDaysInPlanMonth(selectedMonth.id)).padStart(2, '0')}`}
              onChange={(value) => onChange({
                yearMonth: value.slice(0, 7),
                planEndDate: value,
                planEnd: Math.max(monthDateToPosition(value, selectedMonth), task.planStart + 4),
              })}
            />
            <div className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground">
              当前计划：{planStartDate} 至 {planEndDate}，约 {durationDays} 天
            </div>
            <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs leading-5 text-muted-foreground">
              保存后会同步刷新上方计划条，施工日志按日期自动带出这个时间段内的工序。
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-border p-4">
          <PlanSectionTitle title="关系与责任" subtitle="用直白的话说明什么时候开始、谁来负责" />
          <div className="mt-3 space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs text-muted-foreground">施工关系</span>
              <select
                value={task.logic}
                onChange={(event) => onChange({ logic: event.target.value as PlanTask['logic'] })}
                className="h-10 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="FS">上一道完成后开始</option>
                <option value="SS">可与上一道同步推进</option>
                <option value="FF">需要与上一道同步完成</option>
              </select>
            </label>
            <SelectInput label="开始条件" value={task.dependency} options={foundations.dependencies} onChange={(value) => onChange({ dependency: value })} />
            <SelectInput label="责任说明" value={task.ownerRole} options={foundations.responsibilities} onChange={(value) => onChange({ ownerRole: value })} />
            <label className="flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm text-foreground">
              <input
                type="checkbox"
                checked={Boolean(task.isKey)}
                onChange={(event) => onChange({ isKey: event.target.checked })}
                className="h-4 w-4 accent-primary"
              />
              设为关键节点
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PlanSectionTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <div className="text-sm font-semibold text-foreground">{title}</div>
      <div className="mt-1 text-xs text-muted-foreground">{subtitle}</div>
    </div>
  );
}

export function QuantityEditor({
  tasks,
  selectedTaskId,
  subitems,
  onSelect,
  onChange,
}: {
  tasks: PlanTask[];
  selectedTaskId: number;
  subitems: QuantitySubitem[];
  onSelect: (taskId: number) => void;
  onChange: (taskId: number, patch: Partial<PlanTask>) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[1080px] divide-y divide-border/70 rounded-lg border border-border">
        <div className="grid grid-cols-[210px_minmax(520px,1fr)_160px_100px] gap-3 bg-muted/50 px-4 py-3 text-xs font-medium text-muted-foreground">
          <div>楼层工序</div>
          <div>匹配清单项</div>
          <div className="text-right">匹配量</div>
          <div className="text-right">单位</div>
        </div>
        {tasks.map((task) => {
          const selectedSubitem = subitems.find((subitem) => subitem.id === task.subitemId);
          return (
          <div
            key={task.id}
            onClick={() => onSelect(task.id)}
            className={`grid w-full grid-cols-[210px_minmax(520px,1fr)_160px_100px] items-center gap-3 px-4 py-3 text-left ${
              task.id === selectedTaskId ? 'bg-accent' : 'bg-white'
            }`}
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-foreground">{task.floor} {task.process}</div>
              <div className="text-xs text-muted-foreground">{task.wbs}</div>
            </div>
            <select
              value={selectedSubitem?.id || task.subitemId || ''}
              onChange={(event) => {
                const subitemId = Number(event.target.value);
                const subitem = subitems.find((item) => item.id === subitemId);
                onChange(task.id, {
                  subitemId: subitem?.id || null,
                  quantityItem: subitem?.subitem_name || '',
                  unit: subitem?.unit || task.unit,
                });
              }}
              onClick={(event) => event.stopPropagation()}
              className="h-10 w-full rounded-lg border border-border bg-white px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="">请选择报量清单子目</option>
              {subitems.map((subitem) => (
                <option key={subitem.id} value={subitem.id}>
                  {subitem.subitem_name}（{Number(subitem.budget_quantity || 0).toLocaleString()} {subitem.unit || task.unit || '单位'}）
                </option>
              ))}
            </select>
            <EditableNumberCell value={task.plannedQty} onChange={(value) => onChange(task.id, { plannedQty: value })} />
            <EditableTextCell compact value={task.unit} onChange={(value) => onChange(task.id, { unit: value })} />
          </div>
          );
        })}
      </div>
    </div>
  );
}

export function ProjectPill({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <span className={`inline-flex h-9 items-center gap-1 rounded-lg border px-3 ${danger ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-border bg-muted/50 text-foreground'}`}>
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </span>
  );
}

export function ViewButton({ active = false, icon, label }: { active?: boolean; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 font-medium transition ${
        active
          ? 'border-primary bg-primary text-white'
          : 'border-border bg-white text-muted-foreground hover:border-border hover:text-foreground'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

export function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-2.5 py-1 text-muted-foreground">
      <span className={`h-2 w-2 rounded-full ${color}`} />
      {label}
    </span>
  );
}

export function Detail({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className={`rounded-lg border p-3 ${danger ? 'border-rose-200 bg-rose-50' : 'border-border bg-muted/50'}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 font-semibold ${danger ? 'text-rose-700' : 'text-foreground'}`}>{value}</div>
    </div>
  );
}

export function Panel({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
        {icon}
        {title}
      </div>
      {children}
    </section>
  );
}

export function QuantityReadLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold text-foreground">{value}</span>
    </div>
  );
}

export function TextInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
      />
    </label>
  );
}

export function SelectInput({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
      >
        {options.includes(value) ? null : <option value={value}>{value}</option>}
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

export function EditableNumberCell({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <input
      type="number"
      min="0"
      step="0.1"
      value={value}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => onChange(Number(event.target.value || 0))}
      className="h-9 w-full rounded-md border border-border bg-white px-2 text-right text-sm font-semibold text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
    />
  );
}

export function EditableTextCell({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  return (
    <input
      value={value}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => onChange(event.target.value)}
      className={`h-9 w-full rounded-md border border-border bg-white px-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 ${
        compact ? 'text-right font-semibold' : ''
      }`}
    />
  );
}
