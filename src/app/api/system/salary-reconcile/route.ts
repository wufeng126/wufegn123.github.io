import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requirePermission } from '@/lib/api-auth';
import { apiServerError, apiSuccess, getErrorMessage } from '@/lib/api-utils';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { calculateSalaryPaymentStatus, syncSalaryPaymentStatus } from '@/lib/business-logic';

/**
 * 工资发放对账（C-01 的配套每日对账）：
 *  GET  /api/system/salary-reconcile —— 比较「流水合计」与「工资单 payment_status」是否一致，
 *       列出孤儿付款（salary_id 指向不存在的工资单）与状态未同步的工资单。
 *  POST /api/system/salary-reconcile { action: 'fix', ids?: number[] }
 *       只重算 payment_status，不改任何金额。
 */

type SalaryRow = {
  id: number;
  worker_id?: number | null;
  project_id?: number | null;
  year_month?: string | null;
  net_pay?: number | string | null;
  payment_status?: string | null;
  workers?: { name?: string | null } | Array<{ name?: string | null }> | null;
};
type PaymentRow = {
  id?: number;
  salary_id?: number | null;
  worker_id?: number | null;
  project_id?: number | null;
  year_month?: string | null;
  payment_amount?: number | string | null;
};

function num(v: unknown) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function keyOf(row: { worker_id?: number | null; project_id?: number | null; year_month?: string | null }) {
  return `${Number(row.worker_id) || 0}:${Number(row.project_id) || 0}:${String(row.year_month || '')}`;
}

async function loadData(client: ReturnType<typeof getSupabaseClient>) {
  const [salaries, payments] = await Promise.all([
    fetchAllRows<SalaryRow>((from, to) =>
      client
        .from('worker_salaries')
        .select('id, worker_id, project_id, year_month, net_pay, payment_status, workers(name)')
        .range(from, to)),
    fetchAllRows<PaymentRow>((from, to) =>
      client.from('salary_payments').select('id, salary_id, worker_id, project_id, year_month, payment_amount').range(from, to)),
  ]);
  return { salaries, payments };
}

function analyze(salaries: SalaryRow[], payments: PaymentRow[]) {
  const linked = new Map<number, number>();
  const unlinkedByKey = new Map<string, number>();
  const salaryIds = new Set(salaries.map((s) => Number(s.id)));
  const orphanPayments: PaymentRow[] = [];

  for (const p of payments) {
    const amount = num(p.payment_amount);
    const sid = Number(p.salary_id || 0);
    if (sid && salaryIds.has(sid)) {
      linked.set(sid, (linked.get(sid) || 0) + amount);
    } else if (sid) {
      orphanPayments.push(p);
    } else {
      unlinkedByKey.set(keyOf(p), (unlinkedByKey.get(keyOf(p)) || 0) + amount);
    }
  }

  const salaryCountByKey = new Map<string, number>();
  for (const s of salaries) {
    const key = keyOf(s);
    salaryCountByKey.set(key, (salaryCountByKey.get(key) || 0) + 1);
  }

  const mismatches: Array<Record<string, unknown>> = [];
  const mismatchIds: number[] = [];
  for (const s of salaries) {
    const key = keyOf(s);
    const count = Math.max(1, salaryCountByKey.get(key) || 1);
    const totalPaid = (linked.get(Number(s.id)) || 0) + (unlinkedByKey.get(key) || 0) / count;
    const expected = calculateSalaryPaymentStatus(num(s.net_pay), totalPaid);
    const stored = String(s.payment_status || 'unpaid');
    if (expected !== stored) {
      const w = Array.isArray(s.workers) ? s.workers[0] : s.workers;
      mismatchIds.push(Number(s.id));
      mismatches.push({
        salary_id: Number(s.id),
        worker_name: w?.name || '',
        year_month: s.year_month,
        net_pay: num(s.net_pay),
        paid: Math.round(totalPaid * 100) / 100,
        stored_status: stored,
        expected_status: expected,
      });
    }
  }

  return {
    summary: {
      salaryCount: salaries.length,
      paymentCount: payments.length,
      mismatchCount: mismatches.length,
      orphanPaymentCount: orphanPayments.length,
      orphanPaymentAmount: Math.round(orphanPayments.reduce((sum, p) => sum + num(p.payment_amount), 0) * 100) / 100,
    },
    mismatches: mismatches.slice(0, 200),
    orphanPayments: orphanPayments.slice(0, 100).map((p) => ({
      id: p.id, salary_id: p.salary_id, worker_id: p.worker_id, year_month: p.year_month, amount: num(p.payment_amount),
    })),
    mismatchIds,
  };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission(request, 'system:manage');
    if (!auth.ok) return auth.response;
    const client = getSupabaseClient();
    const { salaries, payments } = await loadData(client);
    const result = analyze(salaries, payments);
    return apiSuccess({
      summary: result.summary,
      mismatches: result.mismatches,
      orphanPayments: result.orphanPayments,
    });
  } catch (error: unknown) {
    return apiServerError(getErrorMessage(error, '工资发放对账失败'));
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission(request, 'system:manage');
    if (!auth.ok) return auth.response;
    const body = await request.json().catch(() => ({}));
    if (String(body?.action || '') !== 'fix') {
      return NextResponse.json({ success: false, error: '仅支持 action=fix（只重算发放状态，不改金额）' }, { status: 400 });
    }
    const client = getSupabaseClient();
    const { salaries, payments } = await loadData(client);
    const result = analyze(salaries, payments);
    const onlyIds: number[] = Array.isArray(body?.ids) ? body.ids.map((id: unknown) => Number(id)).filter(Boolean) : [];
    const targets = onlyIds.length > 0 ? onlyIds.filter((id) => result.mismatchIds.includes(id)) : result.mismatchIds;

    let fixed = 0;
    for (const id of targets) {
      try {
        await syncSalaryPaymentStatus(id);
        fixed += 1;
      } catch {
        // 单条失败继续
      }
    }
    return apiSuccess({ ...result.summary, fixed, attempted: targets.length });
  } catch (error: unknown) {
    return apiServerError(getErrorMessage(error, '工资发放对账修复失败'));
  }
}
