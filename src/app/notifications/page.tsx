'use client';
import { useToast } from '@/hooks/use-toast';
import { useConfirm } from '@/hooks/use-confirm';
import { usePermission } from '@/contexts/permission-context';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Bell,
  BellRing,
  CheckCircle,
  AlertTriangle,
  AlertCircle,
  Clock,
  RefreshCw,
  Settings,
  Send,
  Trash2,
  CheckCheck,
  FileText,
  DollarSign,
  Users,
  TrendingDown,
  CreditCard,
  ChevronRight,
  MessageSquare,
  X,
  Save,
  Search,
  TestTube,
  Zap,
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import {
  NOTIFICATION_ROUTE_RULES,
  getNotificationRouteRule,
  type NotificationCategory,
} from '@/lib/notification-routing';
import { buildNotificationActionHref } from '@/lib/notification-link';
import { emitNotificationsUpdated, isNotificationUnread, markNotificationRead, withNotificationId } from '@/lib/notification-client';

// 类型定义
interface Notification {
  id: number;
  type: string;
  title: string;
  content: string;
  severity: 'info' | 'warning' | 'danger';
  priority: number; // 0=普通, 1=重要, 2=紧急
  project_id: number | null;
  related_id: number | null;
  related_type: string | null;
  is_read: boolean;
  is_sent: boolean;
  sent_at: string | null;
  created_at: string;
  read_at: string | null;
  metadata: Record<string, unknown> | null;
}

interface Stats {
  total: number;
  unread: number;
  today: number;
  danger: number;
  warning: number;
  info: number;
  categoryCounts?: Record<NotificationCategory | 'other', number>;
}

interface Settings {
  [key: string]: {
    value: string;
    enabled: boolean;
    description: string;
  };
}

interface RecipientUser {
  id: number;
  name: string;
  username: string;
  role: string;
  dingtalkBound: boolean;
  dingtalkActive: boolean;
}

type RecipientBindings = Record<string, number[]>;
type RuleFilter = 'all' | 'enabled' | 'needsBinding';

function parseRecipientBindings(value?: string | null): RecipientBindings {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    return Object.entries(parsed).reduce<RecipientBindings>((acc, [type, ids]) => {
      if (!Array.isArray(ids)) return acc;
      const normalizedIds = Array.from(
        new Set(
          ids
            .map((id) => Number(id))
            .filter((id) => Number.isInteger(id) && id > 0),
        ),
      );
      if (normalizedIds.length > 0) acc[type] = normalizedIds;
      return acc;
    }, {});
  } catch {
    return {};
  }
}

function normalizeRecipientBindings(bindings: RecipientBindings): RecipientBindings {
  return Object.entries(bindings).reduce<RecipientBindings>((acc, [type, ids]) => {
    const normalizedIds = Array.from(new Set(ids)).sort((a, b) => a - b);
    if (normalizedIds.length > 0) acc[type] = normalizedIds;
    return acc;
  }, {});
}

const recipientBindingTypes = NOTIFICATION_ROUTE_RULES
  .filter((rule) => rule.bindingConfigurable)
  .map((rule) => ({
    type: rule.type,
    title: rule.label,
    desc: rule.description,
    category: rule.category,
    categoryLabel: rule.categoryLabel,
    channelLabel: rule.channelLabel,
    actionLabel: rule.actionLabel,
    href: rule.href,
    target: rule.target,
  }));

const notificationRules = NOTIFICATION_ROUTE_RULES.map((rule) => ({
  type: rule.type,
  settingKey: rule.settingKeys[0],
  settingKeys: rule.settingKeys,
  title: rule.label,
  mode: rule.mode,
  trigger: rule.trigger,
  target: rule.target,
  category: rule.category,
  categoryLabel: rule.categoryLabel,
  actionLabel: rule.actionLabel,
  href: rule.href,
  channel: rule.workbenchTodoLabel ? `工作台待办：${rule.workbenchTodoLabel} + ${rule.channelLabel}` : rule.channelLabel,
  detail: rule.detail,
  cron: rule.cron,
  workbenchTodoLabel: rule.workbenchTodoLabel,
}));

const notificationCategoryGroups: Array<{
  category: NotificationCategory;
  label: string;
  desc: string;
  tone: string;
}> = [
  { category: 'todo', label: '待办', desc: '需要某个人继续处理，进入工作台待办', tone: 'var(--color-primary)' },
  { category: 'risk', label: '风险', desc: '异常、超期、风险确认类提醒，要求尽快确认', tone: '#F53F3F' },
  { category: 'result', label: '结果', desc: '结算、付款、回款、工资等业务结果同步', tone: '#00A870' },
  { category: 'cc', label: '抄送', desc: '公司级广播或结果知会，不进入个人待办', tone: '#165DFF' },
];

const notificationSettings = [
  { key: 'dingtalk_enabled', label: '钉钉消息推送', desc: '开启后将通过钉钉发送通知消息' },
  { key: 'dingtalk_robot_broadcast_enabled', label: '群机器人广播', desc: '仅用于项目日报汇总、系统公告等公司级广播' },
  { key: 'certificate_reminder_enabled', label: '证件到期提醒', desc: '证件即将到期时发送钉钉通知' },
  { key: 'visa_reminder_enabled', label: '签证流程提醒', desc: '签证提交、推进、超期和预算员确认时发送提醒' },
  { key: 'settlement_reminder_enabled', label: '结算单提醒', desc: '新增结算单时发送钉钉通知' },
  { key: 'new_record_reminder_enabled', label: '业务流转提醒', desc: '新增记录、月度分析、日报汇总等业务节点通知' },
  { key: 'todo_digest_enabled', label: '待办汇总提醒', desc: '定时汇总每个人未读待办并推送到钉钉个人通知' },
  { key: 'salary_reminder_enabled', label: '工资发放提醒', desc: '新增工资发放记录时发送钉钉通知' },
  { key: 'payment_warning_enabled', label: '应付款预警', desc: '应付款到期、超期欠款时发送预警' },
  { key: 'cost_warning_enabled', label: '成本预警', desc: '成本超支或利润为负时发送预警' },
  { key: 'client_payment_reminder_enabled', label: '甲方回款提醒', desc: '新增甲方回款时发送钉钉通知' },
  { key: 'supplier_payment_reminder_enabled', label: '供应商付款提醒', desc: '新增供应商付款时发送钉钉通知' },
  { key: 'construction_log_comment_reminder_enabled', label: '施工日志评论提醒', desc: '新增施工日志评论时发送钉钉通知' },
];

const notificationListTabs: Array<{
  value: string;
  label: string;
  category?: NotificationCategory;
  countKey?: NotificationCategory;
}> = [
  { value: 'all', label: '全部' },
  { value: 'todo', label: '待办', category: 'todo', countKey: 'todo' },
];

type NotificationRuleItem = (typeof notificationRules)[number];

function getSampleSummary(type: string) {
  switch (type) {
    case 'construction_log_alert':
      return '南京中交智慧港施工日志识别到风险内容，需预算员确认。';
    case 'construction_log_comment':
      return '项目经理评论了今日施工日志，请相关人员补充说明。';
    case 'monthly_analysis_workflow':
      return '7月月度分析已流转到当前负责人，请处理。';
    case 'visa_workflow':
      return '签证单进入下一处理节点，请负责人办理。';
    case 'visa_workflow_overdue':
      return '签证单超过7天未推进，请负责人尽快处理。';
    case 'construction_daily_report':
      return '今日项目日报已生成，公司群内广播查看。';
    case 'new_settlement':
      return '某供应商新增结算，金额¥128,000，需经营人员知晓。';
    case 'new_supplier_payment':
      return '某供应商新增付款，金额¥50,000，已同步经营消息。';
    case 'new_client_payment':
      return '项目收到甲方回款，金额¥300,000，已同步经营消息。';
    case 'new_worker_salary':
      return '7月工资核算导入完成，已同步经营消息。';
    case 'new_worker_payment':
      return '7月工资发放导入完成，已同步经营消息。';
    case 'todo_digest':
      return '汇总当前未读待办，提醒负责人打开工作台处理。';
    default:
      return '业务动作触发后自动生成清晰摘要。';
  }
}

// 获取通知图标
function getNotificationIcon(type: string, severity: string) {
  if (type.includes('certificate')) {
    return severity === 'danger' ? 
      <AlertCircle className="w-5 h-5 text-red-500" /> : 
      <Clock className="w-5 h-5 text-orange-500" />;
  }
  if (type.includes('visa')) {
    return <FileText className="w-5 h-5 text-orange-500" />;
  }
  if (type === 'new_report') {
    return <FileText className="w-5 h-5 text-blue-500" />;
  }
  if (type === 'new_payment') {
    return <DollarSign className="w-5 h-5 text-green-500" />;
  }
  if (type === 'new_worker') {
    return <Users className="w-5 h-5 text-blue-500" />;
  }
  if (type === 'cost_warning') {
    return <TrendingDown className="w-5 h-5 text-red-500" />;
  }
  if (type === 'new_settlement') {
    return <FileText className="w-5 h-5 text-purple-500" />;
  }
  if (type === 'new_worker_payment') {
    return <CreditCard className="w-5 h-5 text-green-500" />;
  }
  if (type === 'new_worker_salary') {
    return <DollarSign className="w-5 h-5 text-blue-500" />;
  }
  if (type === 'new_client_payment') {
    return <DollarSign className="w-5 h-5 text-emerald-500" />;
  }
  if (type === 'new_supplier_payment') {
    return <CreditCard className="w-5 h-5 text-orange-500" />;
  }
  if (type === 'construction_log_comment') {
    return <MessageSquare className="w-5 h-5 text-indigo-500" />;
  }
  return <Bell className="w-5 h-5 text-[var(--color-text-3)]" />;
}

// 获取严重程度样式
function getSeverityStyle(severity: string) {
  switch (severity) {
    case 'danger':
      return { bg: '#FFECE8', border: '#F53F3F', color: '#F53F3F' };
    case 'warning':
      return { bg: '#FFF7E8', border: '#FF7D00', color: '#FF7D00' };
    default:
      return { bg: 'var(--accent)', border: 'var(--color-primary)', color: 'var(--color-primary)' };
  }
}

function getSeverityLabel(severity: string) {
  switch (severity) {
    case 'danger':
      return '紧急';
    case 'warning':
      return '预警';
    default:
      return '普通';
  }
}

function getNotificationCategoryMeta(type?: string | null) {
  const routeRule = getNotificationRouteRule(type);
  const group = notificationCategoryGroups.find((item) => item.category === routeRule?.category);
  return {
    label: routeRule?.categoryLabel || '其他',
    tone: group?.tone || 'var(--muted-foreground)',
    actionLabel: routeRule?.actionLabel || '查看详情',
    workbenchTodoLabel: routeRule?.workbenchTodoLabel,
  };
}

// 格式化时间
function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  if (days < 7) return `${days} 天前`;
  return date.toLocaleDateString('zh-CN');
}

export default function NotificationsPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [stats, setStats] = useState<Stats>({
    total: 0,
    unread: 0,
    today: 0,
    danger: 0,
    warning: 0,
    info: 0,
    categoryCounts: { todo: 0, risk: 0, result: 0, cc: 0, other: 0 },
  });
  const [settings, setSettings] = useState<Settings>({});
  const [loading, setLoading] = useState(true);
  const { isSuperAdmin } = usePermission();
  const canPurgeNotifications = isSuperAdmin;
  const [purging, setPurging] = useState(false);

  const purgeNonTodo = async () => {
    if (purging) return;
    if (!(await confirm({
      title: '清理非待办通知',
      description: '将删除所有非「待办」类通知（预警/风险/结果/抄送等），且不可恢复。确认继续？',
      variant: 'destructive',
    }))) return;
    setPurging(true);
    try {
      const res = await fetch('/api/notifications/purge-non-todo', { method: 'POST', credentials: 'include' });
      const json = await res.json();
      if (!res.ok || json.success === false) throw new Error(json.error || '清理失败');
      toast({
        title: '清理完成',
        description: `已删除 ${json.data?.deleted ?? 0} 条，保留待办 ${json.data?.kept ?? 0} 条`,
        variant: 'success',
      });
      await fetchData();
    } catch (error) {
      toast({ title: '清理失败', description: error instanceof Error ? error.message : '清理失败', variant: 'error' });
    } finally {
      setPurging(false);
    }
  };

  const [activeTab, setActiveTab] = useState('all');
  const [showSettings, setShowSettings] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [dingtalkSecret, setDingtalkSecret] = useState('');
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [testingWorkNotice, setTestingWorkNotice] = useState(false);
  const [pushingTodoDigest, setPushingTodoDigest] = useState(false);
  const [checking, setChecking] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [recipientUsers, setRecipientUsers] = useState<RecipientUser[]>([]);
  const [recipientBindings, setRecipientBindings] = useState<RecipientBindings>({});
  const [savedRecipientBindings, setSavedRecipientBindings] = useState<RecipientBindings>({});
  const [ruleKeyword, setRuleKeyword] = useState('');
  const [ruleFilter, setRuleFilter] = useState<RuleFilter>('all');
  const [savingRecipientBindings, setSavingRecipientBindings] = useState(false);

  const enabledRuleCount = notificationRules.filter((rule) =>
    rule.settingKeys.some((key) => settings[key]?.enabled ?? true),
  ).length;
  const scheduledRuleCount = notificationRules.filter((rule) => Boolean(rule.cron)).length;
  const availableRecipientIds = recipientUsers
    .filter((user) => user.dingtalkBound && user.dingtalkActive)
    .map((user) => user.id);
  const availableRecipientCount = availableRecipientIds.length;
  const boundRecipientCount = new Set(Object.values(recipientBindings).flat()).size;
  const hasRecipientBindingChanges = JSON.stringify(normalizeRecipientBindings(recipientBindings)) !== JSON.stringify(normalizeRecipientBindings(savedRecipientBindings));
  const unconfiguredBindingRuleCount = notificationRules.filter((rule) => {
    const enabled = rule.settingKeys.some((key) => settings[key]?.enabled ?? true);
    const configurable = recipientBindingTypes.some((item) => item.type === rule.type);
    return enabled && configurable && (recipientBindings[rule.type] || []).length === 0;
  }).length;

  const fetchData = async () => {
    try {
      const params = new URLSearchParams();
      if (activeTab === 'unread') params.append('isRead', 'false');
      if (activeTab === 'warning') params.append('severity', 'warning,danger');
      if (notificationListTabs.some((tab) => tab.category === activeTab)) params.append('category', activeTab);
      params.append('page', page.toString());
      params.append('pageSize', '20');

      const res = await fetch(`/api/notifications?${params}`);
      const data = await res.json();
      setNotifications(data.notifications || []);
      setStats(data.stats || {
        total: 0,
        unread: 0,
        today: 0,
        danger: 0,
        warning: 0,
        info: 0,
        categoryCounts: { todo: 0, risk: 0, result: 0, cc: 0, other: 0 },
      });
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (error) {
      console.error('获取数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/notifications/settings');
      const data = await res.json();
      setSettings(data.settings || {});
      setWebhookUrl(data.settings?.dingtalk_webhook?.value || '');
      setDingtalkSecret(data.settings?.dingtalk_secret?.value || '');
      const parsedBindings = parseRecipientBindings(data.settings?.dingtalk_recipient_bindings?.value);
      setRecipientBindings(parsedBindings);
      setSavedRecipientBindings(parsedBindings);
    } catch (error) {
      console.error('获取设置失败:', error);
    }
  };

  const fetchRecipientUsers = async () => {
    try {
      const res = await fetch('/api/notifications/recipient-users');
      const data = await res.json();
      if (data.success) {
        setRecipientUsers(data.users || []);
      }
    } catch (error) {
      console.error('获取接收人失败:', error);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchSettings();
      fetchRecipientUsers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const switchListTab = (value: string) => {
    setActiveTab(value);
    setPage(1);
  };

  const getListTabCount = (tab: (typeof notificationListTabs)[number]) => {
    if (tab.value === 'all') return stats.total;
    if (tab.value === 'unread') return stats.unread;
    if (tab.value === 'warning') return stats.warning + stats.danger;
    if (tab.countKey) return stats.categoryCounts?.[tab.countKey] || 0;
    return 0;
  };

  const isRuleBindingConfigurable = (type: string) => recipientBindingTypes.some((item) => item.type === type);

  const matchesNotificationRule = (rule: NotificationRuleItem) => {
    const keyword = ruleKeyword.trim().toLowerCase();
    const enabled = rule.settingKeys.some((key) => settings[key]?.enabled ?? true);
    const needsBinding = isRuleBindingConfigurable(rule.type) && enabled && (recipientBindings[rule.type] || []).length === 0;
    const text = [
      rule.title,
      rule.categoryLabel,
      rule.mode,
      rule.trigger,
      rule.target,
      rule.channel,
      rule.actionLabel,
      rule.detail,
      rule.href,
    ].join(' ').toLowerCase();

    if (ruleFilter === 'enabled' && !enabled) return false;
    if (ruleFilter === 'needsBinding' && !needsBinding) return false;
    return !keyword || text.includes(keyword);
  };

  const filteredNotificationCategoryGroups = notificationCategoryGroups
    .map((group) => {
      const allRules = notificationRules.filter((rule) => rule.category === group.category);
      return {
        ...group,
        allRules,
        rules: allRules.filter(matchesNotificationRule),
      };
    })
    .filter((group) => group.allRules.length > 0 && group.rules.length > 0);

  const visibleRuleCount = filteredNotificationCategoryGroups.reduce((total, group) => total + group.rules.length, 0);

  const setRuleRecipients = (messageType: string, mode: 'all' | 'none') => {
    setRecipientBindings((prev) => {
      if (mode === 'none') {
        const rest = { ...prev };
        delete rest[messageType];
        return rest;
      }
      return {
        ...prev,
        [messageType]: availableRecipientIds,
      };
    });
  };

  // 标记已读
  const markAsRead = async (id: number) => {
    try {
      await markNotificationRead(id);
      emitNotificationsUpdated();
      fetchData();
    } catch (error) {
      toast({ title: '操作失败', description: '无法标记已读', variant: 'error' });
    }
  };

  // 全部标记已读
  const markAllRead = async () => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAllRead: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || '无法标记已读');
      }
      emitNotificationsUpdated();
      fetchData();
      toast({ title: '成功', description: '已全部标记为已读', variant: 'success' });
    } catch (error) {
      toast({
        title: '操作失败',
        description: error instanceof Error ? error.message : '无法标记已读',
        variant: 'error',
      });
    }
  };

  // 删除通知
  const deleteNotification = async (id: number) => {
    try {
      await fetch(`/api/notifications?id=${id}`, { method: 'DELETE' });
      emitNotificationsUpdated();
      fetchData();
    } catch (error) {
      toast({ title: '删除失败', variant: 'error' });
    }
  };

  // 保存Webhook设置
  const saveWebhook = async () => {
    try {
      const webhookRes = await fetch('/api/notifications/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'dingtalk_webhook', value: webhookUrl.trim() }),
      });
      const webhookData = await webhookRes.json().catch(() => ({}));
      if (!webhookRes.ok) {
        throw new Error(webhookData.error || 'Webhook 保存失败');
      }

      const secretRes = await fetch('/api/notifications/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'dingtalk_secret', value: dingtalkSecret.trim() }),
      });
      const secretData = await secretRes.json().catch(() => ({}));
      if (!secretRes.ok) {
        throw new Error(secretData.error || '加签密钥保存失败');
      }

      toast({ title: '保存成功', description: '钉钉配置已更新', variant: 'success' });
      fetchSettings();
    } catch (error) {
      toast({
        title: '保存失败',
        description: error instanceof Error ? error.message : '请稍后重试',
        variant: 'error',
      });
    }
  };

  // 测试Webhook
  const testWebhook = async () => {
    setTestingWebhook(true);
    try {
      const res = await fetch('/api/notifications/dingtalk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test: true }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: '测试成功', description: '钉钉消息已发送，请检查群消息', variant: 'success' });
      } else {
        toast({ title: '测试失败', description: data.error || '发送失败', variant: 'error' });
      }
    } catch (error) {
      toast({ title: '测试失败', description: '网络错误', variant: 'error' });
    } finally {
      setTestingWebhook(false);
    }
  };

  // 测试钉钉个人工作通知
  const testWorkNotice = async () => {
    setTestingWorkNotice(true);
    try {
      const res = await fetch('/api/notifications/dingtalk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test: true, channel: 'work' }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: '测试成功', description: '钉钉个人工作通知已发送', variant: 'success' });
      } else {
        toast({ title: '测试失败', description: data.error || '发送失败', variant: 'error' });
      }
    } catch (error) {
      toast({ title: '测试失败', description: '网络错误', variant: 'error' });
    } finally {
      setTestingWorkNotice(false);
    }
  };

  // 手动推送待办汇总
  const pushTodoDigest = async () => {
    setPushingTodoDigest(true);
    try {
      const res = await fetch('/api/notifications/todo-digest', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || '待办汇总推送失败');
      }
      toast({
        title: '推送完成',
        description: `已发送 ${data.sentCount || 0} 人，跳过 ${data.skippedCount || 0} 人`,
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: '推送失败',
        description: error instanceof Error ? error.message : '请稍后重试',
        variant: 'error',
      });
    } finally {
      setPushingTodoDigest(false);
    }
  };

  // 执行检测
  const runCheck = async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/notifications/check?force=true', { method: 'POST', credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(
          data.error || `检测失败（HTTP ${res.status}）`,
        );
      }
      toast({
        title: '检测完成',
        description: `发现 ${data.totalNotifications ?? 0} 条新通知`,
        variant: 'success',
      });
      fetchData();
    } catch (error) {
      toast({
        title: '检测失败',
        description: error instanceof Error ? error.message : '请稍后重试',
        variant: 'error',
      });
    } finally {
      setChecking(false);
    }
  };

  // 切换通知开关
  const toggleSetting = async (key: string, enabled: boolean) => {
    try {
      const res = await fetch('/api/notifications/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || '设置保存失败');
      }
      fetchSettings();
    } catch (error) {
      toast({
        title: '设置失败',
        description: error instanceof Error ? error.message : '请稍后重试',
        variant: 'error',
      });
    }
  };

  const toggleRecipientBinding = (messageType: string, userId: number, checked: boolean) => {
    setRecipientBindings((prev) => {
      const currentIds = prev[messageType] || [];
      const nextIds = checked
        ? Array.from(new Set([...currentIds, userId]))
        : currentIds.filter((id) => id !== userId);

      if (nextIds.length === 0) {
        const rest = { ...prev };
        delete rest[messageType];
        return rest;
      }

      return {
        ...prev,
        [messageType]: nextIds,
      };
    });
  };

  const saveRecipientBindings = async () => {
    setSavingRecipientBindings(true);
    try {
      const res = await fetch('/api/notifications/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'dingtalk_recipient_bindings',
          value: JSON.stringify(recipientBindings),
          enabled: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || '接收人配置保存失败');
      }

      toast({ title: '保存成功', description: '消息类型接收人已更新', variant: 'success' });
      fetchSettings();
    } catch (error) {
      toast({
        title: '保存失败',
        description: error instanceof Error ? error.message : '请稍后重试',
        variant: 'error',
      });
    } finally {
      setSavingRecipientBindings(false);
    }
  };

  // 获取跳转链接
  const getLink = (notification: Notification): string => {
    return withNotificationId(buildNotificationActionHref(notification), notification.id);
  };

  return (
    <div className="notification-task-page space-y-6">
      {/* 页面标题 */}
      <div className="mobile-page-header flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--foreground)' }}>消息通知中心</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--muted-foreground)' }}>自动化通知管理 · 钉钉消息推送</p>
        </div>
        <div className="mobile-hero-actions flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSettings(!showSettings)}
            className="flex items-center gap-1.5"
          >
            <Settings className="w-4 h-4" />
            设置
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={runCheck}
            disabled={checking}
            className="flex items-center gap-1.5"
          >
            {checking ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            立即检测
          </Button>
        </div>
      </div>

      {/* 统计卡片 */}
      <div className="notification-metrics grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="hover:shadow-lg transition-all" style={{ background: 'var(--card)', border: '1px solid #E5E6EB' }}>
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>今日通知</p>
                <p className="text-2xl font-bold mt-1" style={{ color: 'var(--foreground)' }}>{stats.today}</p>
              </div>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'var(--accent)' }}>
                <Bell className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-all cursor-pointer" style={{ background: 'var(--card)', border: '1px solid #E5E6EB' }} onClick={() => setActiveTab('unread')}>
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>未读消息</p>
                <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-primary)' }}>{stats.unread}</p>
              </div>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'var(--accent)' }}>
                <BellRing className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-all" style={{ background: 'var(--card)', border: '1px solid #E5E6EB' }}>
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>预警消息</p>
                <p className="text-2xl font-bold mt-1" style={{ color: '#FF7D00' }}>{stats.warning + stats.danger}</p>
              </div>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#FFF7E8' }}>
                <AlertTriangle className="w-5 h-5" style={{ color: '#FF7D00' }} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="hover:shadow-lg transition-all" style={{ background: 'var(--card)', border: '1px solid #E5E6EB' }}>
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>已推送钉钉</p>
                <p className="text-2xl font-bold mt-1" style={{ color: '#00B42A' }}>
                  {notifications.filter(n => n.is_sent).length}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#E8FFEA' }}>
                <Send className="w-5 h-5" style={{ color: '#00B42A' }} />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 设置面板 */}
      {showSettings && (
        <Card style={{ background: 'var(--card)', border: '1px solid #E5E6EB' }}>
          <CardHeader className="py-3 border-b" style={{ borderColor: 'var(--border)' }}>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
              <Settings className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
              通知设置
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            {/* 钉钉Webhook设置 */}
            <div className="space-y-2">
              <label className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>钉钉群机器人 Webhook</label>
              <div className="flex gap-2">
                <Input
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://oapi.dingtalk.com/robot/send?access_token=xxx"
                  className="flex-1"
                />
                <Button variant="outline" onClick={saveWebhook} className="flex items-center gap-1">
                  <Save className="w-4 h-4" />
                  保存
                </Button>
                <Button 
                  variant="outline" 
                  onClick={testWebhook} 
                  disabled={testingWebhook || !webhookUrl}
                  className="flex items-center gap-1"
                >
                  <TestTube className="w-4 h-4" />
                  测试
                </Button>
                <Button
                  variant="outline"
                  onClick={testWorkNotice}
                  disabled={testingWorkNotice}
                  className="flex items-center gap-1"
                >
                  {testingWorkNotice ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  测试个人
                </Button>
              </div>
              <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                群机器人用于群内广播；个人工作通知使用钉钉企业内部应用配置，按接收人推送到对应钉钉账号
              </p>
              <label className="text-sm font-medium mt-3 block" style={{ color: 'var(--foreground)' }}>钉钉机器人加签密钥 (Secret)</label>
              <div className="flex gap-2">
                <Input
                  value={dingtalkSecret}
                  onChange={(e) => setDingtalkSecret(e.target.value)}
                  placeholder="SEC..."
                  className="flex-1"
                  type="password"
                />
              </div>
              <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                创建机器人时选择“加签”安全设置，获取SEC开头的密钥
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: '自动规则',
                  value: `${enabledRuleCount}/${notificationRules.length}`,
                  desc: '已启用 / 全部',
                  color: 'var(--color-primary)',
                },
                {
                  label: '可接收人员',
                  value: `${availableRecipientCount}`,
                  desc: '已绑定且未停用',
                  color: '#00A870',
                },
                {
                  label: '已绑定接收人',
                  value: `${boundRecipientCount}`,
                  desc: '消息类型已勾选',
                  color: '#165DFF',
                },
                {
                  label: '定时任务',
                  value: `${scheduledRuleCount}`,
                  desc: '需部署平台定时调用',
                  color: '#FF7D00',
                },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border p-3" style={{ borderColor: 'var(--border)', background: 'var(--card)' }}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{item.label}</p>
                      <p className="mt-1 text-xl font-semibold" style={{ color: item.color }}>{item.value}</p>
                    </div>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: item.color }} />
                  </div>
                  <p className="mt-2 text-xs" style={{ color: 'var(--muted-foreground)' }}>{item.desc}</p>
                </div>
              ))}
            </div>

            {/* 通知开关 */}
            <div className="space-y-3 pt-2">
              <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>通知开关</p>
              <div className="grid gap-3 lg:grid-cols-2">
                {notificationSettings.map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-3 p-3 rounded-lg" style={{ background: 'var(--muted)' }}>
                    <div className="min-w-0">
                      <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>{item.label}</p>
                      <p className="text-xs leading-5" style={{ color: 'var(--muted-foreground)' }}>{item.desc}</p>
                    </div>
                    <Switch
                      checked={settings[item.key]?.enabled ?? false}
                      onCheckedChange={(checked) => toggleSetting(item.key, checked)}
                      className="shrink-0 data-[state=checked]:bg-primary"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4 pt-2">
              <div className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: 'var(--color-primary-light)', background: 'var(--accent)' }}>
                <div>
                  <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>自动推送生效条件</p>
                  <p className="mt-1 text-xs leading-5" style={{ color: 'var(--muted-foreground)' }}>
                    实时类消息由业务动作触发；定时类消息需要部署平台按计划调用接口。个人通知按流程负责人或项目角色精准推送，群机器人只用于公司级广播。
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={runCheck}
                    disabled={checking}
                    className="flex items-center gap-1"
                  >
                    {checking ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                    检测预警
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={pushTodoDigest}
                    disabled={pushingTodoDigest}
                    className="flex items-center gap-1"
                  >
                    {pushingTodoDigest ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    推送待办汇总
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>消息类型与接收人</p>
                  <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    按待办、风险、结果、抄送分组核对自动推送规则；可绑定接收人的消息可在对应卡片里直接勾选。
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {hasRecipientBindingChanges && (
                    <Badge variant="secondary" className="bg-orange-50 text-orange-700">有未保存修改</Badge>
                  )}
                  <Button
                    variant={hasRecipientBindingChanges ? 'default' : 'outline'}
                    size="sm"
                    onClick={saveRecipientBindings}
                    disabled={savingRecipientBindings || !hasRecipientBindingChanges}
                    className="flex items-center gap-1"
                  >
                    {savingRecipientBindings ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    保存接收人配置
                  </Button>
                </div>
              </div>

              {recipientUsers.length === 0 && (
                <div className="rounded-lg border p-4 text-sm" style={{ borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}>
                  暂无可绑定用户，请先在用户与权限中维护人员。已有流程负责人或项目角色的消息仍会按业务规则推送。
                </div>
              )}

              {unconfiguredBindingRuleCount > 0 && (
                <div className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: '#FFD8B8', background: '#FFF7E8', color: '#AD5A00' }}>
                  还有 {unconfiguredBindingRuleCount} 类已启用消息没有绑定固定接收人；如业务流程已有负责人仍会按负责人推送。
                </div>
              )}

              <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto]">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--muted-foreground)' }} />
                  <Input
                    value={ruleKeyword}
                    onChange={(event) => setRuleKeyword(event.target.value)}
                    placeholder="搜索消息类型、触发条件、接收对象"
                    className="pl-9"
                  />
                </div>
                <div className="flex gap-2 overflow-x-auto">
                  {[
                    { value: 'all', label: '全部规则' },
                    { value: 'enabled', label: '已启用' },
                    { value: 'needsBinding', label: '未配接收人' },
                  ].map((item) => (
                    <Button
                      key={item.value}
                      type="button"
                      variant={ruleFilter === item.value ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setRuleFilter(item.value as RuleFilter)}
                      className="shrink-0"
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4">
                {visibleRuleCount === 0 && (
                  <div className="rounded-lg border p-4 text-sm" style={{ borderColor: 'var(--border)', color: 'var(--muted-foreground)' }}>
                    没有匹配的消息规则，请调整搜索关键词或筛选条件。
                  </div>
                )}
                {filteredNotificationCategoryGroups.map((group) => {
                  const enabledCount = group.allRules.filter((rule) => rule.settingKeys.some((key) => settings[key]?.enabled ?? true)).length;
                  return (
                    <div key={group.category} className="rounded-lg border" style={{ borderColor: 'var(--border)', background: 'var(--card)' }}>
                      <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: 'var(--border)', background: 'var(--muted)' }}>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ background: group.tone }} />
                            <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>{group.label}</p>
                            <Badge variant="outline">{enabledCount}/{group.allRules.length} 已启用</Badge>
                            {group.rules.length !== group.allRules.length && (
                              <Badge variant="secondary">当前显示 {group.rules.length}</Badge>
                            )}
                          </div>
                          <p className="mt-1 text-xs" style={{ color: 'var(--muted-foreground)' }}>{group.desc}</p>
                        </div>
                        <Badge variant="secondary">{group.allRules.length} 类消息</Badge>
                      </div>

                      <div className="grid gap-3 p-3 lg:grid-cols-2">
                        {group.rules.map((rule) => {
                          const enabled = rule.settingKeys.some((key) => settings[key]?.enabled ?? true);
                          const isScheduled = rule.mode.includes('定时');
                          const bindingItem = recipientBindingTypes.find((item) => item.type === rule.type);
                          const selectedIds = recipientBindings[rule.type] || [];
                          const needsBinding = Boolean(bindingItem) && enabled && selectedIds.length === 0;

                          return (
                            <div key={rule.type} className="rounded-lg border p-3" style={{ borderColor: 'var(--border)', background: enabled ? 'var(--card)' : 'var(--muted)' }}>
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>{rule.title}</p>
                                    <Badge variant={isScheduled ? 'secondary' : 'outline'}>{rule.mode}</Badge>
                                    {rule.workbenchTodoLabel && <Badge variant="outline">工作台：{rule.workbenchTodoLabel}</Badge>}
                                    {needsBinding && <Badge variant="secondary" className="bg-orange-50 text-orange-700">未配接收人</Badge>}
                                  </div>
                                  <p className="mt-1 text-xs leading-5" style={{ color: 'var(--muted-foreground)' }}>{rule.detail}</p>
                                </div>
                                <Badge variant={enabled ? 'default' : 'secondary'} className="shrink-0">{enabled ? '已启用' : '已停用'}</Badge>
                              </div>

                              <div className="mt-3 grid gap-2 rounded-md px-3 py-2 text-xs" style={{ background: 'var(--muted)', color: 'var(--muted-foreground)' }}>
                                <p>触发条件：{rule.trigger}</p>
                                <p>接收对象：{rule.target}</p>
                                <p>推送通道：{rule.channel}</p>
                                <p>建议动作：{rule.actionLabel}</p>
                                <p className="break-all">处理入口：{rule.href}</p>
                                {rule.cron && (
                                  <p className="break-all" style={{ color: 'var(--color-primary)' }}>定时接口：{rule.cron}</p>
                                )}
                              </div>

                              <div className="mt-3 rounded-md border px-3 py-2 text-xs" style={{ borderColor: 'var(--color-primary-light)', background: 'var(--accent)', color: 'var(--muted-foreground)' }}>
                                <p className="font-medium" style={{ color: 'var(--foreground)' }}>钉钉样例</p>
                                <p className="mt-1">【{rule.categoryLabel}】{rule.title}</p>
                                <p className="mt-1">摘要：{getSampleSummary(rule.type)}</p>
                                <p className="mt-1">入口：{rule.href}</p>
                              </div>

                              {bindingItem && recipientUsers.length > 0 && (
                                <div className="mt-3">
                                  <div className="mb-2 flex flex-wrap items-center gap-2">
                                    <p className="text-xs font-medium" style={{ color: 'var(--foreground)' }}>绑定接收人</p>
                                    <Badge variant="outline">{selectedIds.length} 人</Badge>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setRuleRecipients(rule.type, 'all')}
                                      disabled={availableRecipientIds.length === 0}
                                      className="h-7 px-2 text-xs"
                                    >
                                      全选可接收
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setRuleRecipients(rule.type, 'none')}
                                      disabled={selectedIds.length === 0}
                                      className="h-7 px-2 text-xs"
                                    >
                                      清空
                                    </Button>
                                  </div>
                                  <div className="grid gap-2 sm:grid-cols-2">
                                    {recipientUsers.map((user) => {
                                      const disabled = !user.dingtalkBound || !user.dingtalkActive;
                                      const checked = selectedIds.includes(user.id);
                                      return (
                                        <label
                                          key={`${rule.type}-${user.id}`}
                                          className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs ${
                                            disabled ? 'opacity-60' : 'cursor-pointer hover:bg-muted/40'
                                          }`}
                                          style={{ borderColor: checked ? 'var(--color-primary)' : 'var(--border)', background: checked ? 'var(--accent)' : 'var(--card)' }}
                                        >
                                          <div className="flex min-w-0 items-center gap-2">
                                            <Checkbox
                                              checked={checked}
                                              disabled={disabled}
                                              onCheckedChange={(value) => toggleRecipientBinding(rule.type, user.id, value === true)}
                                            />
                                            <div className="min-w-0">
                                              <p className="truncate font-medium" style={{ color: 'var(--foreground)' }}>{user.name || user.username}</p>
                                              <p className="truncate" style={{ color: 'var(--muted-foreground)' }}>{user.role || '未设置角色'}</p>
                                            </div>
                                          </div>
                                          {disabled && (
                                            <Badge variant="secondary" className="shrink-0">
                                              {!user.dingtalkBound ? '未绑定' : '停用'}
                                            </Badge>
                                          )}
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 消息列表 */}
      <Card className="notification-list-panel" style={{ background: 'var(--card)', border: '1px solid #E5E6EB' }}>
        <CardHeader className="py-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Tabs value={activeTab} onValueChange={switchListTab} className="min-w-0">
              <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
                {notificationListTabs.map((tab) => {
                  const count = getListTabCount(tab);
                  return (
                    <TabsTrigger key={tab.value} value={tab.value} className="shrink-0">
                      {tab.label}
                      {count > 0 && (
                        <span className="ml-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-none text-primary-foreground tabular-nums">
                          {count}
                        </span>
                      )}
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>
            <div className="flex flex-wrap items-center gap-1">
              {stats.unread > 0 && (
                <Button variant="ghost" size="sm" onClick={markAllRead} className="text-xs">
                  <CheckCheck className="w-4 h-4 mr-1" />
                  全部已读
                </Button>
              )}
              {canPurgeNotifications && (
                <Button variant="ghost" size="sm" onClick={() => void purgeNonTodo()} className="text-xs text-[#CB2634]">
                  只保留待办（清除其他）
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="py-12 text-center">
              <RefreshCw className="w-8 h-8 mx-auto animate-spin" style={{ color: 'var(--color-primary)' }} />
              <p className="mt-2 text-sm" style={{ color: 'var(--muted-foreground)' }}>加载中...</p>
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-12 text-center">
              <Bell className="w-12 h-12 mx-auto" style={{ color: 'var(--muted-foreground)' }} />
              <p className="mt-2 text-sm" style={{ color: 'var(--muted-foreground)' }}>暂无通知</p>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {notifications.map((notification) => {
                const severityStyle = getSeverityStyle(notification.severity);
                const categoryMeta = getNotificationCategoryMeta(notification.type);
                const isUnreadItem = isNotificationUnread(notification.is_read);
                return (
                  <div
                    key={notification.id}
                    className={`notification-card-item relative flex items-start gap-4 p-4 transition-colors ${
                      isUnreadItem ? 'bg-accent/40' : 'hover:bg-muted/40'
                    }`}
                  >
                    {/* 未读左侧类型色条 */}
                    {isUnreadItem && (
                      <span
                        className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-sm"
                        style={{ background: categoryMeta.tone }}
                      />
                    )}
                    {/* 图标 */}
                    <div className="flex-shrink-0 mt-0.5">
                      {getNotificationIcon(notification.type, notification.severity)}
                    </div>

                    {/* 内容 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>
                              {notification.title}
                            </p>
                            <span
                              className="inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium"
                              style={{ background: `${categoryMeta.tone}14`, color: categoryMeta.tone }}
                            >
                              {categoryMeta.label}
                            </span>
                            <span
                              className="inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium"
                              style={{ background: severityStyle.bg, color: severityStyle.color }}
                            >
                              {getSeverityLabel(notification.severity)}
                            </span>
                            {isUnreadItem && (
                              <Badge variant="secondary" className="text-xs">新</Badge>
                            )}
                            {notification.priority === 2 && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-red-50 text-red-700">高优先级</span>
                            )}
                            {notification.priority === 1 && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-orange-50 text-orange-700">重要</span>
                            )}
                          </div>
                          <p className="text-sm mt-1 whitespace-pre-line" style={{ color: 'var(--muted-foreground)' }}>
                            {notification.content}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                            {categoryMeta.workbenchTodoLabel && (
                              <span className="rounded bg-[var(--color-muted)] px-2 py-0.5">工作台：{categoryMeta.workbenchTodoLabel}</span>
                            )}
                            <span className="rounded bg-[var(--color-muted)] px-2 py-0.5">
                              钉钉：{notification.is_sent ? '已推送' : '未推送'}
                            </span>
                            <span className="rounded bg-[var(--color-muted)] px-2 py-0.5">
                              动作：{categoryMeta.actionLabel}
                            </span>
                          </div>
                        </div>
                        <span className="text-xs whitespace-nowrap" style={{ color: 'var(--muted-foreground)' }}>
                          {formatTime(notification.created_at)}
                        </span>
                      </div>

                      {/* 操作按钮 */}
                      <div className="notification-card-actions flex items-center gap-2 mt-2">
                        <Link
                          href={getLink(notification)}
                          onClick={() => {
                            if (isUnreadItem) void markAsRead(notification.id);
                          }}
                          className="text-xs flex items-center gap-1 hover:underline"
                          style={{ color: 'var(--color-primary)' }}
                        >
                          查看详情 <ChevronRight className="w-3 h-3" />
                        </Link>
                        {isUnreadItem && (
                          <button
                            onClick={() => markAsRead(notification.id)}
                            className="text-xs px-2 py-0.5 rounded hover:bg-[var(--color-muted)]"
                            style={{ color: 'var(--muted-foreground)' }}
                          >
                            标记已读
                          </button>
                        )}
                        <button
                          onClick={() => deleteNotification(notification.id)}
                          className="text-xs px-2 py-0.5 rounded hover:bg-[var(--color-muted)]"
                          style={{ color: '#F53F3F' }}
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 分页 */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 py-4 border-t" style={{ borderColor: 'var(--border)' }}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                上一页
              </Button>
              <span className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                下一页
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
