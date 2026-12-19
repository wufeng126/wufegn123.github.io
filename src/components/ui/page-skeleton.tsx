import { Skeleton } from "@/components/ui/skeleton";

/**
 * 路由级加载骨架：对齐列表页常见结构（标题 + 统计卡 + 筛选栏 + 表格），
 * 用于各重页面的 loading.tsx，替换"整屏转圈"的等待观感。
 * 纯展示组件，不依赖任何数据，可在 Server Component 中使用。
 */
export function PageSkeleton({ rows = 6 }: { rows?: number }) {
  const columns = [2, 1, 1, 1];

  return (
    <div className="space-y-5" role="status" aria-live="polite" aria-busy="true" aria-label="页面加载中">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-64 max-w-[60vw]" />
        </div>
        <Skeleton className="h-9 w-full rounded-lg sm:w-32" />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[86px] rounded-xl" />
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-40 rounded-lg" />
        <Skeleton className="h-9 w-48 rounded-lg" />
        <Skeleton className="h-9 w-28 rounded-lg" />
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--color-card)]">
        <div className="flex items-center gap-6 border-b border-[var(--border)] bg-[var(--color-muted)] px-4 py-3">
          {columns.map((weight, i) => (
            <Skeleton key={i} className="h-4" style={{ flex: weight }} />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div
            key={rowIndex}
            className="flex items-center gap-6 border-b border-[var(--border)] px-4 py-3.5 last:border-b-0"
          >
            {columns.map((weight, colIndex) => (
              <Skeleton key={colIndex} className="h-4" style={{ flex: weight }} />
            ))}
          </div>
        ))}
      </div>

      <span className="sr-only">正在加载页面内容…</span>
    </div>
  );
}
