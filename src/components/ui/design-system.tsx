"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

/* ─────────────────────────────────────────────────────────────
 * 设计系统基础组件（UI/UX 专项 v1）
 * 统一：StatCard 统计卡 / SectionCard 区块卡 / StatusBadge 状态徽章 / EmptyState 空态
 * 规范：卡片圆角 12、内边距 16、标题 20/区块 14/正文 13/辅助 12、数字 tabular-nums
 * ───────────────────────────────────────────────────────────── */

export type StatTone = "default" | "primary" | "success" | "warning" | "danger"

const STAT_TONE: Record<StatTone, string> = {
  default: "text-foreground",
  primary: "text-[var(--color-primary)]",
  success: "text-[var(--color-success)]",
  warning: "text-[var(--color-warning)]",
  danger: "text-[var(--color-danger)]",
}

/** 统计卡：顶部小标题 + 大数字 + 可选说明/图标 */
export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  icon,
  className,
}: {
  label: React.ReactNode
  value: React.ReactNode
  hint?: React.ReactNode
  tone?: StatTone
  icon?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("ui-card flex min-w-0 flex-col gap-1 p-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs text-[var(--color-text-3)]">{label}</span>
        {icon ? <span className="shrink-0 text-[var(--color-text-3)] [&_svg]:size-4">{icon}</span> : null}
      </div>
      <div className={cn("num text-left text-[22px] font-semibold leading-tight tracking-tight", STAT_TONE[tone])}>
        {value}
      </div>
      {hint ? <div className="text-xs text-[var(--color-text-3)]">{hint}</div> : null}
    </div>
  )
}

/** 区块卡：标题 + 说明 + 右侧操作 */
export function SectionCard({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  children?: React.ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn("ui-card overflow-hidden", className)}>
      {title || actions ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
          <div className="min-w-0">
            {title ? <h2 className="text-sm font-semibold text-foreground">{title}</h2> : null}
            {description ? (
              <p className="mt-0.5 text-xs text-[var(--color-text-3)]">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  )
}

export type StatusTone = "neutral" | "info" | "success" | "warning" | "danger"

const STATUS_TONE: Record<StatusTone, string> = {
  neutral: "bg-[var(--color-muted)] text-[var(--color-text-2)]",
  info: "bg-[#E8F3FF] text-[var(--color-primary)]",
  success: "bg-[#E8FFEA] text-[#009A29]",
  warning: "bg-[#FFF7E8] text-[#B25E00]",
  danger: "bg-[#FFECE8] text-[#CB2634]",
}

/** 状态徽章：统一圆角 999、12px、语义色 */
export function StatusBadge({
  tone = "neutral",
  children,
  className,
  title,
}: {
  tone?: StatusTone
  children: React.ReactNode
  className?: string
  title?: string
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium leading-5",
        STATUS_TONE[tone],
        className
      )}
    >
      {children}
    </span>
  )
}

/** 空态：图标 + 标题 + 说明 + 可选操作 */
export function EmptyState({
  icon,
  title = "暂无数据",
  description,
  action,
  className,
}: {
  icon?: React.ReactNode
  title?: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-4 py-12 text-center", className)}>
      {icon ? <div className="text-[var(--color-text-3)] [&_svg]:size-8">{icon}</div> : null}
      <div className="text-sm font-medium text-foreground">{title}</div>
      {description ? <div className="max-w-md text-xs text-[var(--color-text-3)]">{description}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
