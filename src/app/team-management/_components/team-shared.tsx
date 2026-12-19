'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FileSpreadsheet, Users } from 'lucide-react';

export type Project = { id: number | string; name: string; status?: string };
export type TeamGroup = {
  id: number;
  project_id: number;
  project_name?: string;
  name: string;
  leader_name?: string;
  phone?: string;
  work_type?: string;
  status?: string;
  remark?: string;
};
type SettlementItem = {
  id?: number;
  content: string;
  unit?: string;
  quantity: number;
  unit_price: number;
  amount?: number;
};
type SettlementSplit = {
  id?: number;
  worker_id: number;
  worker_name: string;
  work_type?: string;
  team_name?: string;
  work_hours: number;
  unit_price: number;
  amount?: number;
};
export type TeamSettlement = {
  id: number;
  settlement_no?: string;
  settlement_month: string;
  period_start: string;
  period_end: string;
  project_id?: number;
  team_id?: number;
  project_name?: string;
  team_name?: string;
  status?: string;
  remark?: string;
  created_by_name?: string;
  quantity_amount?: number;
  split_amount?: number;
  total_hours?: number;
  advance_deduct?: number;
  labor_insurance_deduct?: number;
  helper_deduct?: number;
  safety_fund_deduct?: number;
  deduction_total?: number;
  payable_amount?: number;
  payment_ratio?: number;
  planned_payment?: number;
  retained_amount?: number;
  paid_amount?: number;
  unpaid_amount?: number;
  paid_ratio?: number;
  team_paid_total?: number;
  team_unpaid_total?: number;
  items?: SettlementItem[];
  splits?: SettlementSplit[];
  // 审批流字段
  submitted_at?: string | null;
  submitted_by?: string | null;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  reject_reason?: string | null;
};

/** 本地当天日期（YYYY-MM-DD），用于日期输入框默认值（避免 toISOString 的 UTC 偏差） */
export function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function toNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

export function formatMoney(value: unknown) {
  return `¥${toNumber(value).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: unknown) {
  return toNumber(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
}

/** 结算单状态配色：草稿灰 / 待审批橙 / 已审批绿 / 已驳回红 */
export function statusBadgeClass(status?: string) {
  if (status === 'pending') return 'bg-[#FFF7E8] text-[#B35B00]';
  if (status === 'reviewed' || status === 'confirmed') return 'bg-[#E8FFEA] text-[#00A870]';
  if (status === 'rejected') return 'bg-[#FFECE8] text-[#CB2634]';
  if (status === 'draft') return 'bg-[#F2F3F5] text-[#4E5969]';
  return 'bg-[#E8F3FF] text-[var(--color-primary)]';
}

export function statusText(status?: string) {
  if (status === 'inactive') return '停用';
  if (status === 'pending') return '待审批';
  if (status === 'reviewed') return '已审批';
  if (status === 'rejected') return '已驳回';
  if (status === 'confirmed') return '已审批';
  if (status === 'draft') return '草稿';
  return '在场';
}

export async function readJson(res: Response) {
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.error || '请求失败');
  }
  return json;
}

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full bg-[#F5F6FA] p-3 text-[#1D2129] sm:p-4 md:p-6">
      <div className="mx-auto max-w-[1500px] space-y-4">{children}</div>
    </div>
  );
}

function SubNav() {
  const pathname = usePathname();
  const items = [
    { href: '/team-management/groups', label: '班组档案', icon: Users },
    { href: '/team-management/settlements', label: '班组结算', icon: FileSpreadsheet },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const Icon = item.icon;
        const active = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium ${
              active
                ? 'border-[var(--color-primary)] bg-[#F2F7FF] text-[var(--color-primary)]'
                : 'border-[#DDE2EB] bg-white text-[#4E5969] hover:border-[var(--color-primary)]/40 hover:text-[var(--color-primary)]'
            }`}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

export function Header({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <div className="flex items-center gap-2 text-sm text-[#4E5969]">
          <FileSpreadsheet className="h-4 w-4 text-[var(--color-primary)]" />
          {eyebrow}
        </div>
        <h1 className="mt-1 text-xl font-semibold sm:text-2xl">{title}</h1>
        <p className="mt-1 text-sm text-[#86909C]">{description}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <SubNav />
        {action}
      </div>
    </header>
  );
}

export function Message({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div className="rounded-md border border-[#CFE3FF] bg-[#F2F7FF] px-4 py-3 text-sm text-[#1D4ED8]">
      {children}
    </div>
  );
}

export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [message, setMessage] = useState('');

  const loadProjects = useCallback(async () => {
    const json = await readJson(await fetch('/api/projects', { credentials: 'include' }));
    setProjects(Array.isArray(json.projects) ? json.projects : []);
  }, []);

  useEffect(() => {
    void loadProjects().catch((error) => setMessage(error instanceof Error ? error.message : '项目加载失败'));
  }, [loadProjects]);

  return { projects, projectMessage: message, reloadProjects: loadProjects };
}
