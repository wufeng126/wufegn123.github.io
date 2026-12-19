'use client';

import { useConfirm } from '@/hooks/use-confirm';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, ClipboardList, List, Plus, RefreshCw, Save } from 'lucide-react';
import { Header, Message, PageShell, formatMoney, formatNumber, readJson, statusBadgeClass, statusText, todayISO, toNumber, useProjects } from './team-shared';
import type { Project, TeamGroup, TeamSettlement } from './team-shared';

const emptySummary = { count: 0, quantity_amount: 0, split_amount: 0, total_hours: 0, deduction_total: 0, payable_amount: 0, planned_payment: 0, retained_amount: 0, paid_amount: 0, unpaid_amount: 0 };

function SettlementFilters({
  projects,
  groups,
  projectId,
  teamId,
  month,
  onProjectId,
  onTeamId,
  onMonth,
}: {
  projects: Project[];
  groups: TeamGroup[];
  projectId: string;
  teamId: string;
  month: string;
  onProjectId: (value: string) => void;
  onTeamId: (value: string) => void;
  onMonth: (value: string) => void;
}) {
  return (
    <section className="grid gap-3 rounded-lg border border-[#E5E8EF] bg-white p-4 shadow-sm md:grid-cols-3">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-[#86909C]">项目</span>
        <select value={projectId} onChange={(event) => onProjectId(event.target.value)} className="h-10 w-full rounded-md border border-[#DDE2EB] bg-white px-3 text-sm outline-none focus:border-[var(--color-primary)]">
          <option value="">全部项目</option>
          {projects.map((project) => <option key={project.id} value={String(project.id)}>{project.name}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-[#86909C]">班组</span>
        <select value={teamId} onChange={(event) => onTeamId(event.target.value)} className="h-10 w-full rounded-md border border-[#DDE2EB] bg-white px-3 text-sm outline-none focus:border-[var(--color-primary)]">
          <option value="">全部班组</option>
          {groups.map((group) => <option key={group.id} value={String(group.id)}>{group.name}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-[#86909C]">结算月份 <span className="text-[#C0C6CF]">（留空=全部）</span></span>
        <input type="month" value={month} onChange={(event) => onMonth(event.target.value)} className="h-10 w-full rounded-md border border-[#DDE2EB] bg-white px-3 text-sm outline-none focus:border-[var(--color-primary)]" />
      </label>
    </section>
  );
}

export function TeamSettlementLedgerPageClient() {
  const { projects, projectMessage } = useProjects();
  const searchParams = useSearchParams();
  const [groups, setGroups] = useState<TeamGroup[]>([]);
  const [settlements, setSettlements] = useState<TeamSettlement[]>([]);
  const [summary, setSummary] = useState(emptySummary);
  const [viewMode, setViewMode] = useState<'summary' | 'detail'>(() => {
    const urlView = searchParams.get('view');
    if (urlView === 'detail' || urlView === 'summary') return urlView;
    // 手机默认进「结算明细」卡片视图，避免一进来就是需要左右拖的宽表
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) return 'detail';
    return 'summary';
  });
  const [projectId, setProjectId] = useState(searchParams.get('projectId') || '');
  const [teamId, setTeamId] = useState(searchParams.get('teamId') || '');
  // 月份默认空（全部月份），仅用户主动选择时才按月份筛选
  const [month, setMonth] = useState(searchParams.get('month') || '');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [paySettlement, setPaySettlement] = useState<TeamSettlement | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('bank');
  const [payDate, setPayDate] = useState(todayISO());
  const [payRemark, setPayRemark] = useState('');
  const [payMessage, setPayMessage] = useState('');
  const [payLoading, setPayLoading] = useState(false);
  // 审批流：驳回弹窗 + 状态筛选 + 当前用户权限（提交/审批/删除按钮按权限显示）
  const confirmDialog = useConfirm();
  const [rejectSettlement, setRejectSettlement] = useState<TeamSettlement | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectLoading, setRejectLoading] = useState(false);
  // 提交审批：选择下一级审批人
  const [approverTarget, setApproverTarget] = useState<TeamSettlement | null>(null);
  const [approverOptions, setApproverOptions] = useState<Array<{ id: number; name: string; role: string }>>([]);
  // 「我自己」选项：仅用于测试钉钉通知/待办是否正常
  const [selfOption, setSelfOption] = useState<{ id: number; name: string; role: string } | null>(null);
  const [selectedApproverId, setSelectedApproverId] = useState(0);
  const [approverLoading, setApproverLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  const selectedProjectId = Number(projectId) || null;
  const selectedTeamId = Number(teamId) || null;

  useEffect(() => {
    (async () => {
      try {
        const json = await readJson(await fetch('/api/auth/me', { credentials: 'include' }));
        const user = json?.user || json?.data;
        setPermissions(Array.isArray(user?.permissions) ? user.permissions : []);
        setIsSuperAdmin(user?.role === 'super_admin');
      } catch {
        // 权限加载失败按无权限处理（后端仍会二次校验）
      }
    })();
  }, []);

  const canSubmitSettlement = isSuperAdmin || permissions.includes('team_settlements:submit');
  const canApproveSettlement = isSuperAdmin || permissions.includes('team_settlements:approve');
  const canDeleteSettlement = isSuperAdmin || permissions.includes('team_settlements:delete');
  const canEditSettlement = isSuperAdmin || permissions.includes('team_settlements:edit');

  const loadGroups = useCallback(async () => {
    const params = new URLSearchParams();
    if (selectedProjectId) params.set('projectId', String(selectedProjectId));
    const json = await readJson(await fetch(`/api/team-groups?${params.toString()}`, { credentials: 'include' }));
    const list = Array.isArray(json.data?.groups) ? json.data.groups : [];
    setGroups(list);
    setTeamId((current) => current && list.some((group: TeamGroup) => String(group.id) === current) ? current : '');
  }, [selectedProjectId]);

  const loadSettlements = useCallback(async () => {
    const params = new URLSearchParams();
    if (selectedProjectId) params.set('projectId', String(selectedProjectId));
    if (selectedTeamId) params.set('teamId', String(selectedTeamId));
    // 汇总视图展示全项目累计，不按月份过滤；仅明细视图按月份筛选
    if (viewMode !== 'summary' && month) params.set('month', month);
    const json = await readJson(await fetch(`/api/team-settlements?${params.toString()}`, { credentials: 'include' }));
    setSettlements(Array.isArray(json.data?.settlements) ? json.data.settlements : []);
    setSummary(json.data?.summary || emptySummary);
  }, [month, selectedProjectId, selectedTeamId, viewMode]);

  const reload = useCallback(async () => {
    setLoading(true);
    setMessage('');
    try {
      await Promise.all([loadGroups(), loadSettlements()]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '班组结算加载失败');
    } finally {
      setLoading(false);
    }
  }, [loadGroups, loadSettlements]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const projectSummary = useMemo(() => {
    const map = new Map<string, { project_name: string; count: number; quantity_amount: number; paid_amount: number; unpaid_amount: number }>();
    const teamSeen = new Map<string, Set<number>>();
    settlements.forEach((row) => {
      const name = row.project_name || '未分配项目';
      const entry = map.get(name) || { project_name: name, count: 0, quantity_amount: 0, paid_amount: 0, unpaid_amount: 0 };
      entry.count += 1;
      entry.quantity_amount += toNumber(row.quantity_amount);
      const tid = Number(row.team_id || 0);
      if (tid > 0) {
        const seen = teamSeen.get(name) || new Set<number>();
        if (!seen.has(tid)) {
          seen.add(tid);
          teamSeen.set(name, seen);
          entry.paid_amount += toNumber(row.team_paid_total);
          entry.unpaid_amount += toNumber(row.team_unpaid_total);
        }
      } else {
        entry.paid_amount += toNumber(row.paid_amount);
        entry.unpaid_amount += toNumber(row.unpaid_amount);
      }
      map.set(name, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.unpaid_amount - a.unpaid_amount);
  }, [settlements]);

  const visibleSettlements = statusFilter
    ? settlements.filter((row) => (row.status || 'draft') === statusFilter)
    : settlements;

  async function handleSettlementWorkflow(settlement: TeamSettlement, action: 'submit' | 'withdraw' | 'approve' | 'unapprove') {
    // 提交审批：先选下一级审批人
    if (action === 'submit') {
      setApproverTarget(settlement);
      setSelectedApproverId(0);
      if (approverOptions.length === 0) {
        try {
          const json = await readJson(await fetch('/api/users/options?roles=boss,super_admin,admin', { credentials: 'include' }));
          const options = ((json as { data?: { options?: Array<{ id: number; name: string; role: string }> } })?.data?.options || []);
          const withSelf = selfOption && !options.some((option) => option.id === selfOption.id)
            ? [selfOption, ...options]
            : options;
          setApproverOptions(Array.isArray(withSelf) ? withSelf : []);
        } catch {
          setApproverOptions([]);
        }
      }
      return;
    }
    if (action === 'approve' && !(await confirmDialog({ title: '确认审批通过', description: `确认审批通过结算单 ${settlement.settlement_no || `#${settlement.id}`}？通过后将计入成本并生成分账应发工资`, variant: 'default' }))) return;
    if (action === 'unapprove' && !(await confirmDialog({ title: '确认反审核', description: `确认反审核结算单 ${settlement.settlement_no || `#${settlement.id}`}？将退回待审批状态，并撤销该结算生成的分账工资`, variant: 'destructive' }))) return;
    setMessage('');
    try {
      const json = await readJson(await fetch('/api/team-settlements/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ settlement_id: settlement.id, action }),
      }));
      const revoked = Number((json as { revoked_salary_count?: number })?.revoked_salary_count || 0);
      setMessage(
        action === 'approve' ? '审批通过，已计入成本'
          : action === 'unapprove' ? `已反审核，退回待审批${revoked > 0 ? `（已撤销 ${revoked} 条分账工资）` : ''}`
          : '已撤回',
      );
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '操作失败');
    }
  }

  async function submitWithApprover() {
    if (!approverTarget) return;
    if (!selectedApproverId) { setMessage('请选择下一级审批人'); return; }
    setApproverLoading(true);
    setMessage('');
    try {
      const approver = approverOptions.find((option) => option.id === selectedApproverId);
      await readJson(await fetch('/api/team-settlements/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          settlement_id: approverTarget.id,
          action: 'submit',
          approverUserId: selectedApproverId,
          approverName: approver?.name || '',
        }),
      }));
      setApproverTarget(null);
      setSelectedApproverId(0);
      setMessage(`已提交审批，审批人：${approver?.name || ''}`);
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '提交失败');
    } finally {
      setApproverLoading(false);
    }
  }

  async function submitReject() {
    if (!rejectSettlement) return;
    if (!rejectReason.trim()) { setMessage('请填写驳回原因'); return; }
    setRejectLoading(true);
    try {
      await readJson(await fetch('/api/team-settlements/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ settlement_id: rejectSettlement.id, action: 'reject', reason: rejectReason.trim() }),
      }));
      setRejectSettlement(null);
      setRejectReason('');
      setMessage('已驳回，预算员可修改后重新提交');
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '驳回失败');
    } finally {
      setRejectLoading(false);
    }
  }

  async function handleDeleteSettlement(settlement: TeamSettlement) {
    if (!(await confirmDialog({
      title: '确认删除结算单',
      description: `确认删除结算单 ${settlement.settlement_no || `#${settlement.id}`}？删除后不可恢复`,
      variant: 'destructive',
    }))) return;
    try {
      await readJson(await fetch(`/api/team-settlements/${settlement.id}`, { method: 'DELETE', credentials: 'include' }));
      setMessage('结算单已删除');
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '删除失败');
    }
  }

  function drillToProject(projectName: string) {
    const project = projects.find((item) => item.name === projectName);
    if (project) setProjectId(String(project.id));
    setViewMode('detail');
  }

  async function submitLedgerPayment() {
    if (!paySettlement) return;
    const amount = Number(payAmount);
    if (!amount || amount <= 0) {
      setPayMessage('请输入有效付款金额');
      return;
    }
    // 不能超过该结算单的未付金额（超付会让台账未付变负数）
    const unpaid = toNumber(paySettlement.team_unpaid_total ?? paySettlement.unpaid_amount);
    if (unpaid > 0 && amount > unpaid + 0.005) {
      setPayMessage(`付款金额不能超过未付金额（未付 ${unpaid.toFixed(2)} 元）`);
      return;
    }
    setPayLoading(true);
    setPayMessage('');
    try {
      await readJson(await fetch('/api/team-settlement-payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          team_id: paySettlement.team_id,
          settlement_id: paySettlement.id,
          payment_amount: amount,
          method: payMethod,
          payment_date: payDate || undefined,
          remark: payRemark || undefined,
        }),
      }));
      setPaySettlement(null);
      setPayAmount('');
      setPayRemark('');
      setPayMethod('bank');
      setPayMessage('');
      await reload();
    } catch (error) {
      setPayMessage(error instanceof Error ? error.message : '付款保存失败');
    } finally {
      setPayLoading(false);
    }
  }

  return (
    <PageShell>
      <Header
        eyebrow="班组管理"
        title="班组结算台账"
        description="台账只保留历史结算记录；新增结算单和详情查看进入独立页面。"
        action={(
          <>
            <button onClick={() => void reload()} className="inline-flex h-9 items-center gap-2 rounded-md border border-[#DDE2EB] bg-white px-3 text-sm font-medium text-[#4E5969] hover:text-[var(--color-primary)]">
              <RefreshCw className="h-4 w-4" />
              刷新
            </button>
            <Link href="/team-management/settlements/new" className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 text-sm font-medium text-white hover:bg-[var(--color-primary-dark)]">
              <Plus className="h-4 w-4" />
              新增结算单
            </Link>
          </>
        )}
      />
      <Message>{projectMessage || message}</Message>

      <div className="inline-flex rounded-lg border border-[#E5E8EF] bg-white p-1 shadow-sm">
        <button
          onClick={() => { setViewMode('summary'); setProjectId(''); }}
          className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium ${viewMode === 'summary' ? 'bg-[var(--color-primary)] text-white' : 'text-[#4E5969] hover:bg-[#F7F8FA]'}`}
        >
          <BarChart3 className="h-3.5 w-3.5" />按项目汇总
        </button>
        <button
          onClick={() => setViewMode('detail')}
          className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium ${viewMode === 'detail' ? 'bg-[var(--color-primary)] text-white' : 'text-[#4E5969] hover:bg-[#F7F8FA]'}`}
        >
          <List className="h-3.5 w-3.5" />结算明细
        </button>
      </div>

      {viewMode === 'detail' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#86909C]">状态筛选：</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-9 rounded-md border border-[#DDE2EB] bg-white px-3 text-sm outline-none focus:border-[var(--color-primary)]">
            <option value="">全部</option>
            <option value="draft">草稿</option>
            <option value="pending">待审批</option>
            <option value="reviewed">已审批</option>
            <option value="rejected">已驳回</option>
          </select>
          <span className="text-xs text-[#86909C]">审批流：草稿 → 提交审批 → 老板通过后计入成本</span>
        </div>
      )}

      {viewMode === 'detail' && settlements.filter((row) => ['draft', 'rejected'].includes(row.status || 'draft')).length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FFE4BA] bg-[#FFF7E8] px-3 py-2 text-xs text-[#B35B00]">
          <span>
            有 {settlements.filter((row) => ['draft', 'rejected'].includes(row.status || 'draft')).length} 张结算单是草稿/已驳回，尚未提交审批
          </span>
          <button type="button" onClick={() => setStatusFilter('draft')} className="font-medium text-[var(--color-primary)]">
            只看未提交
          </button>
        </div>
      )}

      {viewMode === 'summary' ? (
        <section className="mt-3 rounded-lg border border-[#E5E8EF] bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-[#EEF0F5] p-4">
            <div>
              <h2 className="font-semibold">按项目汇总（全项目累计）</h2>
              <p className="mt-1 text-xs text-[#86909C]">每个项目各班组按结算累计值汇总；点击项目可下钻查看该项目结算明细。</p>
            </div>
            <ClipboardList className="h-5 w-5 text-[var(--color-primary)]" />
          </div>
          <div className="table-sticky max-h-[68vh] overflow-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-[#F7F8FA] text-xs font-medium text-[#86909C]">
                <tr>
                  <th className="px-4 py-3 text-left">项目</th>
                  <th className="px-4 py-3 text-right">结算单数</th>
                  <th className="px-4 py-3 text-right">结算金额</th>
                  <th className="px-4 py-3 text-right">累计已付</th>
                  <th className="px-4 py-3 text-right">累计未付</th>
                  <th className="px-4 py-3 text-center">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F5]">
                {loading ? (
                  <tr><td colSpan={6} className="py-10 text-center text-[#86909C]">加载中...</td></tr>
                ) : projectSummary.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-[#86909C]">暂无班组结算记录</td></tr>
                ) : projectSummary.map((row) => (
                  <tr key={row.project_name} className="hover:bg-[#FAFBFF]">
                    <td className="px-4 py-3 font-medium">{row.project_name}</td>
                    <td className="px-4 py-3 text-right">{row.count}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatMoney(row.quantity_amount)}</td>
                    <td className="px-4 py-3 text-right text-[var(--color-success)]">{formatMoney(row.paid_amount)}</td>
                    <td className="px-4 py-3 text-right text-[var(--color-danger)]">{formatMoney(row.unpaid_amount)}</td>
                    <td className="px-4 py-3 text-center">
                      <button onClick={() => drillToProject(row.project_name)} className="text-sm font-medium text-[var(--color-primary)] hover:underline">查看明细</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="grid gap-3 md:grid-cols-4 lg:grid-cols-8">
        <div className="rounded-lg border border-[#E5E8EF] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#86909C]">结算单数</div>
          <div className="mt-2 text-2xl font-semibold">{summary.count}</div>
        </div>
        <div className="rounded-lg border border-[#E5E8EF] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#86909C]">结算工程量金额</div>
          <div className="mt-2 text-2xl font-semibold">{formatMoney(summary.quantity_amount)}</div>
        </div>
        <div className="rounded-lg border border-[#E5E8EF] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#86909C]">分账明细金额</div>
          <div className="mt-2 text-2xl font-semibold">{formatMoney(summary.split_amount)}</div>
        </div>
        <div className="rounded-lg border border-[#E5E8EF] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#86909C]">出勤总工时</div>
          <div className="mt-2 text-2xl font-semibold">{formatNumber(summary.total_hours)}</div>
        </div>
        <div className="rounded-lg border border-[#E5E8EF] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#86909C]">扣款合计</div>
          <div className="mt-2 text-2xl font-semibold text-[var(--color-danger)]">{formatMoney(summary.deduction_total)}</div>
        </div>
        <div className="rounded-lg border border-[#E5E8EF] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#86909C]">实付金额</div>
          <div className="mt-2 text-2xl font-semibold">{formatMoney(summary.payable_amount)}</div>
        </div>
        <div className="rounded-lg border border-[#E5E8EF] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#86909C]">本期计划付款</div>
          <div className="mt-2 text-2xl font-semibold text-[var(--color-success)]">{formatMoney(summary.planned_payment)}</div>
        </div>
        <div className="rounded-lg border border-[#E5E8EF] bg-white p-4 shadow-sm">
          <div className="text-xs text-[#86909C]">尾款/预留款</div>
          <div className="mt-2 text-2xl font-semibold text-[#FF7D00]">{formatMoney(summary.retained_amount)}</div>
        </div>
      </section>

      {viewMode === 'detail' && (<>
      <SettlementFilters
        projects={projects}
        groups={groups}
        projectId={projectId}
        teamId={teamId}
        month={month}
        onProjectId={setProjectId}
        onTeamId={setTeamId}
        onMonth={setMonth}
      />

      <section className="rounded-lg border border-[#E5E8EF] bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-[#EEF0F5] p-4">
          <div>
            <h2 className="font-semibold">结算台账</h2>
            <p className="mt-1 text-xs text-[#86909C]">点击查看可进入结算单详情、下载和打印。</p>
          </div>
          <ClipboardList className="h-5 w-5 text-[var(--color-primary)]" />
        </div>
        <div className="table-sticky hidden max-h-[68vh] overflow-auto md:block">
          <table className="w-full min-w-[880px] text-sm">
            <thead className="bg-[#F7F8FA] text-xs font-medium text-[#86909C]">
              <tr>
                <th className="whitespace-nowrap px-4 py-3 text-left">结算单号</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">项目 / 班组</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">月份 / 周期</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">结算金额</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">扣款</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">实付金额</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">已付 / 未付</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">计划付 / 尾款</th>
                <th className="whitespace-nowrap px-4 py-3 text-center">状态</th>
                <th className="whitespace-nowrap px-4 py-3 text-center">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F5]">
              {loading ? (
                <tr><td colSpan={10} className="py-10 text-center text-[#86909C]">加载中...</td></tr>
              ) : visibleSettlements.length === 0 ? (
                <tr><td colSpan={10} className="py-10 text-center text-[#86909C]">暂无班组结算记录</td></tr>
              ) : visibleSettlements.map((row) => (
                <tr key={row.id} className="hover:bg-[#FAFBFF]">
                  <td className="whitespace-nowrap px-4 py-3 font-medium">{row.settlement_no || `#${row.id}`}</td>
                  <td className="px-4 py-3">
                    <div className="text-[#1D2129]">{row.project_name || '-'}</div>
                    <div className="mt-0.5 text-xs text-[#86909C]">{row.team_name || '-'}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="text-[#1D2129]">{row.settlement_month}</div>
                    <div className="mt-0.5 text-xs text-[#86909C]">{row.period_start} 至 {row.period_end}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">{formatMoney(row.quantity_amount)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-[var(--color-danger)]">{formatMoney(row.deduction_total)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">{formatMoney(row.payable_amount)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="text-[var(--color-success)]">{formatMoney(row.team_paid_total ?? row.paid_amount ?? 0)}</div>
                    <div className="mt-0.5 text-xs text-[var(--color-danger)]">{formatMoney(row.team_unpaid_total ?? row.unpaid_amount ?? 0)}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="text-[var(--color-success)]">{formatMoney(row.planned_payment ?? row.payable_amount)}</div>
                    <div className="mt-0.5 text-xs text-[#FF7D00]">尾款 {formatMoney(row.retained_amount ?? 0)}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-center"><span className={`whitespace-nowrap rounded-md px-2 py-1 text-xs ${statusBadgeClass(row.status)}`}>{statusText(row.status)}</span></td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-nowrap items-center justify-end gap-2 whitespace-nowrap">
                      <Link href={`/team-management/settlements/${row.id}`} className="text-sm font-medium text-[var(--color-primary)] hover:underline">查看详情</Link>
                      {(['draft', 'rejected'].includes(row.status || 'draft')) && canEditSettlement && (
                        <Link href={`/team-management/settlements/${row.id}/edit`} className="text-sm font-medium text-[var(--color-primary)] hover:underline">编辑</Link>
                      )}
                      {(row.status || 'draft') !== 'pending' && (row.status || 'draft') !== 'reviewed' && canSubmitSettlement && (
                        <button onClick={() => handleSettlementWorkflow(row, 'submit')} className="text-sm font-medium text-[var(--color-primary)] hover:underline">提交审批</button>
                      )}
                      {row.status === 'pending' && canSubmitSettlement && (
                        <button onClick={() => handleSettlementWorkflow(row, 'withdraw')} className="text-sm font-medium text-[#86909C] hover:underline">撤回</button>
                      )}
                      {row.status === 'pending' && canApproveSettlement && (
                        <>
                          <button onClick={() => handleSettlementWorkflow(row, 'approve')} className="text-sm font-medium text-[var(--color-success)] hover:underline">通过</button>
                          <button onClick={() => { setRejectSettlement(row); setRejectReason(''); }} className="text-sm font-medium text-[var(--color-danger)] hover:underline">驳回</button>
                        </>
                      )}
                      {row.status === 'reviewed' && canApproveSettlement && (
                        <button onClick={() => handleSettlementWorkflow(row, 'unapprove')} className="text-sm font-medium text-[#86909C] hover:underline">反审核</button>
                      )}
                      {row.status === 'reviewed' && (
                        <button onClick={() => { setPaySettlement(row); setPayAmount(String(row.team_unpaid_total ?? row.unpaid_amount ?? '')); setPayRemark(''); setPayMethod('bank'); setPayDate(todayISO()); setPayMessage(''); }} className="text-sm font-medium text-[var(--color-success)] hover:underline">记付款</button>
                      )}
                      {(['draft', 'rejected', 'pending'].includes(row.status || 'draft')) && canDeleteSettlement && (
                        <button onClick={() => handleDeleteSettlement(row)} className="text-sm font-medium text-[var(--color-danger)] hover:underline">删除</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="divide-y divide-[#EEF0F5] md:hidden">
          {loading ? (
            <div className="p-5 text-center text-sm text-[#86909C]">加载中...</div>
          ) : visibleSettlements.length === 0 ? (
            <div className="p-5 text-center text-sm text-[#86909C]">暂无班组结算记录</div>
          ) : visibleSettlements.map((row) => (
            <article key={row.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-medium">{row.team_name || row.settlement_no || `#${row.id}`}</h3>
                  <p className="mt-1 truncate text-xs text-[#86909C]">{row.project_name || '-'} / {row.settlement_month}</p>
                </div>
                <span className={`rounded-md px-2 py-1 text-xs ${statusBadgeClass(row.status)}`}>{statusText(row.status)}</span>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-xs text-[#86909C]">结算金额（计入成本）</dt><dd className="mt-0.5 font-semibold">{formatMoney(row.quantity_amount)}</dd></div>
                <div><dt className="text-xs text-[#86909C]">扣款合计</dt><dd className="mt-0.5 text-[var(--color-danger)]">{formatMoney(row.deduction_total)}</dd></div>
                <div><dt className="text-xs text-[#86909C]">实付金额</dt><dd className="mt-0.5 font-semibold">{formatMoney(row.payable_amount)}</dd></div>
                <div><dt className="text-xs text-[#86909C]">付款比例/计划付</dt><dd className="mt-0.5 text-[var(--color-success)]">{formatNumber(row.payment_ratio ?? 100)}% / {formatMoney(row.planned_payment ?? row.payable_amount)}</dd></div>
                <div><dt className="text-xs text-[#86909C]">尾款/预留</dt><dd className="mt-0.5 text-[#FF7D00]">{formatMoney(row.retained_amount ?? 0)}</dd></div>
                <div><dt className="text-xs text-[#86909C]">分账金额</dt><dd className="mt-0.5 text-[#4E5969]">{formatMoney(row.split_amount)}</dd></div>
                <div><dt className="text-xs text-[#86909C]">总工时</dt><dd className="mt-0.5 text-[#4E5969]">{formatNumber(row.total_hours)}</dd></div>
                <div><dt className="text-xs text-[#86909C]">周期</dt><dd className="mt-0.5 text-[#4E5969]">{row.period_start} 至 {row.period_end}</dd></div>
              </dl>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/team-management/settlements/${row.id}`} className="inline-flex h-9 items-center rounded-md border border-[#DDE2EB] px-3 text-sm font-medium text-[var(--color-primary)]">查看详情</Link>
                {(row.status || 'draft') !== 'pending' && (row.status || 'draft') !== 'reviewed' && canSubmitSettlement && (
                  <button onClick={() => handleSettlementWorkflow(row, 'submit')} className="inline-flex h-9 items-center rounded-md border border-[var(--color-primary)] bg-white px-3 text-sm font-medium text-[var(--color-primary)]">提交审批</button>
                )}
                {(['draft', 'rejected'].includes(row.status || 'draft')) && canEditSettlement && (
                  <Link href={`/team-management/settlements/${row.id}/edit`} className="inline-flex h-9 items-center rounded-md border border-[var(--color-primary)] bg-white px-3 text-sm font-medium text-[var(--color-primary)]">编辑</Link>
                )}
                {row.status === 'pending' && canSubmitSettlement && (
                  <button onClick={() => handleSettlementWorkflow(row, 'withdraw')} className="inline-flex h-9 items-center rounded-md border border-[#DDE2EB] bg-white px-3 text-sm font-medium text-[#86909C]">撤回</button>
                )}
                {row.status === 'pending' && canApproveSettlement && (
                  <>
                    <button onClick={() => handleSettlementWorkflow(row, 'approve')} className="inline-flex h-9 items-center rounded-md border border-[#00B42A] bg-white px-3 text-sm font-medium text-[var(--color-success)]">通过</button>
                    <button onClick={() => { setRejectSettlement(row); setRejectReason(''); }} className="inline-flex h-9 items-center rounded-md border border-[#F53F3F] bg-white px-3 text-sm font-medium text-[var(--color-danger)]">驳回</button>
                  </>
                )}
                {row.status === 'reviewed' && canApproveSettlement && (
                  <button onClick={() => handleSettlementWorkflow(row, 'unapprove')} className="inline-flex h-9 items-center rounded-md border border-[#DDE2EB] bg-white px-3 text-sm font-medium text-[#86909C]">反审核</button>
                )}
                {row.status === 'reviewed' && (
                  <button onClick={() => { setPaySettlement(row); setPayAmount(String(row.team_unpaid_total ?? row.unpaid_amount ?? '')); setPayRemark(''); setPayMethod('bank'); setPayDate(todayISO()); setPayMessage(''); }} className="inline-flex h-9 items-center rounded-md border border-[#00B42A] bg-white px-3 text-sm font-medium text-[var(--color-success)] hover:bg-[#E8FFEA]">记付款</button>
                )}
                {(['draft', 'rejected', 'pending'].includes(row.status || 'draft')) && canDeleteSettlement && (
                  <button onClick={() => handleDeleteSettlement(row)} className="inline-flex h-9 items-center rounded-md border border-[#F53F3F] bg-white px-3 text-sm font-medium text-[var(--color-danger)]">删除</button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
      </>)}
      {paySettlement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!payLoading) setPaySettlement(null); }}>
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-lg font-semibold">记班组付款</h3>
            <p className="mt-1 text-sm text-[#86909C]">
              {paySettlement.team_name || `#${paySettlement.id}`} · {paySettlement.settlement_month} ·
              待付 <b className={Number(paySettlement.unpaid_amount) > 0 ? 'text-[var(--color-danger)]' : 'text-[var(--color-success)]'}>{formatMoney(paySettlement.unpaid_amount || 0)}</b>
              {Number(paySettlement.payment_ratio ?? 100) < 100 && (
                <> · 约定 {formatNumber(paySettlement.payment_ratio ?? 100)}%，本期计划付 <b className="text-[var(--color-success)]">{formatMoney(paySettlement.planned_payment)}</b>，尾款 <b className="text-[#FF7D00]">{formatMoney(paySettlement.retained_amount)}</b></>
              )}
            </p>
            {payMessage && <div className="mt-3 rounded-md bg-[#FFF7E8] px-3 py-2 text-xs text-[#E88012]">{payMessage}</div>}
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#86909C]">付款金额</span>
                <input type="number" min="0" step="0.01" value={payAmount} onChange={(event) => setPayAmount(event.target.value)} placeholder="请输入付款金额" className="h-10 w-full rounded-md border border-[#DDE2EB] bg-white px-3 text-sm outline-none focus:border-[var(--color-primary)]" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#86909C]">付款方式</span>
                <select value={payMethod} onChange={(event) => setPayMethod(event.target.value)} className="h-10 w-full rounded-md border border-[#DDE2EB] bg-white px-3 text-sm outline-none focus:border-[var(--color-primary)]">
                  <option value="bank">银行转账</option>
                  <option value="cash">现金</option>
                  <option value="check">支票</option>
                  <option value="other">其他</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#86909C]">付款日期</span>
                <input type="date" value={payDate} onChange={(event) => setPayDate(event.target.value)} className="h-10 w-full rounded-md border border-[#DDE2EB] bg-white px-3 text-sm outline-none focus:border-[var(--color-primary)]" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#86909C]">备注</span>
                <input value={payRemark} onChange={(event) => setPayRemark(event.target.value)} placeholder="选填" className="h-10 w-full rounded-md border border-[#DDE2EB] bg-white px-3 text-sm outline-none focus:border-[var(--color-primary)]" />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setPaySettlement(null)} disabled={payLoading} className="inline-flex h-9 items-center rounded-md border border-[#DDE2EB] bg-white px-4 text-sm font-medium text-[#4E5969] hover:text-[var(--color-primary)] disabled:opacity-50">取消</button>
              <button onClick={() => void submitLedgerPayment()} disabled={payLoading} className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--color-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--color-primary-dark)] disabled:opacity-50">
                <Save className="h-4 w-4" />{payLoading ? '保存中…' : '保存付款'}
              </button>
            </div>
          </div>
        </div>
      )}
      {rejectSettlement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!rejectLoading) setRejectSettlement(null); }}>
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-lg font-semibold">驳回结算单</h3>
            <p className="mt-1 text-sm text-[#86909C]">
              {rejectSettlement.team_name || `#${rejectSettlement.id}`} · {rejectSettlement.settlement_month} ·
              实付 <b>{formatMoney(rejectSettlement.payable_amount || 0)}</b>
            </p>
            <div className="mt-4">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#86909C]">驳回原因（必填）</span>
                <textarea value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} rows={3} placeholder="请说明需要修改的内容，预算员据此修改后重新提交" className="w-full rounded-md border border-[#DDE2EB] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]" />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setRejectSettlement(null)} disabled={rejectLoading} className="inline-flex h-9 items-center rounded-md border border-[#DDE2EB] bg-white px-4 text-sm font-medium text-[#4E5969] hover:text-[var(--color-primary)] disabled:opacity-50">取消</button>
              <button onClick={() => void submitReject()} disabled={rejectLoading} className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--color-danger)] px-4 text-sm font-medium text-white hover:bg-[#D9363E] disabled:opacity-50">
                {rejectLoading ? '提交中…' : '确认驳回'}
              </button>
            </div>
          </div>
        </div>
      )}
      {approverTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => { if (!approverLoading) setApproverTarget(null); }}
        >
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-lg font-semibold">提交审批</h3>
            <p className="mt-1 text-sm text-[#86909C]">
              {approverTarget.team_name || `#${approverTarget.id}`} · {approverTarget.settlement_month} ·
              实付 <b>{formatMoney(approverTarget.payable_amount || 0)}</b>
            </p>
            <div className="mt-4">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#86909C]">下一级审批人（必选）</span>
                <select
                  value={selectedApproverId}
                  onChange={(event) => setSelectedApproverId(Number(event.target.value) || 0)}
                  className="h-10 w-full rounded-md border border-[#DDE2EB] bg-white px-3 text-sm outline-none focus:border-[var(--color-primary)]"
                >
                  <option value={0}>请选择审批人</option>
                  {approverOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}{option.role ? `（${option.role}）` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <p className="mt-2 text-xs text-[#86909C]">提交后只有该审批人（或老板/超管）可以审批通过或驳回。</p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setApproverTarget(null)}
                disabled={approverLoading}
                className="inline-flex h-9 items-center rounded-md border border-[#DDE2EB] bg-white px-4 text-sm font-medium text-[#4E5969] hover:text-[var(--color-primary)] disabled:opacity-50"
              >
                取消
              </button>
              <button
                onClick={() => void submitWithApprover()}
                disabled={approverLoading}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--color-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--color-primary-dark)] disabled:opacity-50"
              >
                {approverLoading ? '提交中…' : '确认提交'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
