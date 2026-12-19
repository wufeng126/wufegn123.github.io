'use client';

/**
 * 月报填写进度条：吸顶显示必填项完成情况，点击项可平滑滚动到对应区块。
 * 只负责展示与跳转，完成状态由页面根据表单数据计算。
 */
export type FillProgressItem = {
  /** 进度项名称，如「实际工程量」 */
  label: string;
  /** 是否已完成 */
  done: boolean;
  /** 对应区块的 DOM id（页面内已存在） */
  targetId: string;
  /** 补充说明，如「3 条」「必填」 */
  detail?: string;
};

export function FillProgress({ items, canFill }: { items: FillProgressItem[]; canFill: boolean }) {
  const total = items.length;
  const doneCount = items.filter((item) => item.done).length;
  const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  const allDone = doneCount === total;

  return (
    <div className="sticky top-0 z-30 mb-4 rounded-xl border border-[var(--border)] bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="text-xs font-semibold text-[var(--foreground)]">
          填写进度 <span className="tabular-nums">{doneCount}/{total}</span>
        </span>
        <div
          className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--color-muted)]"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="月报填写进度"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${allDone ? 'bg-[#00B42A]' : 'bg-[var(--color-primary)]'}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        {items.map((item) => (
          <button
            key={item.targetId}
            type="button"
            onClick={() => document.getElementById(item.targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            aria-label={`跳转到${item.label}（${item.done ? '已填' : '未填'}）`}
            className="inline-flex items-center gap-1.5 rounded-full px-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40"
          >
            <span
              className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${item.done ? 'bg-[#00B42A]' : 'bg-[#F53F3F]'}`}
              aria-hidden="true"
            />
            <span className={item.done ? 'text-[var(--color-text-2)] hover:underline' : 'font-medium text-[var(--foreground)] hover:underline'}>
              {item.label}
            </span>
            {item.detail ? <span className="text-[var(--color-text-3)]">{item.detail}</span> : null}
          </button>
        ))}
        {canFill && !allDone ? (
          <span className="ml-auto text-[11px] text-[#B25E00]">还有 {total - doneCount} 项待填写</span>
        ) : null}
      </div>
    </div>
  );
}
