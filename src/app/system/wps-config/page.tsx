'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  ClipboardList,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  ListChecks,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useConfirm } from '@/hooks/use-confirm';

interface ProjectOption {
  id: number;
  name: string;
  year?: string | number | null;
  status?: string | null;
}

interface WpsBinding {
  id: number;
  project_id: number;
  wps_project_name?: string | null;
  worksheet_name?: string | null;
  wps_document_url?: string | null;
  wps_form_id?: string | null;
  wps_sheet_id?: string | null;
  wps_table_id?: string | null;
  is_active?: boolean;
  remark?: string | null;
  last_sync_at?: string | null;
  last_sync_status?: string | null;
  last_sync_message?: string | null;
  projects?: ProjectOption | ProjectOption[] | null;
}

interface SyncLog {
  id: number;
  project_id?: number | null;
  project_name?: string | null;
  worksheet_name?: string | null;
  worker_name?: string | null;
  action?: string | null;
  status?: string | null;
  message?: string | null;
  created_at?: string | null;
  sanitized_fields?: {
    syncDetails?: {
      filledFields?: string[];
      conflictFields?: string[];
    } | null;
    duplicateSkipped?: boolean;
  } | null;
}

interface SyncLogPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface WpsFailureSample {
  workerName?: string | null;
  projectName?: string | null;
  message?: string | null;
}

interface WpsBindingSyncResult {
  bindingId?: number | null;
  projectName?: string | null;
  worksheetName?: string | null;
  status?: string | null;
  message?: string | null;
  totalRows?: number | null;
  parsed?: number | null;
  withName?: number | null;
  withIdCard?: number | null;
  withPhone?: number | null;
  withEntryDate?: number | null;
  summary?: Record<string, unknown> | null;
  failureSamples?: WpsFailureSample[];
}

interface LastSyncResult {
  title: string;
  mode?: string | null;
  message?: string | null;
  summary?: Record<string, unknown> | null;
  bindingResults: WpsBindingSyncResult[];
  createdAt: string;
}

type LogStatusFilter = 'all' | 'success' | 'warning' | 'error';

interface BindingStats {
  totalBindings: number;
  activeBindings: number;
  configuredProjects: number;
  unconfiguredProjects: number;
}

interface IntegrationInfo {
  webhookPath: string;
  tokenConfigured: boolean;
  pullCredentialConfigured: boolean;
}

interface WpsFieldMapping {
  name?: string;
  gender?: string;
  idCard?: string;
  phone?: string;
  bankCard?: string;
  entryDate?: string;
  workType?: string;
  teamName?: string;
  status?: string;
}

interface WpsConfig {
  appId: string;
  appSecretConfigured: boolean;
  documentUrl: string;
  fileId: string;
  fieldMapping: WpsFieldMapping;
  autoSyncEnabled: boolean;
  lastTestAt?: string | null;
  lastTestStatus?: string | null;
  lastTestMessage?: string | null;
}

interface WpsSheet {
  id: string;
  name: string;
  recordsCount?: number;
  fields: Array<{ id?: string; name: string; type?: string }>;
}

interface BindingForm {
  id?: number;
  projectId: string;
  wpsProjectName: string;
  worksheetName: string;
  wpsDocumentUrl: string;
  wpsFormId: string;
  wpsSheetId: string;
  wpsTableId: string;
  isActive: boolean;
  remark: string;
}

const emptyForm: BindingForm = {
  projectId: '',
  wpsProjectName: '',
  worksheetName: '',
  wpsDocumentUrl: '',
  wpsFormId: '',
  wpsSheetId: '',
  wpsTableId: '',
  isActive: true,
  remark: '',
};

const defaultConfig: WpsConfig = {
  appId: '',
  appSecretConfigured: false,
  documentUrl: '',
  fileId: '',
  fieldMapping: {
    name: '姓名',
    gender: '性别',
    idCard: '身份证号',
    phone: '联系方式',
    bankCard: '银行卡号',
    entryDate: '入场日期',
    workType: '工种',
    teamName: '班组',
    status: '人员状态',
  },
  autoSyncEnabled: true,
};

const mappingItems: Array<{ key: keyof WpsFieldMapping; label: string; required?: boolean; hint: string }> = [
  { key: 'name', label: '姓名', required: true, hint: '工人档案显示名称' },
  { key: 'idCard', label: '身份证号', required: true, hint: '唯一识别和去重依据' },
  { key: 'phone', label: '联系方式', hint: '电话或手机号' },
  { key: 'gender', label: '性别', hint: '可从身份证补充，字段可留空' },
  { key: 'bankCard', label: '银行卡号', hint: '只同步卡号，不同步照片' },
  { key: 'entryDate', label: '入场日期', hint: '用于项目调入时间' },
  { key: 'workType', label: '工种', hint: '施工日志筛选会用到' },
  { key: 'teamName', label: '班组', hint: '后续班组结算可关联' },
  { key: 'status', label: '人员状态', hint: '用于同步在场、退场、已归档等状态' },
];

function getProject(binding: WpsBinding): ProjectOption | null {
  if (!binding.projects) return null;
  return Array.isArray(binding.projects) ? binding.projects[0] : binding.projects;
}

function formatDateTime(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('zh-CN');
}

function statusBadge(status?: string | null) {
  if (status === 'success') return <Badge className="bg-green-600">成功</Badge>;
  if (status === 'warning') return <Badge variant="outline" className="border-amber-300 text-amber-700">提醒</Badge>;
  if (status === 'error') return <Badge variant="destructive">失败</Badge>;
  return <Badge variant="secondary">未同步</Badge>;
}

function actionText(action?: string | null) {
  const map: Record<string, string> = {
    created: '新增',
    updated: '更新',
    transferred: '调入',
    skipped: '跳过',
    error: '失败',
  };
  return action ? map[action] || action : '-';
}

function formatLogSyncDetails(log: SyncLog) {
  const details = log.sanitized_fields?.syncDetails;
  const parts = [
    details?.filledFields?.length ? `补齐：${details.filledFields.join('、')}` : null,
    details?.conflictFields?.length ? `差异：${details.conflictFields.join('、')}` : null,
    log.sanitized_fields?.duplicateSkipped ? '批次重复：已合并处理' : null,
  ].filter(Boolean);
  return parts.join('；');
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function numberValue(value: unknown): number {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function summaryNumber(summary: Record<string, unknown> | null | undefined, key: string): number {
  return numberValue(summary?.[key]);
}

function collectFailureSampleList(value: unknown): WpsFailureSample[] {
  if (!Array.isArray(value)) return [];
  const samples: WpsFailureSample[] = [];
  value.forEach((item) => {
    const record = asObject(item);
    const message = stringValue(record?.message);
    if (!message) return;
    samples.push({
      workerName: stringValue(record?.workerName),
      projectName: stringValue(record?.projectName),
      message,
    });
  });
  return samples;
}

function normalizeBindingResults(value: unknown): WpsBindingSyncResult[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const record = asObject(item) || {};
    return {
      bindingId: numberValue(record.bindingId) || null,
      projectName: stringValue(record.projectName),
      worksheetName: stringValue(record.worksheetName),
      status: stringValue(record.status),
      message: stringValue(record.message),
      totalRows: numberValue(record.totalRows) || null,
      parsed: numberValue(record.parsed) || null,
      withName: numberValue(record.withName) || null,
      withIdCard: numberValue(record.withIdCard) || null,
      withPhone: numberValue(record.withPhone) || null,
      withEntryDate: numberValue(record.withEntryDate) || null,
      summary: asObject(record.summary),
      failureSamples: collectFailureSampleList(record.failureSamples),
    };
  });
}

function collectFailureSamples(summary: Record<string, unknown>, bindingResults?: unknown[]): WpsFailureSample[] {
  const samples: WpsFailureSample[] = [];

  const collect = (value: unknown) => {
    if (!Array.isArray(value)) return;
    value.forEach((item) => {
      const record = asObject(item);
      const message = stringValue(record?.message);
      if (!message) return;
      samples.push({
        workerName: stringValue(record?.workerName),
        projectName: stringValue(record?.projectName),
        message,
      });
    });
  };

  collect(summary.failureSamples);
  bindingResults?.forEach((item) => {
    const record = asObject(item);
    collect(record?.failureSamples);
    const nestedSummary = asObject(record?.summary);
    collect(nestedSummary?.failureSamples);
  });

  return samples;
}

function normalizeConfig(config?: Partial<WpsConfig>): WpsConfig {
  return {
    ...defaultConfig,
    ...(config || {}),
    fieldMapping: {
      ...defaultConfig.fieldMapping,
      ...(config?.fieldMapping || {}),
    },
  };
}

function allFields(sheets: WpsSheet[]) {
  const names = new Set<string>();
  sheets.forEach((sheet) => {
    sheet.fields.forEach((field) => {
      if (field.name) names.add(field.name);
    });
  });
  return Array.from(names);
}

function formatWpsSyncSummary(summary: Record<string, unknown>, bindingResults?: unknown[]) {
  const numberOf = (key: string) => Number(summary?.[key] || 0);
  const readRows = numberOf('readRows');
  const total = numberOf('total');
  const created = numberOf('created');
  const updated = numberOf('updated');
  const transferred = numberOf('transferred');
  const skipped = numberOf('skipped');
  const failed = numberOf('failed');
  const changed = numberOf('changed') || created + updated + transferred;
  const autoFilledFields = numberOf('autoFilledFields');
  const conflictFields = numberOf('conflictFields');
  const duplicateSkipped = numberOf('duplicateSkipped');
  const bindingCount = numberOf('bindings') || bindingResults?.length || 0;
  const failureSamples = collectFailureSamples(summary, bindingResults).slice(0, 3);
  const parts = [
    readRows > 0 ? `读取 ${readRows} 行` : null,
    total > 0 ? `识别 ${total} 条` : null,
    `新增 ${created} 条`,
    `更新 ${updated} 条`,
    `调入 ${transferred} 条`,
    `跳过 ${skipped} 条`,
    `失败 ${failed} 条`,
    `有效变更 ${changed} 条`,
    autoFilledFields > 0 ? `自动补齐 ${autoFilledFields} 项` : null,
    conflictFields > 0 ? `字段差异 ${conflictFields} 项` : null,
    duplicateSkipped > 0 ? `批次重复 ${duplicateSkipped} 条` : null,
    bindingCount > 0 ? `涉及 ${bindingCount} 个项目` : null,
  ].filter(Boolean);
  const base = parts.join('，');
  if (failed > 0 && failureSamples.length > 0) {
    return `${base}；失败原因示例：${failureSamples
      .map((sample) => `${sample.workerName || '未命名工人'}-${sample.message}`)
      .join('；')}`;
  }
  if (failed > 0) return `${base}；请查看下方“最近同步结果”的失败记录`;
  return base;
}

function getSummaryMetrics(summary?: Record<string, unknown> | null) {
  if (!summary) return [];
  const created = summaryNumber(summary, 'created');
  const updated = summaryNumber(summary, 'updated');
  const transferred = summaryNumber(summary, 'transferred');
  const changed = summaryNumber(summary, 'changed') || created + updated + transferred;
  return [
    { label: '读取行数', value: summaryNumber(summary, 'readRows') },
    { label: '识别记录', value: summaryNumber(summary, 'total') },
    { label: '新增', value: created, className: 'text-green-700' },
    { label: '更新', value: updated, className: 'text-blue-700' },
    { label: '调入', value: transferred, className: 'text-indigo-700' },
    { label: '跳过', value: summaryNumber(summary, 'skipped'), className: 'text-amber-700' },
    { label: '失败', value: summaryNumber(summary, 'failed'), className: 'text-red-700' },
    { label: '有效变更', value: changed, className: 'text-[var(--foreground)]' },
    { label: '自动补齐', value: summaryNumber(summary, 'autoFilledFields'), className: 'text-emerald-700' },
    { label: '字段差异', value: summaryNumber(summary, 'conflictFields'), className: 'text-orange-700' },
    { label: '批次重复', value: summaryNumber(summary, 'duplicateSkipped'), className: 'text-amber-700' },
    { label: '涉及项目', value: summaryNumber(summary, 'bindings') },
  ];
}

function getLastSyncStatus(result: LastSyncResult | null): 'success' | 'warning' | 'error' | null {
  if (!result) return null;
  const failed = summaryNumber(result.summary, 'failed');
  const errorBindings = summaryNumber(result.summary, 'errorBindings');
  const successBindings = summaryNumber(result.summary, 'successBindings');
  if (errorBindings > 0 && successBindings === 0) return 'error';
  if (failed > 0 || errorBindings > 0 || result.bindingResults.some((item) => item.status === 'warning' || item.status === 'error')) {
    return 'warning';
  }
  return 'success';
}

function getBindingResultSummary(result: WpsBindingSyncResult) {
  const summary = result.summary;
  if (summary) {
    return [
      `读取 ${summaryNumber(summary, 'readRows')} 行`,
      `识别 ${summaryNumber(summary, 'total')} 条`,
      `新增 ${summaryNumber(summary, 'created')} 条`,
      `更新 ${summaryNumber(summary, 'updated')} 条`,
      `跳过 ${summaryNumber(summary, 'skipped')} 条`,
      `失败 ${summaryNumber(summary, 'failed')} 条`,
    ];
  }
  return [
    result.totalRows !== null && result.totalRows !== undefined ? `读取 ${result.totalRows} 行` : null,
    result.parsed !== null && result.parsed !== undefined ? `识别 ${result.parsed} 条` : null,
    result.withName !== null && result.withName !== undefined ? `姓名 ${result.withName} 条` : null,
    result.withIdCard !== null && result.withIdCard !== undefined ? `身份证 ${result.withIdCard} 条` : null,
  ].filter((item): item is string => Boolean(item));
}

function getLogSearchText(log: SyncLog) {
  return [
    log.project_name,
    log.worksheet_name,
    log.worker_name,
    log.action,
    log.status,
    log.message,
    formatLogSyncDetails(log),
  ].filter(Boolean).join(' ').toLowerCase();
}

function buildLastSyncResult(title: string, data: Record<string, unknown>): LastSyncResult {
  const summary = asObject(data.summary);
  return {
    title,
    mode: stringValue(data.mode),
    message: stringValue(data.message),
    summary,
    bindingResults: normalizeBindingResults(data.bindingResults),
    createdAt: new Date().toISOString(),
  };
}

export default function WpsConfigPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const [bindings, setBindings] = useState<WpsBinding[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [logPagination, setLogPagination] = useState<SyncLogPagination | null>(null);
  const [logStatusFilter, setLogStatusFilter] = useState<LogStatusFilter>('all');
  const [logProjectFilter, setLogProjectFilter] = useState('all');
  const [logSearch, setLogSearch] = useState('');
  const [logLimit, setLogLimit] = useState(50);
  const [lastSyncResult, setLastSyncResult] = useState<LastSyncResult | null>(null);
  const [stats, setStats] = useState<BindingStats>({ totalBindings: 0, activeBindings: 0, configuredProjects: 0, unconfiguredProjects: 0 });
  const [integration, setIntegration] = useState<IntegrationInfo>({ webhookPath: '/api/integrations/wps/workers/webhook', tokenConfigured: false, pullCredentialConfigured: false });
  const [config, setConfig] = useState<WpsConfig>(defaultConfig);
  const [appSecretInput, setAppSecretInput] = useState('');
  const [sheets, setSheets] = useState<WpsSheet[]>([]);
  const [origin] = useState(() => (typeof window === 'undefined' ? '' : window.location.origin));
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingConfig, setTestingConfig] = useState(false);
  const [savingBinding, setSavingBinding] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testingBindingId, setTestingBindingId] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<BindingForm>(emptyForm);

  const fieldOptions = useMemo(() => allFields(sheets), [sheets]);
  const webhookUrl = `${origin}${integration.webhookPath}`;

  useEffect(() => {
    if (pathname === '/system/wps-config') {
      router.replace('/system-management?tab=wps-config');
    }
  }, [pathname, router]);

  const fetchLogs = useCallback(async () => {
    try {
      const response = await fetch(`/api/integrations/wps/workers/logs?pageSize=${logLimit}`);
      const data = await response.json();
      if (response.ok && data.success) {
        setLogs(data.logs || []);
        setLogPagination(data.pagination || null);
      }
    } catch {
      setLogs([]);
      setLogPagination(null);
    }
  }, [logLimit]);

  const fetchConfig = useCallback(async () => {
    const response = await fetch('/api/integrations/wps/workers/config');
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.error || '获取 WPS 应用配置失败');
    setConfig(normalizeConfig(data.config));
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [bindingResponse] = await Promise.all([
        fetch('/api/integrations/wps/workers/bindings'),
        fetchConfig(),
      ]);
      const data = await bindingResponse.json();
      if (!bindingResponse.ok || !data.success) throw new Error(data.error || '获取 WPS 项目绑定失败');
      setBindings(data.bindings || []);
      setProjects(data.projects || []);
      setStats(data.stats || { totalBindings: 0, activeBindings: 0, configuredProjects: 0, unconfiguredProjects: 0 });
      setIntegration(data.integration || { webhookPath: '/api/integrations/wps/workers/webhook', tokenConfigured: false, pullCredentialConfigured: false });
      await fetchLogs();
    } catch (error) {
      toast({ title: '加载失败', description: error instanceof Error ? error.message : '获取 WPS 配置失败', variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [fetchConfig, fetchLogs, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchData]);

  const confirm = useConfirm();

  const filteredBindings = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return bindings;
    return bindings.filter((binding) => {
      const project = getProject(binding);
      return [
        project?.name,
        binding.wps_project_name,
        binding.worksheet_name,
        binding.wps_document_url,
        binding.wps_form_id,
        binding.wps_sheet_id,
        binding.wps_table_id,
        binding.last_sync_message,
      ].some((value) => value?.toLowerCase().includes(keyword));
    });
  }, [bindings, search]);

  const recentBindingResults = useMemo(() => {
    return [...bindings]
      .filter((binding) => binding.last_sync_at || binding.last_sync_message)
      .sort((a, b) => new Date(b.last_sync_at || 0).getTime() - new Date(a.last_sync_at || 0).getTime())
      .slice(0, 6);
  }, [bindings]);

  const logStatusCounts = useMemo(() => ({
    all: logs.length,
    success: logs.filter((log) => log.status === 'success').length,
    warning: logs.filter((log) => log.status === 'warning').length,
    error: logs.filter((log) => log.status === 'error').length,
  }), [logs]);

  const logProjectOptions = useMemo(() => {
    const options = new Map<number, string>();
    projects.forEach((project) => options.set(project.id, project.name));
    logs.forEach((log) => {
      if (log.project_id && log.project_name) options.set(log.project_id, log.project_name);
    });
    return Array.from(options.entries()).map(([id, name]) => ({ id, name }));
  }, [logs, projects]);

  const filteredLogs = useMemo(() => {
    const keyword = logSearch.trim().toLowerCase();
    return logs.filter((log) => {
      const statusMatched = logStatusFilter === 'all' || log.status === logStatusFilter;
      const projectMatched = logProjectFilter === 'all' || String(log.project_id || '') === logProjectFilter;
      const keywordMatched = !keyword || getLogSearchText(log).includes(keyword);
      return statusMatched && projectMatched && keywordMatched;
    });
  }, [logProjectFilter, logSearch, logStatusFilter, logs]);

  const lastSyncMetrics = useMemo(() => getSummaryMetrics(lastSyncResult?.summary), [lastSyncResult]);
  const lastSyncStatus = getLastSyncStatus(lastSyncResult);
  const lastSyncFailureSamples = useMemo(() => {
    if (!lastSyncResult?.summary) return [];
    return collectFailureSamples(lastSyncResult.summary, lastSyncResult.bindingResults).slice(0, 5);
  }, [lastSyncResult]);

  const openCreateDialog = () => {
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEditDialog = (binding: WpsBinding) => {
    setForm({
      id: binding.id,
      projectId: String(binding.project_id),
      wpsProjectName: binding.wps_project_name || '',
      worksheetName: binding.worksheet_name || '',
      wpsDocumentUrl: binding.wps_document_url || '',
      wpsFormId: binding.wps_form_id || '',
      wpsSheetId: binding.wps_sheet_id || '',
      wpsTableId: binding.wps_table_id || '',
      isActive: binding.is_active !== false,
      remark: binding.remark || '',
    });
    setDialogOpen(true);
  };

  const saveConfig = async () => {
    setSavingConfig(true);
    try {
      const response = await fetch('/api/integrations/wps/workers/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appId: config.appId,
          appSecret: appSecretInput,
          documentUrl: config.documentUrl,
          fileId: config.fileId,
          fieldMapping: config.fieldMapping,
          autoSyncEnabled: config.autoSyncEnabled,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || '保存 WPS 应用配置失败');
      setConfig(normalizeConfig(data.config));
      setAppSecretInput('');
      toast({ title: '配置已保存', description: 'AppSecret 不会在页面回显，后端会继续使用已保存的密钥。' });
      await fetchData();
    } catch (error) {
      toast({ title: '保存失败', description: error instanceof Error ? error.message : '保存 WPS 应用配置失败', variant: 'error' });
    } finally {
      setSavingConfig(false);
    }
  };

  const testConfig = async () => {
    setTestingConfig(true);
    try {
      const response = await fetch('/api/integrations/wps/workers/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test' }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'WPS 连接测试失败');
      setSheets(data.sheets || []);
      setConfig(normalizeConfig(data.config));
      toast({ title: '连接成功', description: data.message || '已读取 WPS 工作表和字段' });
    } catch (error) {
      toast({ title: '测试失败', description: error instanceof Error ? error.message : 'WPS 连接测试失败', variant: 'error' });
    } finally {
      setTestingConfig(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const response = await fetch('/api/integrations/wps/workers/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '同步失败');
      const summary = asObject(data.summary) || {};
      const bindingResults = normalizeBindingResults(data.bindingResults);
      const failed = Number(summary.failed || 0);
      const hasSummary = Object.keys(summary).length > 0;
      setLastSyncResult(buildLastSyncResult('全量同步结果', data));
      toast({
        title: failed > 0 ? '同步完成，有失败记录' : (data.success ? '同步完成' : '同步检查完成'),
        description: hasSummary
          ? formatWpsSyncSummary(summary, bindingResults)
          : data.message || '请查看绑定台账中的同步结果说明',
        variant: failed > 0 ? 'warning' : (data.success ? 'default' : 'warning'),
      });
      await fetchData();
    } catch (error) {
      toast({ title: '同步失败', description: error instanceof Error ? error.message : '同步 WPS 数据失败', variant: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  const handlePreviewSync = async () => {
    setSyncing(true);
    try {
      const response = await fetch('/api/integrations/wps/workers/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dryRun: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '预览失败');
      const summary = asObject(data.summary) || {};
      toast({
        title: '同步预览（未写入）',
        description: `将新增 ${Number(summary.created || 0)} 人、更新 ${Number(summary.updated || 0)} 人、跳过 ${Number(summary.skipped || 0)} 人、失败 ${Number(summary.failed || 0)} 人`,
        variant: Number(summary.failed || 0) > 0 ? 'warning' : 'default',
      });
    } catch (error) {
      toast({ title: '预览失败', description: error instanceof Error ? error.message : '预览失败', variant: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  const testBinding = async (binding: WpsBinding) => {
    setTestingBindingId(binding.id);
    try {
      const response = await fetch('/api/integrations/wps/workers/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testOnly: true, bindingId: binding.id }),
      });
      const data = await response.json();
      const bindingResults = normalizeBindingResults(data.bindingResults);
      const result = bindingResults[0];
      if (!response.ok) throw new Error(data.error || '测试失败');
      setLastSyncResult(buildLastSyncResult(`${getProject(binding)?.name || binding.wps_project_name || '单项目'}读取测试`, data));
      toast({
        title: result?.status === 'success' ? '读取测试通过' : '读取测试提醒',
        description: result?.message || data.message || '测试完成，仅用于读取与解析，不会写入系统',
        variant: result?.status === 'success' ? 'default' : 'warning',
      });
    } catch (error) {
      toast({ title: '测试失败', description: error instanceof Error ? error.message : 'WPS 绑定测试失败', variant: 'error' });
    } finally {
      setTestingBindingId(null);
    }
  };

  const syncBinding = async (binding: WpsBinding) => {
    setSyncing(true);
    try {
      const response = await fetch('/api/integrations/wps/workers/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bindingId: binding.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '同步失败');
      const summary = asObject(data.summary) || {};
      const bindingResults = normalizeBindingResults(data.bindingResults);
      const failed = Number(summary.failed || 0);
      const hasSummary = Object.keys(summary).length > 0;
      setLastSyncResult(buildLastSyncResult(`${getProject(binding)?.name || binding.wps_project_name || '单项目'}同步结果`, data));
      toast({
        title: failed > 0 ? '同步完成，有失败记录' : (data.success ? '同步完成' : '同步检查完成'),
        description: hasSummary
          ? formatWpsSyncSummary(summary, bindingResults)
          : data.message || '请查看绑定台账中的同步结果说明',
        variant: failed > 0 ? 'warning' : (data.success ? 'default' : 'warning'),
      });
      await fetchData();
    } catch (error) {
      toast({ title: '同步失败', description: error instanceof Error ? error.message : '同步 WPS 数据失败', variant: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  const copyText = async (text: string, title = '已复制') => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title });
    } catch {
      toast({ title: '复制失败', description: '浏览器未允许剪贴板权限', variant: 'error' });
    }
  };

  const selectSheetForForm = (sheetId: string) => {
    if (sheetId === '__manual') {
      setForm((prev) => ({ ...prev, wpsSheetId: '' }));
      return;
    }
    const sheet = sheets.find((item) => item.id === sheetId);
    setForm((prev) => ({
      ...prev,
      wpsSheetId: sheetId,
      worksheetName: sheet?.name || prev.worksheetName,
      wpsProjectName: sheet?.name || prev.wpsProjectName,
    }));
  };

  const saveBinding = async () => {
    if (!form.projectId) {
      toast({ title: '请选择系统项目', variant: 'error' });
      return;
    }
    if (!form.wpsDocumentUrl && !form.wpsProjectName && !form.worksheetName && !form.wpsFormId && !form.wpsSheetId && !form.wpsTableId) {
      toast({ title: '请至少选择一个 WPS 工作表或填写项目名称', variant: 'error' });
      return;
    }

    setSavingBinding(true);
    try {
      const response = await fetch('/api/integrations/wps/workers/bindings', {
        method: form.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || '保存 WPS 项目绑定失败');
      toast({ title: '绑定已保存', description: '同步时会按该绑定把 WPS 工作表写入对应项目花名册。' });
      setDialogOpen(false);
      await fetchData();
    } catch (error) {
      toast({ title: '保存失败', description: error instanceof Error ? error.message : '保存 WPS 项目绑定失败', variant: 'error' });
    } finally {
      setSavingBinding(false);
    }
  };

  const deleteBinding = async (binding: WpsBinding) => {
    if (!(await confirm({
      title: '确认删除这条 WPS 绑定配置吗？',
      description: '删除后不会影响已同步的工人档案。',
      variant: 'destructive',
    }))) return;
    const response = await fetch(`/api/integrations/wps/workers/bindings?id=${binding.id}`, { method: 'DELETE' });
    const data = await response.json();
    if (!response.ok || !data.success) {
      toast({ title: '删除失败', description: data.error || '删除 WPS 项目绑定失败', variant: 'error' });
      return;
    }
    toast({ title: '绑定已删除' });
    await fetchData();
  };

  const readyForOpenApi = Boolean(config.appId && config.appSecretConfigured && (config.fileId || config.documentUrl));

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[var(--foreground)]">WPS 花名册同步配置</h1>
          <p className="mt-1 text-sm text-[var(--color-text-3)]">超级管理员在这里完成应用授权、字段映射、项目绑定和同步检查。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void fetchData()} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </Button>
          <Button variant="outline" onClick={handlePreviewSync} disabled={syncing || bindings.length === 0}>
            预览同步
          </Button>
          <Button onClick={handleSync} disabled={syncing || bindings.length === 0}>
            <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            立即同步
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="text-sm text-[var(--color-text-3)]">项目绑定</div>
            <div className="mt-2 text-2xl font-semibold">{stats.totalBindings}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-sm text-[var(--color-text-3)]">启用绑定</div>
            <div className="mt-2 text-2xl font-semibold text-green-700">{stats.activeBindings}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-sm text-[var(--color-text-3)]">未绑定项目</div>
            <div className="mt-2 text-2xl font-semibold text-amber-700">{stats.unconfiguredProjects}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-sm text-[var(--color-text-3)]">WPS 应用状态</div>
            <div className="mt-2">{readyForOpenApi ? <Badge className="bg-green-600">已配置</Badge> : <Badge variant="outline">待配置</Badge>}</div>
          </CardContent>
        </Card>
      </div>

      {lastSyncResult ? (
        <Card className="border-blue-100 bg-blue-50/40">
          <CardHeader className="pb-3">
            <CardTitle className="flex flex-col gap-2 text-base sm:flex-row sm:items-center sm:justify-between">
              <span className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-blue-600" />
                本次同步结果
              </span>
              <span className="flex flex-wrap items-center gap-2 text-sm font-normal text-[var(--color-text-3)]">
                {statusBadge(lastSyncStatus)}
                <Clock3 className="h-4 w-4" />
                {formatDateTime(lastSyncResult.createdAt)}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border border-blue-100 bg-white px-3 py-2 text-sm text-[var(--color-text-2)]">
              <div className="font-medium text-[var(--foreground)]">{lastSyncResult.title}</div>
              <div className="mt-1 break-words">{lastSyncResult.message || '同步请求已完成，请查看下方项目结果说明。'}</div>
            </div>

            {lastSyncMetrics.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
                {lastSyncMetrics.map((metric) => (
                  <div key={metric.label} className="rounded-md border border-blue-100 bg-white px-3 py-2">
                    <div className="text-xs text-[var(--color-text-3)]">{metric.label}</div>
                    <div className={`mt-1 text-xl font-semibold ${metric.className || 'text-[var(--foreground)]'}`}>{metric.value}</div>
                  </div>
                ))}
              </div>
            ) : null}

            {lastSyncFailureSamples.length > 0 ? (
              <div className="rounded-md border border-red-100 bg-red-50 px-3 py-2">
                <div className="text-sm font-medium text-red-800">失败原因示例</div>
                <div className="mt-2 space-y-1">
                  {lastSyncFailureSamples.map((sample, index) => (
                    <div key={`${sample.workerName || 'worker'}-${index}`} className="break-words text-xs text-red-700">
                      {sample.projectName ? `${sample.projectName} · ` : ''}{sample.workerName || '未命名工人'}：{sample.message}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {lastSyncResult.bindingResults.length > 0 ? (
              <div className="space-y-2">
                <div className="text-sm font-medium text-[var(--foreground)]">项目结果说明列表</div>
                <div className="grid gap-2 lg:grid-cols-2">
                  {lastSyncResult.bindingResults.map((result, index) => {
                    const resultSummary = getBindingResultSummary(result);
                    return (
                      <div key={`${result.bindingId || 'binding'}-${index}`} className="rounded-md border bg-white p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[var(--foreground)]">{result.projectName || '未匹配项目'}</div>
                            <div className="mt-0.5 text-xs text-[var(--color-text-3)]">{result.worksheetName || '未返回工作表名称'}</div>
                          </div>
                          {statusBadge(result.status)}
                        </div>
                        <div className="mt-2 break-words text-sm text-[var(--color-text-2)]">{result.message || '暂无说明'}</div>
                        {resultSummary.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {resultSummary.map((item) => (
                              <Badge key={item} variant="outline" className="bg-[var(--color-muted)] text-[var(--color-text-2)]">{item}</Badge>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4 text-blue-600" />
            WPS 应用配置
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <Label>AppID</Label>
              <Input value={config.appId} onChange={(event) => setConfig((prev) => ({ ...prev, appId: event.target.value }))} placeholder="粘贴 WPS 开放平台 AppID" />
            </div>
            <div className="space-y-2">
              <Label>AppSecret</Label>
              <Input
                type="password"
                value={appSecretInput}
                onChange={(event) => setAppSecretInput(event.target.value)}
                placeholder={config.appSecretConfigured ? '已保存，留空则不修改' : '粘贴 WPS 开放平台 AppSecret'}
              />
            </div>
            <div className="space-y-2 lg:col-span-2">
              <Label>WPS 多维表格链接</Label>
              <Input value={config.documentUrl} onChange={(event) => setConfig((prev) => ({ ...prev, documentUrl: event.target.value }))} placeholder="粘贴公司花名册多维表格链接" />
            </div>
            <div className="space-y-2">
              <Label>文件 ID</Label>
              <Input value={config.fileId} onChange={(event) => setConfig((prev) => ({ ...prev, fileId: event.target.value }))} placeholder="通常可自动识别，识别失败时再手动填写" />
            </div>
            <div className="flex items-center justify-between rounded-md border bg-[var(--color-muted)] px-3 py-2">
              <div>
                <div className="text-sm font-medium">启用一键同步</div>
                <div className="text-xs text-[var(--color-text-3)]">关闭后只保留实时推送或旧直链方式</div>
              </div>
              <Switch checked={config.autoSyncEnabled} onCheckedChange={(checked) => setConfig((prev) => ({ ...prev, autoSyncEnabled: checked }))} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={saveConfig} disabled={savingConfig}>
              <Save className="mr-2 h-4 w-4" />
              保存配置
            </Button>
            <Button variant="outline" onClick={testConfig} disabled={testingConfig || !config.appId || (!appSecretInput && !config.appSecretConfigured)}>
              <RefreshCw className={`mr-2 h-4 w-4 ${testingConfig ? 'animate-spin' : ''}`} />
              测试连接/读取工作表
            </Button>
            {config.lastTestMessage ? (
              <span className="text-sm text-[var(--color-text-3)]">
                最近测试：{statusBadge(config.lastTestStatus)} <span className="ml-2">{config.lastTestMessage}</span>
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings2 className="h-4 w-4 text-blue-600" />
            字段映射
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {sheets.length > 0 ? (
            <div className="rounded-md border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-800">
              已读取 {sheets.length} 个工作表。字段下拉来自 WPS 表头，身份证照片、银行卡照片等附件字段不会写入系统。
            </div>
          ) : (
            <div className="rounded-md border border-amber-100 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              先保存并测试 WPS 应用配置，系统会自动读取工作表和字段；读取成功后再从下拉框选择字段映射。
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {mappingItems.map((item) => (
              <div key={item.key} className="space-y-2">
                <Label>{item.label}{item.required ? <span className="ml-1 text-red-500">*</span> : null}</Label>
                <Select
                  value={(fieldOptions.includes(config.fieldMapping[item.key] || '') ? config.fieldMapping[item.key] : '__none') || '__none'}
                  disabled={fieldOptions.length === 0}
                  onValueChange={(value) => setConfig((prev) => ({
                    ...prev,
                    fieldMapping: {
                      ...prev.fieldMapping,
                      [item.key]: value === '__none' ? undefined : value,
                    },
                  }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={fieldOptions.length > 0 ? '选择 WPS 字段' : '请先测试读取 WPS 字段'} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">不映射</SelectItem>
                    {fieldOptions.map((fieldName) => (
                      <SelectItem key={fieldName} value={fieldName}>{fieldName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="text-xs text-[var(--color-text-3)]">{item.hint}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 pb-3 md:flex-row md:items-center md:justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="h-4 w-4 text-blue-600" />
            项目绑定台账
          </CardTitle>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--color-text-3)]" />
              <Input className="pl-9 sm:w-72" placeholder="搜索项目、工作表或同步结果" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <Button onClick={openCreateDialog}>
              <Plus className="mr-2 h-4 w-4" />
              新增绑定
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="hidden table-sticky max-h-[68vh] overflow-auto rounded-md border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>系统项目</TableHead>
                  <TableHead>WPS 工作表</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>最近同步</TableHead>
                  <TableHead>结果说明</TableHead>
                  <TableHead className="w-40 text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBindings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center text-sm text-[var(--color-text-3)]">
                      {loading ? '正在加载配置...' : '暂无 WPS 项目绑定配置'}
                    </TableCell>
                  </TableRow>
                ) : filteredBindings.map((binding) => {
                  const project = getProject(binding);
                  return (
                    <TableRow key={binding.id}>
                      <TableCell>
                        <div className="font-medium">{project?.name || '-'}</div>
                        <div className="mt-1 text-xs text-[var(--color-text-3)]">{project?.year || ''} {project?.status || ''}</div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{binding.worksheet_name || binding.wps_project_name || '-'}</div>
                        <div className="mt-1 text-xs text-[var(--color-text-3)]">工作表ID：{binding.wps_sheet_id || '-'}</div>
                        {binding.wps_document_url ? (
                          <a className="mt-1 flex items-center gap-1 truncate text-xs text-blue-600 hover:underline" href={binding.wps_document_url} target="_blank" rel="noreferrer">
                            <ExternalLink className="h-3 w-3" />
                            {binding.wps_document_url}
                          </a>
                        ) : null}
                      </TableCell>
                      <TableCell>{binding.is_active === false ? <Badge variant="secondary">停用</Badge> : <Badge className="bg-green-600">启用</Badge>}</TableCell>
                      <TableCell className="text-sm text-[var(--color-text-2)]">{formatDateTime(binding.last_sync_at)}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {statusBadge(binding.last_sync_status)}
                          <span className="break-words text-sm text-[var(--color-text-2)]">{binding.last_sync_message || '-'}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => void syncBinding(binding)} disabled={syncing} title="同步到系统" aria-label="同步到系统">
                            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => void testBinding(binding)} disabled={testingBindingId === binding.id} title="测试读取（不写入）" aria-label="测试读取（不写入）">
                            <RefreshCw className={`h-4 w-4 ${testingBindingId === binding.id ? 'animate-spin' : ''}`} />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => openEditDialog(binding)} title="编辑" aria-label="编辑">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => void deleteBinding(binding)} title="删除" aria-label="删除">
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="space-y-3 md:hidden">
            {filteredBindings.length === 0 ? (
              <div className="rounded-md border py-10 text-center text-sm text-[var(--color-text-3)]">{loading ? '正在加载配置...' : '暂无 WPS 项目绑定配置'}</div>
            ) : filteredBindings.map((binding) => {
              const project = getProject(binding);
              return (
                <div key={binding.id} className="rounded-md border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">{project?.name || '-'}</div>
                      <div className="mt-1 text-xs text-[var(--color-text-3)]">{binding.worksheet_name || binding.wps_project_name || '未配置 WPS 名称'}</div>
                    </div>
                    {binding.is_active === false ? <Badge variant="secondary">停用</Badge> : <Badge className="bg-green-600">启用</Badge>}
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-sm text-[var(--color-text-2)]">
                    {statusBadge(binding.last_sync_status)}
                    <span>{binding.last_sync_message || '未同步'}</span>
                  </div>
                  <div className="mt-3 flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => void syncBinding(binding)} disabled={syncing}>同步到系统</Button>
                    <Button variant="outline" size="sm" onClick={() => void testBinding(binding)} disabled={testingBindingId === binding.id}>测试读取（不写入）</Button>
                    <Button variant="outline" size="sm" onClick={() => openEditDialog(binding)}>编辑</Button>
                    <Button variant="outline" size="sm" onClick={() => void deleteBinding(binding)}>删除</Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader className="flex flex-col gap-3 pb-3 xl:flex-row xl:items-start xl:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="h-4 w-4 text-blue-600" />
                最近同步结果
              </CardTitle>
              <div className="mt-1 text-xs text-[var(--color-text-3)]">
                {logPagination
                  ? `已读取最近 ${logs.length} / ${logPagination.total} 条记录，当前筛选 ${filteredLogs.length} 条`
                  : `当前筛选 ${filteredLogs.length} 条记录`}
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => void fetchLogs()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              刷新日志
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 rounded-md border bg-[var(--color-muted)] p-3">
              <div className="flex flex-wrap gap-2">
                {([
                  { value: 'all', label: '全部', count: logStatusCounts.all },
                  { value: 'success', label: '成功', count: logStatusCounts.success },
                  { value: 'warning', label: '提醒', count: logStatusCounts.warning },
                  { value: 'error', label: '失败', count: logStatusCounts.error },
                ] as Array<{ value: LogStatusFilter; label: string; count: number }>).map((item) => (
                  <Button
                    key={item.value}
                    type="button"
                    variant={logStatusFilter === item.value ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setLogStatusFilter(item.value)}
                  >
                    {item.label}
                    <span className="text-xs opacity-80">{item.count}</span>
                  </Button>
                ))}
              </div>
              <div className="grid gap-2 md:grid-cols-[220px_1fr_auto]">
                <Select value={logProjectFilter} onValueChange={setLogProjectFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="筛选项目" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部项目</SelectItem>
                    {logProjectOptions.map((project) => (
                      <SelectItem key={project.id} value={String(project.id)}>{project.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--color-text-3)]" />
                  <Input
                    className="pl-9"
                    placeholder="搜索工人、项目、工作表、失败原因"
                    value={logSearch}
                    onChange={(event) => setLogSearch(event.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setLogStatusFilter('all');
                    setLogProjectFilter('all');
                    setLogSearch('');
                  }}
                  disabled={logStatusFilter === 'all' && logProjectFilter === 'all' && !logSearch}
                >
                  重置
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              {logs.length === 0 ? (
                <div className="rounded-md border py-10 text-center text-sm text-[var(--color-text-3)]">暂无同步记录</div>
              ) : filteredLogs.length === 0 ? (
                <div className="rounded-md border py-10 text-center text-sm text-[var(--color-text-3)]">当前筛选条件下暂无同步记录</div>
              ) : filteredLogs.map((log) => {
                const syncDetails = formatLogSyncDetails(log);
                return (
                  <div key={log.id} className="flex items-start justify-between gap-3 rounded-md border px-3 py-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {statusBadge(log.status)}
                        <span className="font-medium">{log.worker_name || '-'}</span>
                        <span className="text-sm text-[var(--color-text-3)]">{actionText(log.action)}</span>
                      </div>
                      <div className="mt-1 text-sm text-[var(--color-text-2)]">{log.project_name || '-'} · {log.worksheet_name || '-'}</div>
                      <div className="mt-1 break-words text-xs text-[var(--color-text-3)]">{log.message || '-'}</div>
                      {syncDetails ? (
                        <div className="mt-1 break-words text-xs text-blue-700">{syncDetails}</div>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-xs text-[var(--color-text-3)]">{formatDateTime(log.created_at)}</div>
                  </div>
                );
              })}
            </div>

            {logPagination && logPagination.total > logLimit && logLimit < 100 ? (
              <div className="flex justify-center">
                <Button variant="outline" onClick={() => setLogLimit((prev) => Math.min(prev + 50, 100))}>
                  查看更多同步记录
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecks className="h-4 w-4 text-blue-600" />
              项目最近结果
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-[var(--color-text-2)]">
            {recentBindingResults.length > 0 ? (
              <div className="space-y-2">
                {recentBindingResults.map((binding) => {
                  const project = getProject(binding);
                  return (
                    <div key={binding.id} className="rounded-md border bg-[var(--color-muted)] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--foreground)]">{project?.name || binding.wps_project_name || '-'}</div>
                          <div className="mt-0.5 text-xs text-[var(--color-text-3)]">{formatDateTime(binding.last_sync_at)}</div>
                        </div>
                        {statusBadge(binding.last_sync_status)}
                      </div>
                      <div className="mt-2 break-words text-xs text-[var(--color-text-2)]">{binding.last_sync_message || '暂无结果说明'}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-md border py-8 text-center text-sm text-[var(--color-text-3)]">暂无项目同步结果</div>
            )}

            <div className="pt-2">
              <div className="mb-2 flex items-center gap-2 font-medium text-[var(--foreground)]">
                <Link2 className="h-4 w-4 text-blue-600" />
                高级 Webhook 备用
              </div>
            </div>
            <div className="rounded-md border bg-[var(--color-muted)] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-medium text-[var(--foreground)]">统一推送地址</span>
                <Button variant="ghost" size="icon" onClick={() => void copyText(webhookUrl, 'Webhook 地址已复制')} aria-label="复制 Webhook 地址">
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <div className="break-all font-mono text-xs text-[var(--color-text-2)]">{webhookUrl}</div>
            </div>
            <div className="flex items-start gap-2 rounded-md border border-amber-100 bg-amber-50 p-3 text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>优先使用上面的“一键同步”。Webhook 只作为 WPS 自动化实时推送的备用方案。</div>
            </div>
            <div className="flex items-center gap-2">
              {integration.tokenConfigured ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <AlertCircle className="h-4 w-4 text-amber-600" />}
              <span>同步 Token：{integration.tokenConfigured ? '已配置' : '未配置'}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form.id ? '编辑 WPS 项目绑定' : '新增 WPS 项目绑定'}</DialogTitle>
            <DialogDescription>一个系统项目绑定一个 WPS 工作表。同步时系统会按工作表写入对应项目花名册。</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>系统项目</Label>
              <Select value={form.projectId} onValueChange={(value) => setForm((prev) => ({ ...prev, projectId: value }))}>
                <SelectTrigger>
                  <SelectValue placeholder="选择系统项目" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={String(project.id)}>{project.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>WPS 工作表</Label>
              {sheets.length > 0 ? (
                <Select value={form.wpsSheetId || '__manual'} onValueChange={selectSheetForForm}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择 WPS 工作表" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__manual">手动填写</SelectItem>
                    {sheets.map((sheet) => (
                      <SelectItem key={sheet.id} value={sheet.id}>{sheet.name}{sheet.recordsCount ? ` · ${sheet.recordsCount} 行` : ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={form.worksheetName} onChange={(event) => setForm((prev) => ({ ...prev, worksheetName: event.target.value, wpsProjectName: event.target.value }))} placeholder="填写 WPS 工作表名称，建议与系统项目名称一致" />
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>WPS 项目名称</Label>
                <Input value={form.wpsProjectName} onChange={(event) => setForm((prev) => ({ ...prev, wpsProjectName: event.target.value }))} placeholder="可与工作表名称一致" />
              </div>
              <div className="space-y-2">
                <Label>工作表 ID</Label>
                <Input value={form.wpsSheetId} onChange={(event) => setForm((prev) => ({ ...prev, wpsSheetId: event.target.value }))} placeholder="选择工作表后自动带出" />
              </div>
            </div>

            <div className="space-y-2">
              <Label>单独文档链接</Label>
              <Input value={form.wpsDocumentUrl} onChange={(event) => setForm((prev) => ({ ...prev, wpsDocumentUrl: event.target.value }))} placeholder="可选。一般不用填，除非某项目使用单独表格或旧直链方式" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>表单 ID</Label>
                <Input value={form.wpsFormId} onChange={(event) => setForm((prev) => ({ ...prev, wpsFormId: event.target.value }))} placeholder="可选，实时推送时使用" />
              </div>
              <div className="space-y-2">
                <Label>多维表格 ID</Label>
                <Input value={form.wpsTableId} onChange={(event) => setForm((prev) => ({ ...prev, wpsTableId: event.target.value }))} placeholder="可选，实时推送时使用" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-md border bg-[var(--color-muted)] px-3 py-2">
              <div>
                <div className="text-sm font-medium">启用绑定</div>
                <div className="text-xs text-[var(--color-text-3)]">停用后该项目不会参与自动同步</div>
              </div>
              <Switch checked={form.isActive} onCheckedChange={(checked) => setForm((prev) => ({ ...prev, isActive: checked }))} />
            </div>

            <div className="space-y-2">
              <Label>备注</Label>
              <Textarea value={form.remark} onChange={(event) => setForm((prev) => ({ ...prev, remark: event.target.value }))} placeholder="例如：二维码负责人、字段特殊口径等" rows={3} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={saveBinding} disabled={savingBinding}>
              <Save className="mr-2 h-4 w-4" />
              保存绑定
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
