'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FileSpreadsheet,
  Layers3,
  Link2,
  PencilLine,
  Plus,
} from 'lucide-react';
import { Detail, EditorDetailPage, Legend, Panel, ProjectPill, QuantityReadLine, ViewButton } from './progress-editor';
import {
  COMPARISON_STATUS_META,
  average,
  buildPlanMonths,
  clamp,
  currentMonthId,
  defaultPlanMonths,
  defaultProjectBaseInfo,
  emptyProject,
  formatQty,
  getDaysInPlanMonth,
  getLogicLabel,
  getMonthShortLabel,
  getMonthTimeline,
  getPlannedProgress,
  getStatusClass,
  getTaskState,
  initialTasks,
  mapApiTasks,
  mapFoundations,
  mapStatus,
  milestones,
  monthDateToPosition,
  positionToMonthDate,
  projects,
  taskInMonth,
  todayPosition,
  type DragState,
  type EditorMode,
  type FoundationOptions,
  type PlanTask,
  type PlanViewMode,
  type ProgressApiResponse,
  type Project,
  type QuantitySubitem,
} from './progress-shared';

export default function ProgressManagementPreview() {
  const [projectOptions, setProjectOptions] = useState<Project[]>(projects);
  const [planTasks, setPlanTasks] = useState<PlanTask[]>(initialTasks);
  const [foundationOptions, setFoundationOptions] = useState<FoundationOptions>(defaultProjectBaseInfo);
  const [quantitySubitems, setQuantitySubitems] = useState<QuantitySubitem[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState(0);
  const [selectedTaskId, setSelectedTaskId] = useState(0);
  const [planViewMode, setPlanViewMode] = useState<PlanViewMode>('month');
  const [selectedMonthId, setSelectedMonthId] = useState(currentMonthId);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>('plan');
  const [editorOpen, setEditorOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState('');
  // P0-4 任务三态对比（计划 vs 实际 vs 完成量）
  const [comparisonOpen, setComparisonOpen] = useState(true);
  const [comparisonData, setComparisonData] = useState<{ rows: any[]; summary: any } | null>(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const selectedProjectIdRef = useRef(selectedProjectId);
  const selectedMonthIdRef = useRef(selectedMonthId);

  useEffect(() => {
    selectedProjectIdRef.current = selectedProjectId;
  }, [selectedProjectId]);

  useEffect(() => {
    selectedMonthIdRef.current = selectedMonthId;
  }, [selectedMonthId]);

  // P0-4 三态对比：随项目变化加载
  useEffect(() => {
    if (!selectedProjectId) return;
    void loadProgressComparison(selectedProjectId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  const loadProgressComparison = async (projectId: number) => {
    setComparisonLoading(true);
    try {
      const response = await fetch(`/api/progress-management/comparison?project_id=${projectId}`, { credentials: 'include' });
      const json = await response.json();
      if (response.ok && json && !json.error) {
        setComparisonData({ rows: json.rows || [], summary: json.summary });
      } else {
        console.error('加载三态对比失败:', json?.error || response.statusText);
        setComparisonData(null);
      }
    } catch (error) {
      console.error('加载三态对比失败:', error);
      setComparisonData(null);
    } finally {
      setComparisonLoading(false);
    }
  };

  const planMonths = useMemo(() => buildPlanMonths(planTasks), [planTasks]);
  const selectedProject = projectOptions.find((project) => project.id === selectedProjectId) || projectOptions[0] || emptyProject;
  const effectiveSelectedMonthId = planMonths.some((month) => month.id === selectedMonthId)
    ? selectedMonthId
    : planMonths[0]?.id || defaultPlanMonths[0].id;
  const selectedMonth = planMonths.find((month) => month.id === effectiveSelectedMonthId) || planMonths[0] || defaultPlanMonths[0];
  const projectTasks = useMemo(
    () => planTasks.filter((task) => task.projectId === selectedProject.id),
    [planTasks, selectedProject.id],
  );
  const displayedTasks = useMemo(
    () => (planViewMode === 'overall' ? projectTasks : projectTasks.filter((task) => taskInMonth(task, selectedMonth))),
    [planViewMode, projectTasks, selectedMonth],
  );
  const currentTimeline = planViewMode === 'overall' ? planMonths.map((month) => getMonthShortLabel(month.id)) : getMonthTimeline(selectedMonth.id);
  const projectMilestones = useMemo(
    () => milestones.filter((milestone) => milestone.projectId === selectedProject.id),
    [selectedProject.id],
  );
  const selectedTask = projectTasks.find((task) => task.id === selectedTaskId) || projectTasks[0] || {
    id: 0,
    projectId: selectedProject.id,
    yearMonth: selectedMonth.id,
    wbs: '',
    phase: foundationOptions.phases[0] || '',
    area: foundationOptions.areas[0] || '',
    floor: foundationOptions.floors[0] || '',
    process: foundationOptions.processes[0] || '',
    ownerRole: foundationOptions.responsibilities[0] || '',
    dependency: foundationOptions.dependencies[0] || '',
    logic: 'FS',
    planStartDate: `${selectedMonth.id}-01`,
    planEndDate: `${selectedMonth.id}-${String(Math.min(7, getDaysInPlanMonth(selectedMonth.id))).padStart(2, '0')}`,
    actualStartDate: `${selectedMonth.id}-01`,
    actualEndDate: `${selectedMonth.id}-01`,
    planStart: selectedMonth.range[0],
    planEnd: Math.min(selectedMonth.range[1], selectedMonth.range[0] + 8),
    actualStart: selectedMonth.range[0],
    actualEnd: Math.min(selectedMonth.range[1], selectedMonth.range[0] + 2),
    actualProgress: 0,
    plannedQty: 0,
    actualQty: 0,
    reportedQty: 0,
    unit: '',
    subitemId: null,
    quantityItem: '',
    issue: '暂无进度计划',
    nextAction: '点击新增工序开始编制计划',
  };
  const selectedTaskState = getTaskState(selectedTask);
  const plannedProgress = average(projectTasks.map(getPlannedProgress));
  const actualProgress = average(projectTasks.map((task) => task.actualProgress));
  const delayDays = Math.max(0, Math.round((selectedTask.actualEnd - selectedTask.planEnd) / 2));
  const activePeriodTasks = projectTasks.filter((task) => task.planStart <= todayPosition && task.planEnd >= todayPosition);
  const todayDate = new Date().toISOString().slice(0, 10);
  const selectedTaskLogHref = `/construction-logs/new?project_id=${selectedProject.id}&date=${todayDate}&progress_task_id=${selectedTask.id}`;
  const phaseGroups = useMemo(
    () =>
      displayedTasks.reduce<Array<{ phase: string; tasks: PlanTask[] }>>((groups, task) => {
        const group = groups.find((item) => item.phase === task.phase);
        if (group) {
          group.tasks.push(task);
        } else {
          groups.push({ phase: task.phase, tasks: [task] });
        }
        return groups;
      }, []),
    [displayedTasks],
  );

  const loadProgressData = useCallback(async (projectId?: number) => {
    const activeProjectId = projectId ?? selectedProjectIdRef.current;
    const activeMonthId = selectedMonthIdRef.current;
    setLoading(true);
    setApiError('');
    try {
      const response = await fetch(`/api/progress-management${activeProjectId ? `?project_id=${activeProjectId}` : ''}`, {
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || '查询进度计划失败');
      }

      const data = result as ProgressApiResponse;
      const nextProjects = data.projects.map((project) => ({
        id: project.id,
        name: project.name,
        manager: '项目经理',
        budgeter: '预算员',
        status: mapStatus(project.status),
        currentPeriod: '',
      }));
      const nextFoundations = mapFoundations(data.foundations);
      const baseTasks = data.tasks.map((task) => ({
        ...task,
        year_month: task.year_month || task.plan_start_date?.slice(0, 7) || activeMonthId,
      }));
      const nextMonths = buildPlanMonths(baseTasks.map((task) => ({
        id: task.id,
        projectId: task.project_id,
        yearMonth: task.year_month,
        planStartDate: task.plan_start_date,
        planEndDate: task.plan_end_date,
        wbs: '',
        phase: '',
        area: '',
        floor: '',
        process: '',
        ownerRole: '',
        dependency: '',
        logic: 'FS',
        planStart: 0,
        planEnd: 0,
        actualStart: 0,
        actualEnd: 0,
        actualProgress: 0,
        plannedQty: 0,
        actualQty: 0,
        reportedQty: 0,
        unit: '',
        quantityItem: '',
        issue: '',
        nextAction: '',
      })));
      const nextTasks = mapApiTasks(baseTasks, nextMonths);
      const nextSelectedProjectId = data.selectedProjectId || nextProjects[0]?.id || activeProjectId || 0;
      const firstTask = nextTasks.find((task) => task.projectId === nextSelectedProjectId);

      setProjectOptions(nextProjects);
      setFoundationOptions(nextFoundations);
      setQuantitySubitems(data.subitems || []);
      setPlanTasks(nextTasks);
      setSelectedProjectId(nextSelectedProjectId);
      if (firstTask) {
        setSelectedTaskId(firstTask.id);
        setSelectedMonthId(firstTask.yearMonth || nextMonths[0]?.id || activeMonthId);
      } else {
        setSelectedTaskId(0);
        setSelectedMonthId(nextMonths[0]?.id || activeMonthId);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '查询进度计划失败';
      setApiError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProgressData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProgressData]);

  async function saveProgressData() {
    if (!selectedProject.id) {
      setApiError('Please select a project before saving the progress plan.');
      return;
    }

    setSaving(true);
    setApiError('');
    try {
      const tasks = projectTasks.map((task) => {
        const taskMonth = planMonths.find((month) => month.id === (task.yearMonth || selectedMonth.id)) || selectedMonth;
        const planStartDate = task.planStartDate || positionToMonthDate(task.planStart, taskMonth);
        const planEndDate = task.planEndDate || positionToMonthDate(task.planEnd, taskMonth);

        return {
          id: task.id > 0 ? task.id : undefined,
          year_month: (task.yearMonth || planStartDate.slice(0, 7)),
          wbs: task.wbs,
          phase: task.phase,
          area: task.area,
          floor: task.floor,
          process: task.process,
          owner_role: task.ownerRole,
          dependency: task.dependency,
          logic: task.logic,
          plan_start_date: planStartDate,
          plan_end_date: planEndDate,
          actual_start_date: task.actualStartDate || positionToMonthDate(task.actualStart, taskMonth),
          actual_end_date: task.actualEndDate || positionToMonthDate(task.actualEnd, taskMonth),
          actual_progress: task.actualProgress,
          issue: task.issue,
          next_action: task.nextAction,
          is_key: Boolean(task.isKey),
          subitem_id: task.subitemId || null,
          quantity_item: task.quantityItem,
          matched_quantity: task.plannedQty,
          unit: task.unit,
        };
      });

      const response = await fetch('/api/progress-management', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: selectedProject.id,
          foundations: {
            area: foundationOptions.areas,
            floor: foundationOptions.floors,
            phase: foundationOptions.phases,
            process: foundationOptions.processes,
            dependency: foundationOptions.dependencies,
            responsibility: foundationOptions.responsibilities,
          },
          tasks,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || '保存进度计划失败');
      }
      await loadProgressData(selectedProject.id);
      setEditorOpen(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : '保存进度计划失败';
      setApiError(message);
    } finally {
      setSaving(false);
    }
  }

  function updateTask(taskId: number, patch: Partial<PlanTask>) {
    setPlanTasks((currentTasks) =>
      currentTasks.map((task) => (task.id === taskId ? { ...task, ...patch } : task)),
    );
  }

  function updateSelectedTask(patch: Partial<PlanTask>) {
    updateTask(selectedTask.id, patch);
  }

  function addTask() {
    if (!selectedProject.id) {
      setApiError('Please select a project before adding a task.');
      return;
    }

    const nextId = Math.min(-1, ...planTasks.map((task) => task.id)) - 1;
    const monthStart = `${selectedMonth.id}-01`;
    const monthEnd = `${selectedMonth.id}-${String(Math.min(7, getDaysInPlanMonth(selectedMonth.id))).padStart(2, '0')}`;
    const defaultArea = foundationOptions.areas[0] || '';
    const defaultFloor = foundationOptions.floors[0] || '';
    const defaultPhase = foundationOptions.phases[0] || '';
    const defaultProcess = foundationOptions.processes[0] || '';
    const nextTask: PlanTask = {
      id: nextId,
      projectId: selectedProject.id,
      yearMonth: selectedMonth.id,
      wbs: `${selectedProject.id}.1.${String(projectTasks.length + 1).padStart(2, '0')}`,
      phase: defaultPhase,
      area: defaultArea,
      floor: defaultFloor,
      process: defaultProcess,
      ownerRole: foundationOptions.responsibilities[0] || '项目经理负责协调现场资源',
      dependency: selectedTask ? `${selectedTask.floor}${selectedTask.process}完成` : foundationOptions.dependencies[0] || '上一道工序完成',
      logic: 'FS',
      planStartDate: monthStart,
      planEndDate: monthEnd,
      actualStartDate: monthStart,
      actualEndDate: monthStart,
      planStart: monthDateToPosition(monthStart, selectedMonth),
      planEnd: monthDateToPosition(monthEnd, selectedMonth),
      actualStart: monthDateToPosition(monthStart, selectedMonth),
      actualEnd: monthDateToPosition(monthStart, selectedMonth) + 2,
      actualProgress: 0,
      plannedQty: 0,
      actualQty: 0,
      reportedQty: 0,
      unit: '',
      subitemId: null,
      quantityItem: '',
      issue: '新建计划，等待施工日志回填',
      nextAction: '项目经理确认计划时间，预算员匹配工程量',
    };

    setPlanTasks((currentTasks) => [...currentTasks, nextTask]);
    setSelectedTaskId(nextTask.id);
    setEditorMode('plan');
    setEditorOpen(true);
  }

  function beginDrag(event: PointerEvent<HTMLDivElement>, task: PlanTask, kind: 'plan' | 'actual') {
    event.preventDefault();
    event.stopPropagation();
    const timelineCell = event.currentTarget.closest('[data-timeline-cell="true"]') as HTMLElement | null;
    const width = timelineCell?.getBoundingClientRect().width || 1;
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedTaskId(task.id);
    setDragState({
      taskId: task.id,
      kind,
      pointerStartX: event.clientX,
      start: kind === 'plan' ? task.planStart : task.actualStart,
      end: kind === 'plan' ? task.planEnd : task.actualEnd,
      width,
    });
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (!dragState) return;
    event.preventDefault();
    event.stopPropagation();
    const duration = dragState.end - dragState.start;
    const delta = ((event.clientX - dragState.pointerStartX) / dragState.width) * 100;
    const nextStart = clamp(dragState.start + delta, 0, 100 - duration);
    const nextEnd = nextStart + duration;

    updateTask(
      dragState.taskId,
      dragState.kind === 'plan'
        ? { planStart: nextStart, planEnd: nextEnd }
        : { actualStart: nextStart, actualEnd: nextEnd },
    );
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (!dragState) return;
    event.preventDefault();
    event.stopPropagation();
    setDragState(null);
  }

  return (
    <main className="min-h-full bg-transparent text-foreground">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 p-3 sm:p-4 md:p-6">
        <header className="rounded-xl border border-border bg-white px-4 py-4 shadow-sm sm:px-5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0">
              <div className="text-xs text-muted-foreground">施工管理 / 进度计划</div>
              <h1 className="mt-1 text-2xl font-semibold tracking-normal">月计划编排与项目总计划</h1>
            </div>

            <div className="grid gap-3 lg:grid-cols-[380px_auto] lg:items-end">
              <label className="relative block">
                <span className="mb-1 block text-xs text-muted-foreground">选择项目</span>
                <select
                  value={selectedProjectId}
                  onChange={(event) => {
                    const nextProjectId = Number(event.target.value);
                    const firstTask = planTasks.find((task) => task.projectId === nextProjectId);
                    setSelectedProjectId(nextProjectId);
                    if (firstTask) setSelectedTaskId(firstTask.id);
                    void loadProgressData(nextProjectId);
                  }}
                  className="h-11 w-full appearance-none rounded-lg border border-border bg-white px-3 pr-10 text-sm font-medium text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  {projectOptions.length === 0 ? (
                    <option value={0}>暂无可用项目</option>
                  ) : (
                    projectOptions.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 text-muted-foreground" />
              </label>

              <div className="flex flex-wrap gap-2 text-xs">
                <ProjectPill label="计划" value={`${plannedProgress}%`} />
                <ProjectPill label="实际" value={`${actualProgress}%`} />
                <ProjectPill
                  label="偏差"
                  value={`${actualProgress - plannedProgress}%`}
                  danger={actualProgress < plannedProgress}
                />
                <span className={`inline-flex h-9 items-center rounded-lg border px-3 font-medium ${getStatusClass(selectedProject.status)}`}>
                  {selectedProject.status}
                </span>
              </div>
            </div>
          </div>
        </header>

        {(loading || apiError) && (
          <div className={`rounded-lg border px-4 py-3 text-sm ${
            apiError ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-primary/20 bg-accent text-primary'
          }`}>
            {apiError || '正在读取真实项目进度数据...'}
          </div>
        )}

        {/* P0-4 任务三态对比：计划（时间推算）vs 实际（施工日志）vs 完成量（工程量匹配） */}
        <section className="rounded-lg border border-border bg-white px-4 py-3 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <button
              type="button"
              onClick={() => setComparisonOpen(open => !open)}
              className="flex items-center gap-2 text-left"
            >
              <ClipboardList className="h-4 w-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">任务三态对比</span>
              <span className="text-xs text-muted-foreground">计划（时间推算）· 实际（施工日志）· 完成量（工程量匹配）</span>
              <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${comparisonOpen ? 'rotate-180' : ''}`} />
            </button>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {comparisonData?.summary && (
                <>
                  <span className="rounded-lg border border-border bg-muted/50 px-2.5 py-1 text-muted-foreground">任务 {comparisonData.summary.task_count} 项</span>
                  <span className={`rounded-lg border px-2.5 py-1 font-medium ${
                    (comparisonData.summary.lagging_count + comparisonData.summary.overdue_count) > 0
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}>
                    滞后 {comparisonData.summary.lagging_count} · 逾期 {comparisonData.summary.overdue_count}
                  </span>
                  <span className="rounded-lg border border-border bg-muted/50 px-2.5 py-1 text-muted-foreground">
                    平均 {comparisonData.summary.avg_actual_percent}% / 计划 {comparisonData.summary.avg_plan_percent}%
                  </span>
                </>
              )}
            </div>
          </div>

          {comparisonOpen && (
            <div className="mt-3">
              {comparisonLoading && !comparisonData ? (
                <div className="rounded-lg bg-muted/50 px-3 py-6 text-center text-sm text-muted-foreground">正在读取三态对比数据...</div>
              ) : comparisonData && comparisonData.rows.length > 0 ? (
                <div className="table-sticky max-h-[68vh] overflow-auto">
                  <table className="w-full min-w-[860px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">任务</th>
                        <th className="py-2 pr-3 font-medium">计划区间</th>
                        <th className="py-2 pr-3 text-right font-medium">计划%</th>
                        <th className="py-2 pr-3 text-right font-medium">实际%</th>
                        <th className="py-2 pr-3 text-right font-medium">滞后</th>
                        <th className="py-2 pr-3 text-right font-medium">计划量</th>
                        <th className="py-2 pr-3 text-right font-medium">完成量</th>
                        <th className="py-2 text-center font-medium">状态</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonData.rows.map((row: any) => {
                        const statusMeta = COMPARISON_STATUS_META[row.status] || COMPARISON_STATUS_META.not_started;
                        return (
                          <tr key={row.task_id} className="border-b border-border/60 last:border-0">
                            <td className="py-2 pr-3">
                              <span className="block font-medium text-foreground">{row.label}</span>
                              {row.wbs && <span className="block text-xs text-muted-foreground">WBS {row.wbs}</span>}
                            </td>
                            <td className="whitespace-nowrap py-2 pr-3 text-muted-foreground">{row.plan_start_date} 至 {row.plan_end_date}</td>
                            <td className="py-2 pr-3 text-right text-muted-foreground">{row.plan_percent}%</td>
                            <td className={`py-2 pr-3 text-right font-medium ${row.actual_percent >= 100 ? 'text-emerald-600' : row.lagging ? 'text-rose-600' : 'text-foreground'}`}>
                              {row.actual_percent}%
                            </td>
                            <td className={`py-2 pr-3 text-right ${row.lag_points < 0 ? 'font-medium text-rose-600' : 'text-muted-foreground'}`}>
                              {row.lag_points > 0 ? `+${row.lag_points}` : row.lag_points}
                            </td>
                            <td className="whitespace-nowrap py-2 pr-3 text-right text-muted-foreground">{row.planned_qty} {row.unit || ''}</td>
                            <td className="whitespace-nowrap py-2 pr-3 text-right text-emerald-600">{row.actual_qty} {row.unit || ''}</td>
                            <td className="py-2 text-center">
                              <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${statusMeta.className}`}>
                                {statusMeta.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-lg bg-muted/50 px-3 py-6 text-center text-sm text-muted-foreground">暂无进度任务，可先在下方编排月计划</div>
              )}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-border bg-white px-4 py-3 shadow-sm">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <div className="text-sm font-semibold text-foreground">按月编计划，自动汇总成总计划</div>
              <div className="mt-1 text-sm text-muted-foreground">
                项目经理每月维护楼层工序计划；系统按月份汇总，形成项目总甘特图。
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPlanViewMode('month')}
                className={`h-9 rounded-lg border px-3 text-sm font-medium transition ${
                  planViewMode === 'month'
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white text-foreground hover:border-primary/30 hover:text-primary'
                }`}
              >
                月计划编辑
              </button>
              <button
                type="button"
                onClick={() => setPlanViewMode('overall')}
                className={`h-9 rounded-lg border px-3 text-sm font-medium transition ${
                  planViewMode === 'overall'
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white text-foreground hover:border-primary/30 hover:text-primary'
                }`}
              >
                项目总计划
              </button>
            </div>
          </div>

          <div className="mt-3 grid gap-2 lg:grid-cols-3">
            {planMonths.map((month) => {
              const active = planViewMode === 'month' && selectedMonth.id === month.id;
              const count = projectTasks.filter((task) => taskInMonth(task, month)).length;
              return (
                <button
                  key={month.id}
                  type="button"
                  onClick={() => {
                    setPlanViewMode('month');
                    setSelectedMonthId(month.id);
                    const firstTask = projectTasks.find((task) => taskInMonth(task, month));
                    if (firstTask) setSelectedTaskId(firstTask.id);
                  }}
                  className={`rounded-xl border p-3 text-left shadow-sm transition ${
                    active ? 'border-primary/30 bg-accent' : 'border-border bg-white hover:border-primary/30 hover:bg-accent/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{month.label}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs text-muted-foreground">{count} 项</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{month.period}</div>
                  <div className="mt-2 text-sm text-foreground">{month.focus}</div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="grid min-h-[690px] grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_390px]">
          <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-border px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{selectedProject.name}</h2>
                  <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                    {planViewMode === 'overall' ? '项目全周期总计划' : selectedMonth.period}
                  </span>
                  <span className="rounded-md bg-accent px-2 py-1 text-xs font-medium text-primary">
                    {planViewMode === 'overall' ? '各月计划自动汇总' : `${selectedMonth.label}可编辑`}
                  </span>
                </div>
                <div className="mt-1 text-sm text-muted-foreground">
                  项目经理编计划：{selectedProject.manager} / 预算员匹配工程量：{selectedProject.budgeter}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedProject.id) {
                      setApiError('Please select a project before editing the plan.');
                      return;
                    }
                    setEditorMode('plan');
                    setEditorOpen(true);
                  }}
                  disabled={!selectedProject.id}
                  className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition ${
                    editorMode === 'plan'
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-white text-foreground hover:border-border'
                  } ${!selectedProject.id ? 'cursor-not-allowed opacity-60' : ''
                  }`}
                >
                  <PencilLine className="h-4 w-4" />
                  编辑计划
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedProject.id) {
                      setApiError('Please select a project before matching quantities.');
                      return;
                    }
                    setEditorMode('quantity');
                    setEditorOpen(true);
                  }}
                  disabled={!selectedProject.id}
                  className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition ${
                    editorMode === 'quantity'
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-white text-foreground hover:border-border'
                  } ${!selectedProject.id ? 'cursor-not-allowed opacity-60' : ''
                  }`}
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  工程量匹配
                </button>
                <button
                  type="button"
                  onClick={addTask}
                  disabled={!selectedProject.id}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-white px-3 text-sm font-medium text-foreground transition hover:border-border disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  新增工序
                </button>
              </div>
            </div>

            <div className="border-b border-border bg-muted/50 px-4 py-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2 text-xs">
                  <ViewButton active icon={<Layers3 className="h-3.5 w-3.5" />} label="甘特图" />
                  <ViewButton icon={<ClipboardList className="h-3.5 w-3.5" />} label="工序台账" />
                  <ViewButton icon={<CalendarClock className="h-3.5 w-3.5" />} label="关键节点" />
                  <ViewButton icon={<FileSpreadsheet className="h-3.5 w-3.5" />} label="工程量匹配" />
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Legend color="bg-border" label="计划" />
                  <Legend color="bg-primary" label="实际" />
                  <Legend color="bg-rose-500" label="滞后" />
                  <Legend color="bg-primary" label="今日" />
                </div>
              </div>
            </div>

            <div className="overflow-auto">
              <div className="min-w-[1280px]">
                <div className="sticky top-0 z-20 grid grid-cols-[320px_minmax(720px,1fr)_120px_120px] border-b border-border bg-white px-5 py-4 text-xs font-medium text-muted-foreground shadow-[0_1px_0_rgba(15,23,42,0.04)]">
                  <div className="pt-2">WBS / 楼层工序</div>
                  <div className="relative h-20">
                    <div className="grid grid-cols-7 pr-2 text-muted-foreground">
                    {currentTimeline.map((item, index) => (
                        <span key={item} className={index === currentTimeline.length - 1 ? 'text-right pr-1' : ''}>
                          {item}
                        </span>
                      ))}
                    </div>
                    <div
                      className="absolute top-7 z-10 -translate-x-1/2 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold leading-none text-white shadow-sm"
                      style={{ left: `${todayPosition}%` }}
                    >
                      今日
                    </div>
                    {projectMilestones.map((milestone) => (
                      <div
                        key={milestone.label}
                        className="absolute bottom-1 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium leading-none text-amber-700 shadow-sm"
                        style={{ left: `${milestone.position}%` }}
                      >
                        {milestone.label}
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 text-right">工程量</div>
                  <div className="pt-2 text-right">状态</div>
                </div>

                <div className="relative bg-white">
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-primary"
                    style={{ left: `calc(320px + 1.25rem + (100% - 320px - 1.25rem - 120px - 120px) * ${todayPosition / 100})` }}
                  />

                  <div className="divide-y divide-border/70">
                    {phaseGroups.length === 0 ? (
                      <div className="flex min-h-[280px] items-center justify-center px-5 py-10 text-center">
                        <div>
                          <div className="text-base font-semibold text-foreground">No progress plan yet</div>
                          <div className="mt-2 text-sm text-muted-foreground">
                            Select a real project, then edit the plan to maintain project foundations and monthly tasks.
                          </div>
                        </div>
                      </div>
                    ) : phaseGroups.map((group) => (
                      <div key={group.phase}>
                        <div className="grid grid-cols-[320px_minmax(720px,1fr)_120px_120px] items-center gap-x-3 bg-muted/50 px-5 py-3 text-xs font-medium text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
                            {group.phase}
                            <span className="rounded-full bg-white px-2 py-0.5 text-muted-foreground">{group.tasks.length} 项</span>
                          </div>
                          <div className="text-muted-foreground">计划条按日期生成，彩色条为施工日志回填的实际进度</div>
                          <div className="text-right">实际 {average(group.tasks.map((item) => item.actualProgress))}%</div>
                          <div />
                        </div>

                        {group.tasks.map((task) => {
                          const taskState = getTaskState(task);
                          const active = task.id === selectedTask.id;

                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => setSelectedTaskId(task.id)}
                              className={`grid w-full grid-cols-[320px_minmax(720px,1fr)_120px_120px] items-center gap-x-3 px-5 py-4 text-left transition hover:bg-muted/50 ${
                                active ? 'bg-accent/70 shadow-[inset_3px_0_0_var(--color-primary)]' : 'bg-white'
                              }`}
                            >
                              <div className="min-w-0 pr-4">
                                <div className="flex items-center gap-2">
                                  <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium text-foreground">{task.wbs}</span>
                                  {task.isKey ? (
                                    <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-700">关键</span>
                                  ) : null}
                                </div>
                                <div className="mt-2 truncate font-semibold text-foreground">
                                  {task.area} {task.floor} / {task.process}
                                </div>
                                <div className="mt-1 truncate text-xs text-muted-foreground">{task.quantityItem}</div>
                              </div>

                              <div className="relative h-20" data-timeline-cell="true">
                                <div className="absolute inset-x-0 top-9 h-px bg-muted" />
                                <div className="absolute inset-y-0 grid w-full grid-cols-7">
                                  {currentTimeline.map((item) => (
                                    <div key={`${task.id}-${item}`} className="border-l border-border/70 first:border-l-0" />
                                  ))}
                                </div>
                                {task.isKey ? (
                                  <div
                                    className="absolute top-2 h-4 w-4 -translate-x-1/2 rotate-45 rounded-[3px] border border-amber-300 bg-amber-100 shadow-sm"
                                    style={{ left: `${task.planEnd}%` }}
                                    title="关键节点"
                                  />
                                ) : null}

                                <div
                                  className="absolute top-6 flex h-7 min-w-[96px] items-center rounded-md border border-border bg-white px-2.5 text-[11px] font-semibold text-foreground shadow-sm transition hover:border-muted-foreground/40"
                                  style={{
                                    left: `${task.planStart}%`,
                                    width: `${Math.max(8, task.planEnd - task.planStart)}%`,
                                  }}
                                  title={`${task.floor} ${task.process}：在编辑详情中选择计划日期`}
                                >
                                  <span className="absolute -left-1 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-white bg-muted-foreground/30 shadow" />
                                  <span className="block min-w-0 truncate pl-1">{task.floor} {task.process}</span>
                                  <span className="absolute -right-1 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-white bg-muted-foreground/30 shadow" />
                                </div>

                                <div
                                  className={`absolute top-12 flex h-5 min-w-[54px] cursor-grab items-center rounded-full px-2 text-[10px] font-semibold text-white shadow-sm transition active:cursor-grabbing ${taskState.actualBar}`}
                                  style={{
                                    left: `${task.actualStart}%`,
                                    width: `${Math.max(5, task.actualEnd - task.actualStart)}%`,
                                  }}
                                  title="拖动调整实际时间"
                                  onPointerDown={(event) => beginDrag(event, task, 'actual')}
                                  onPointerMove={moveDrag}
                                  onPointerUp={endDrag}
                                  onPointerCancel={endDrag}
                                >
                                  <span className="block min-w-0 truncate">{task.actualProgress}%</span>
                                </div>
                              </div>

                              <div className="text-right">
                                <span className="inline-flex whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                                  已匹配
                                </span>
                              </div>

                              <div className="text-right">
                                <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${taskState.className}`}>
                                  {taskState.label}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-border bg-muted/50 px-4 py-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                {projectMilestones.map((milestone) => (
                  <span key={milestone.label} className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    {milestone.label} {milestone.position}%
                  </span>
                ))}
              </div>
            </div>
          </div>

          <aside className="rounded-lg border border-border bg-white shadow-sm">
            <div className="border-b border-border p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-muted-foreground">当前选中任务</div>
                  <h3 className="mt-1 text-xl font-semibold">
                    {selectedTask.area} {selectedTask.floor} {selectedTask.process}
                  </h3>
                </div>
                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${selectedTaskState.className}`}>
                  {selectedTaskState.label}
                </span>
              </div>
            </div>

            <div className="space-y-4 p-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Detail label="WBS" value={selectedTask.wbs} />
                <Detail label="施工关系" value={getLogicLabel(selectedTask.logic)} />
                <Detail label="责任说明" value={selectedTask.ownerRole} />
                <Detail label="滞后天数" value={`${delayDays}天`} danger={delayDays > 0} />
              </div>

              <div className="rounded-lg border border-primary/20 bg-accent p-3 text-xs leading-5 text-primary">
                计划时间在编辑详情中选择具体日期；甘特图负责展示总计划和实际进度，不强迫用户靠拖动理解时间。
              </div>

              <Panel title="计划逻辑" icon={<Link2 className="h-4 w-4 text-primary" />}>
                <div className="rounded-lg bg-muted/50 p-3 text-sm text-foreground">
                  开始条件：{selectedTask.dependency}
                </div>
              </Panel>

              <Panel title="工程量匹配" icon={<FileSpreadsheet className="h-4 w-4 text-emerald-600" />}>
                <div className="space-y-2">
                  <QuantityReadLine label="预算匹配工程量" value={`${formatQty(selectedTask.plannedQty)} ${selectedTask.unit}`} />
                </div>
                <div className="mt-3 rounded-lg border border-border bg-muted/50 p-3 text-sm leading-6 text-muted-foreground">
                  这里仅维护工序与工程量清单的匹配量；施工日志只同步进度状态和现场情况。
                </div>
              </Panel>

              <Panel title="施工日志联动" icon={<ClipboardList className="h-4 w-4 text-indigo-600" />}>
                <p className="text-sm leading-6 text-muted-foreground">
                  项目经理提交施工日志时，系统按项目和日期自动带出当前任务，并回填实际完成进度。
                </p>
                <div className="mt-3 rounded-lg border border-border bg-muted/50 p-3">
                  <div className="mb-2 text-xs font-medium text-muted-foreground">当前日期自动带出的计划项</div>
                  <div className="flex flex-wrap gap-2">
                    {activePeriodTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className={`rounded-md border px-2 py-1 text-xs ${
                          task.id === selectedTask.id
                            ? 'border-primary bg-primary text-white'
                            : 'border-border bg-white text-muted-foreground'
                        }`}
                      >
                        {task.floor} {task.process}
                      </button>
                    ))}
                  </div>
                </div>
                <Link href={selectedTaskLogHref} className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-white">
                  写施工日志并更新进度
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Panel>

              <Panel title="偏差处理" icon={<AlertTriangle className="h-4 w-4 text-amber-600" />}>
                <div className="rounded-lg bg-muted/50 p-3">
                  <div className="text-sm font-medium text-foreground">{selectedTask.issue}</div>
                  <div className="mt-2 text-sm leading-6 text-muted-foreground">{selectedTask.nextAction}</div>
                </div>
              </Panel>
            </div>
          </aside>
        </section>

        <section className="rounded-lg border border-border bg-white px-4 py-3 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
              <div>
                <div className="font-semibold">闭环路径</div>
                <div className="mt-1 text-sm text-muted-foreground">
                  项目经理按月编辑计划，预算员匹配工程量，施工日志回填实际进度，报量管理按月统一分析是否少报或超报。
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-md bg-muted px-2.5 py-1 text-muted-foreground">计划</span>
              <span className="rounded-md bg-muted px-2.5 py-1 text-muted-foreground">日志</span>
              <span className="rounded-md bg-muted px-2.5 py-1 text-muted-foreground">报量</span>
              <span className="rounded-md bg-muted px-2.5 py-1 text-muted-foreground">偏差原因</span>
            </div>
          </div>
        </section>
      </div>

      {editorOpen && (
        <EditorDetailPage
          mode={editorMode}
          project={selectedProject}
          selectedMonth={selectedMonth}
          task={selectedTask}
          tasks={projectTasks}
          onClose={() => setEditorOpen(false)}
          onModeChange={setEditorMode}
          onAddTask={addTask}
          onTaskSelect={setSelectedTaskId}
          onTaskChange={updateTask}
          onSelectedTaskChange={updateSelectedTask}
          foundations={foundationOptions}
          onFoundationsChange={setFoundationOptions}
          subitems={quantitySubitems}
          saving={saving}
          onSave={saveProgressData}
        />
      )}
    </main>
  );
}
