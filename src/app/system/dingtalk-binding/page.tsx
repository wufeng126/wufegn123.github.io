'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserCog,
  UserX,
  Users,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getUserDisplayName } from '@/lib/user-display-name';

type PermissionUser = {
  id: number;
  username: string;
  name?: string | null;
  role?: string | null;
  is_disabled?: boolean | null;
  role_ids?: number[];
  role_names?: string;
  roles?: Array<{ id: number; name: string; code?: string | null }>;
  allowed_projects?: number[];
  dingtalk_bound?: boolean;
  dingtalk_info?: {
    user_id?: string | null;
    name?: string | null;
    mobile?: string | null;
    dept_id?: string | null;
    active?: boolean | null;
    last_sync?: string | null;
  } | null;
  created_at?: string;
  last_login?: string | null;
};

type SyncStatus = {
  totalContacts: number;
  activeContacts: number;
  lastSyncTime: string | null;
  pendingAccounts: number;
  enabledAccounts: number;
  disabledAccounts: number;
  boundAccounts: number;
};

type DingTalkConfigStatus = {
  configured: boolean;
  config?: Record<string, string | boolean>;
};

type DingTalkContact = {
  id: number;
  dingtalk_user_id: string;
  name: string;
  mobile?: string | null;
  dept_name_list?: string | null;
  active?: boolean | null;
  title?: string | null;
  sync_time?: string | null;
};

function formatDateTime(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('zh-CN', { hour12: false });
}

function getAccountStatus(user: PermissionUser) {
  if (user.role === 'pending' || (user.role_ids || []).length === 0) {
    return { label: '待分配', className: 'border-orange-200 bg-orange-50 text-orange-700' };
  }
  if (user.is_disabled) {
    return { label: '已禁用', className: 'border-red-200 bg-red-50 text-red-700' };
  }
  return { label: '已启用', className: 'border-green-200 bg-green-50 text-green-700' };
}

function matchUserKeyword(user: PermissionUser, keyword: string) {
  if (!keyword) return true;
  const search = keyword.toLowerCase();
  return [
    user.username,
    user.name,
    user.dingtalk_info?.name,
    user.dingtalk_info?.mobile,
    user.dingtalk_info?.user_id,
    user.role_names,
  ]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(search));
}

function matchContactKeyword(contact: DingTalkContact, keyword: string) {
  if (!keyword) return true;
  const search = keyword.toLowerCase();
  return [contact.name, contact.mobile, contact.dingtalk_user_id, contact.dept_name_list, contact.title]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(search));
}

export default function DingtalkBindingPage() {
  // 统一入口：旧路径自动跳转到系统管理 Tab 容器，避免同一配置两个地址
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (pathname === '/system/dingtalk-binding') {
      router.replace('/system-management?tab=dingtalk');
    }
  }, [pathname, router]);

  const { toast } = useToast();
  // 钉钉通道自检
  const [selfTestLoading, setSelfTestLoading] = useState<'check' | 'send' | 'union' | null>(null);
  const [selfTestResult, setSelfTestResult] = useState<{ success?: boolean; message?: string; checks?: string[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [activeTab, setActiveTab] = useState('pending');
  const [users, setUsers] = useState<PermissionUser[]>([]);
  const [contacts, setContacts] = useState<DingTalkContact[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [configStatus, setConfigStatus] = useState<DingTalkConfigStatus | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, statusRes, contactsRes, configRes] = await Promise.all([
        fetch('/api/system/permission/users'),
        fetch('/api/dingtalk/contacts?status=true'),
        fetch('/api/dingtalk/contacts?active_only=false&limit=200'),
        fetch('/api/dingtalk/config'),
      ]);

      const [usersData, statusData, contactsData, configData] = await Promise.all([
        usersRes.json(),
        statusRes.json(),
        contactsRes.json(),
        configRes.json(),
      ]);

      if (usersData.success) setUsers(usersData.users || []);
      if (statusData.success) setSyncStatus(statusData.data || null);
      if (contactsData.success) setContacts(contactsData.data || []);
      if (configData.success) setConfigStatus(configData.data || null);
    } catch {
      toast({ title: '读取失败', description: '无法读取钉钉集成数据', variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
    });
  }, [loadData]);

  const dingTalkUsers = useMemo(
    () => users.filter((user) => user.dingtalk_bound || user.dingtalk_info?.user_id),
    [users]
  );

  const pendingUsers = useMemo(
    () =>
      dingTalkUsers.filter(
        (user) => user.role === 'pending' || (user.role_ids || []).length === 0
      ),
    [dingTalkUsers]
  );

  const enabledUsers = useMemo(
    () =>
      dingTalkUsers.filter(
        (user) =>
          user.role !== 'pending' &&
          (user.role_ids || []).length > 0 &&
          !user.is_disabled &&
          user.dingtalk_info?.active !== false
      ),
    [dingTalkUsers]
  );

  const disabledUsers = useMemo(
    () =>
      dingTalkUsers.filter((user) => Boolean(user.is_disabled)),
    [dingTalkUsers]
  );

  const filteredPendingUsers = pendingUsers.filter((user) => matchUserKeyword(user, keyword));
  const filteredEnabledUsers = enabledUsers.filter((user) => matchUserKeyword(user, keyword));
  const filteredDisabledUsers = disabledUsers.filter((user) => matchUserKeyword(user, keyword));
  const filteredContacts = contacts.filter((contact) => matchContactKeyword(contact, keyword));

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/dingtalk/contacts/sync', { method: 'POST' });
      const data = await res.json();
      if (!data.success) {
        toast({ title: '同步失败', description: data.error || '请检查钉钉配置', variant: 'error' });
        return;
      }
      toast({
        title: '同步完成',
        description: data.message || `已同步 ${data.data?.userCount || 0} 名钉钉人员`,
      });
      await loadData();
    } catch {
      toast({ title: '同步失败', description: '网络或服务异常', variant: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  const goPermission = () => {
    router.push('/system-management?tab=permission');
  };

  const statCards = [
    {
      title: '钉钉配置',
      value: configStatus?.configured ? '已配置' : '未配置',
      desc: configStatus?.configured ? '可执行通讯录同步和免登录' : '请先配置 AppKey / AppSecret / CorpId',
      icon: Smartphone,
      tone: configStatus?.configured ? 'text-green-700 bg-green-50' : 'text-red-700 bg-red-50',
    },
    {
      title: '通讯录人员',
      value: `${syncStatus?.activeContacts || 0}/${syncStatus?.totalContacts || 0}`,
      desc: `最近同步：${formatDateTime(syncStatus?.lastSyncTime)}`,
      icon: Users,
      tone: 'text-blue-700 bg-blue-50',
    },
    {
      title: '待分配账号',
      value: String(syncStatus?.pendingAccounts ?? pendingUsers.length),
      desc: '需分配岗位模板和项目后才能登录',
      icon: UserCog,
      tone: 'text-orange-700 bg-orange-50',
    },
    {
      title: '自动禁用账号',
      value: String(syncStatus?.disabledAccounts ?? disabledUsers.length),
      desc: '钉钉离职/停用后自动禁止登录',
      icon: UserX,
      tone: 'text-red-700 bg-red-50',
    },
  ];

  const runSelfTest = async (action: 'check' | 'send' | 'union') => {
    setSelfTestLoading(action);
    setSelfTestResult(null);
    try {
      if (action === 'check') {
        const res = await fetch('/api/dingtalk/self-test', { credentials: 'include', cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || json.success === false) throw new Error(json.error || '自检失败');
        const d = json.data || {};
        const lines = [
          `应用配置：${d.config?.configured ? '✅ 完整' : '❌ 不完整'}（AppKey ${d.config?.has_app_key ? '有' : '无'} / Secret ${d.config?.has_app_secret ? '有' : '无'} / AgentId ${d.config?.has_agent_id ? '有' : '无'}）`,
          `当前账号：${d.me?.name || ''}（${d.me?.role || ''}），钉钉绑定：${d.me?.dingtalk_bound ? '✅ 已绑定' : '❌ 未绑定'}`,
          `通知路由：${d.routing?.team_settlement_approval ? '✅ 已登记' : '❌ 未登记'}`,
          ...(d.hints || []),
        ];
        setSelfTestResult({ success: Boolean(d.config?.configured && d.me?.dingtalk_bound), message: '自检完成', checks: lines });
      } else {
        const res = await fetch('/api/dingtalk/self-test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ action: action === 'send' ? 'send-test' : 'check-union-id' }),
        });
        const json = await res.json();
        if (!res.ok || json.success === false) throw new Error(json.error || '执行失败');
        setSelfTestResult({ success: Boolean(json.data?.success), message: json.data?.message || '', checks: [] });
      }
    } catch (error) {
      setSelfTestResult({ success: false, message: error instanceof Error ? error.message : '执行失败', checks: [] });
    } finally {
      setSelfTestLoading(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">组织与账号集成</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            钉钉作为普通员工唯一账号来源；同步后生成待分配账号，完成岗位和项目分配后正式启用。
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Button variant="outline" onClick={loadData} disabled={loading || syncing} className="w-full sm:w-auto">
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </Button>
          <Button onClick={handleSync} disabled={syncing} className="w-full sm:w-auto">
            <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? '同步中' : '立即同步钉钉'}
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.title}>
              <CardContent className="flex items-start gap-3 p-4">
                <div className={`rounded-lg p-2 ${card.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground">{card.title}</p>
                  <p className="mt-1 text-2xl font-semibold text-foreground">{card.value}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{card.desc}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-dashed">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-foreground">钉钉通道自检</p>
              <p className="mt-0.5 text-xs text-muted-foreground">没收到通知时先点这里，能直接定位是配置、绑定还是权限问题。</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => void runSelfTest('check')} disabled={selfTestLoading !== null}>
                {selfTestLoading === 'check' ? '检查中…' : '检查配置与绑定'}
              </Button>
              <Button variant="outline" size="sm" onClick={() => void runSelfTest('union')} disabled={selfTestLoading !== null}>
                {selfTestLoading === 'union' ? '检查中…' : '检查待办权限'}
              </Button>
              <Button size="sm" onClick={() => void runSelfTest('send')} disabled={selfTestLoading !== null}>
                {selfTestLoading === 'send' ? '发送中…' : '发送测试通知'}
              </Button>
            </div>
          </div>
          {selfTestResult ? (
            <div className={`rounded-lg px-3 py-2 text-xs ${selfTestResult.success ? 'bg-[#F6FFED] text-[#237804]' : 'bg-[#FFF2F0] text-[#CB2634]'}`}>
              <p className="font-medium">{selfTestResult.message}</p>
              {selfTestResult.checks && selfTestResult.checks.length > 0 ? (
                <ul className="mt-1 list-disc pl-4">
                  {selfTestResult.checks.map((line, index) => <li key={index}>{line}</li>)}
                </ul>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-blue-100 bg-blue-50/60">
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
            <div>
              <p className="font-medium text-blue-950">账号启用规则</p>
              <p className="mt-1 text-sm leading-6 text-blue-800">
                每天自动同步钉钉人员。新人员进入待分配账号；超级管理员在“用户与权限”中分配岗位模板、可访问项目和项目身份后，账号才允许登录。
              </p>
            </div>
          </div>
          <Button variant="outline" className="w-full bg-card lg:w-auto" onClick={goPermission}>
            去用户与权限分配
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>账号同步台账</CardTitle>
            <CardDescription>
              只展示钉钉来源账号，不再维护未绑定系统账号入口。
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground/80" />
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索姓名 / 手机 / userId"
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent className="px-3 pb-4 sm:px-6 sm:pb-6">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <div className="overflow-x-auto pb-1">
              <TabsList className="w-max min-w-full justify-start">
                <TabsTrigger value="pending" className="whitespace-nowrap">待分配账号</TabsTrigger>
                <TabsTrigger value="enabled" className="whitespace-nowrap">已启用账号</TabsTrigger>
                <TabsTrigger value="disabled" className="whitespace-nowrap">已禁用账号</TabsTrigger>
                <TabsTrigger value="contacts" className="whitespace-nowrap">钉钉通讯录</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="pending" className="mt-4">
              <UserTable
                users={filteredPendingUsers}
                loading={loading}
                emptyText="暂无待分配账号"
                actionLabel="去分配"
                onAction={goPermission}
              />
            </TabsContent>

            <TabsContent value="enabled" className="mt-4">
              <UserTable
                users={filteredEnabledUsers}
                loading={loading}
                emptyText="暂无已启用钉钉账号"
              />
            </TabsContent>

            <TabsContent value="disabled" className="mt-4">
              <UserTable
                users={filteredDisabledUsers}
                loading={loading}
                emptyText="暂无自动禁用账号"
              />
            </TabsContent>

            <TabsContent value="contacts" className="mt-4">
              <ContactsTable contacts={filteredContacts} loading={loading} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

function UserTable({
  users,
  loading,
  emptyText,
  actionLabel,
  onAction,
}: {
  users: PermissionUser[];
  loading: boolean;
  emptyText: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  if (users.length === 0) {
    return (
      <div className="flex min-h-48 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
        {loading ? '正在读取账号...' : emptyText}
      </div>
    );
  }

  return (
    <>
    <div className="hidden table-sticky max-h-[68vh] overflow-auto md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>状态</TableHead>
            <TableHead>姓名</TableHead>
            <TableHead>手机号</TableHead>
            <TableHead>岗位模板</TableHead>
            <TableHead>可访问项目</TableHead>
            <TableHead>钉钉 UserId</TableHead>
            <TableHead>最后同步</TableHead>
            {actionLabel && <TableHead>操作</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => {
            const status = getAccountStatus(user);
            return (
              <TableRow key={user.id}>
                <TableCell>
                  <Badge variant="outline" className={status.className}>
                    {status.label}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="font-medium text-foreground">{getUserDisplayName(user)}</div>
                  <div className="text-xs text-muted-foreground">{user.username}</div>
                </TableCell>
                <TableCell>{user.dingtalk_info?.mobile || '-'}</TableCell>
                <TableCell>
                  {(user.roles || []).length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {(user.roles || []).map((role) => (
                        <Badge key={role.id} variant="secondary">{role.name}</Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-orange-600">未分配</span>
                  )}
                </TableCell>
                <TableCell>
                  {(user.allowed_projects || []).length > 0 ? `${user.allowed_projects?.length} 个项目` : '-'}
                </TableCell>
                <TableCell className="font-mono text-xs">{user.dingtalk_info?.user_id || '-'}</TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {formatDateTime(user.dingtalk_info?.last_sync)}
                </TableCell>
                {actionLabel && (
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={onAction}>
                      <UserCheck className="mr-1 h-4 w-4" />
                      {actionLabel}
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
    <div className="space-y-3 md:hidden">
      {users.map((user) => {
        const status = getAccountStatus(user);
        return (
          <article key={user.id} className="rounded-lg border border-border bg-card p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{getUserDisplayName(user)}</p>
                <p className="mt-1 truncate text-xs text-muted-foreground">{user.username}</p>
              </div>
              <Badge variant="outline" className={`${status.className} shrink-0`}>
                {status.label}
              </Badge>
            </div>

            <div className="mt-3 grid gap-2 text-xs">
              <div className="flex justify-between gap-3">
                <span className="shrink-0 text-muted-foreground">手机号</span>
                <span className="truncate font-medium text-foreground">{user.dingtalk_info?.mobile || '-'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="shrink-0 text-muted-foreground">岗位模板</span>
                <span className="truncate font-medium text-foreground">
                  {(user.roles || []).length > 0 ? (user.roles || []).map((role) => role.name).join('、') : '未分配'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="shrink-0 text-muted-foreground">可访问项目</span>
                <span className="font-medium text-foreground">
                  {(user.allowed_projects || []).length > 0 ? `${user.allowed_projects?.length} 个项目` : '-'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="shrink-0 text-muted-foreground">最后同步</span>
                <span className="truncate text-right text-muted-foreground">{formatDateTime(user.dingtalk_info?.last_sync)}</span>
              </div>
            </div>

            {actionLabel && (
              <Button variant="outline" size="sm" onClick={onAction} className="mt-3 w-full">
                <UserCheck className="mr-1 h-4 w-4" />
                {actionLabel}
              </Button>
            )}
          </article>
        );
      })}
    </div>
    </>
  );
}

function ContactsTable({ contacts, loading }: { contacts: DingTalkContact[]; loading: boolean }) {
  if (contacts.length === 0) {
    return (
      <div className="flex min-h-48 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
        {loading ? '正在读取通讯录...' : '暂无钉钉通讯录数据'}
      </div>
    );
  }

  return (
    <>
    <div className="hidden table-sticky max-h-[68vh] overflow-auto md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>状态</TableHead>
            <TableHead>姓名</TableHead>
            <TableHead>手机号</TableHead>
            <TableHead>职务</TableHead>
            <TableHead>部门</TableHead>
            <TableHead>钉钉 UserId</TableHead>
            <TableHead>同步时间</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {contacts.map((contact) => (
            <TableRow key={contact.id}>
              <TableCell>
                {contact.active === false ? (
                  <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700">
                    <AlertCircle className="mr-1 h-3 w-3" />
                    停用
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-green-200 bg-green-50 text-green-700">
                    <CheckCircle2 className="mr-1 h-3 w-3" />
                    在职
                  </Badge>
                )}
              </TableCell>
              <TableCell className="font-medium text-foreground">{contact.name}</TableCell>
              <TableCell>{contact.mobile || '-'}</TableCell>
              <TableCell>{contact.title || '-'}</TableCell>
              <TableCell className="max-w-64 truncate">{contact.dept_name_list || '-'}</TableCell>
              <TableCell className="font-mono text-xs">{contact.dingtalk_user_id}</TableCell>
              <TableCell className="text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="h-3 w-3" />
                  {formatDateTime(contact.sync_time)}
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
    <div className="space-y-3 md:hidden">
      {contacts.map((contact) => (
        <article key={contact.id} className="rounded-lg border border-border bg-card p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{contact.name}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">{contact.mobile || '-'}</p>
            </div>
            {contact.active === false ? (
              <Badge variant="outline" className="shrink-0 border-red-200 bg-red-50 text-red-700">
                <AlertCircle className="mr-1 h-3 w-3" />
                停用
              </Badge>
            ) : (
              <Badge variant="outline" className="shrink-0 border-green-200 bg-green-50 text-green-700">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                在职
              </Badge>
            )}
          </div>
          <div className="mt-3 grid gap-2 text-xs">
            <div className="flex justify-between gap-3">
              <span className="shrink-0 text-muted-foreground">职务</span>
              <span className="truncate font-medium text-foreground">{contact.title || '-'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="shrink-0 text-muted-foreground">部门</span>
              <span className="truncate font-medium text-foreground">{contact.dept_name_list || '-'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="shrink-0 text-muted-foreground">钉钉 UserId</span>
              <span className="truncate font-mono text-foreground">{contact.dingtalk_user_id}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="shrink-0 text-muted-foreground">同步时间</span>
              <span className="truncate text-right text-muted-foreground">{formatDateTime(contact.sync_time)}</span>
            </div>
          </div>
        </article>
      ))}
    </div>
    </>
  );
}
