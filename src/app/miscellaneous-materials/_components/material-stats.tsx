'use client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChevronDown } from 'lucide-react';
import { MISC_MATERIAL_SUBCATEGORY_MAP, type MiscMaterialCategory } from '@/lib/misc-material-categories';
import { categoryStyle, formatAmount, type Stats } from '../_lib/misc-shared';

export function ProjectAmountStatsCard({ stats }: { stats: Stats }) {
  return (
    <>
      {/* 项目统计 */}
      {Object.keys(stats.projectStats).length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base" style={{ color: 'var(--foreground)' }}>项目金额统计</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {Object.entries(stats.projectStats)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 12)
                .map(([projectName, amount]) => (
                  <div
                    key={projectName}
                    className="p-3 rounded-lg border"
                    style={{ backgroundColor: 'var(--color-muted)', borderColor: 'var(--border)' }}
                  >
                    <p className="text-xs truncate" style={{ color: 'var(--color-text-3)' }} title={projectName}>
                      {projectName}
                    </p>
                    <p className="text-sm font-semibold mt-1" style={{ color: 'var(--foreground)' }}>
                      ¥{formatAmount(amount)}
                    </p>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}

interface CategoryAmountStatsCardProps {
  boardStats: {
    categoryStats?: Record<string, { count: number; amount: number }>;
    subcategoryStats?: Record<string, { count: number; amount: number }>;
  };
  selectedCategory: string;
  selectedSubcategory: string;
  expandedStatCategory: string | null;
  onExpandedStatCategoryChange: (cat: string | null) => void;
  onSelectCategory: (cat: string) => void;
  onSelectSubcategory: (cat: string, subcategory: string) => void;
}

export function CategoryAmountStatsCard({
  boardStats,
  selectedCategory,
  selectedSubcategory,
  expandedStatCategory,
  onExpandedStatCategoryChange,
  onSelectCategory,
  onSelectSubcategory,
}: CategoryAmountStatsCardProps) {
  return (
    <>
      {/* 分类统计（仅已审核计入成本的金额；不随分类筛选变化，保证下钻数据完整） */}
      {boardStats.categoryStats && Object.keys(boardStats.categoryStats).length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base" style={{ color: 'var(--foreground)' }}>
              分类金额统计
              <span className="ml-2 text-sm font-normal" style={{ color: 'var(--color-text-3)' }}>
                点击分类查看子类明细，点击子类快速筛选
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(() => {
              const entries = Object.entries(boardStats.categoryStats || {})
                .sort((a, b) => b[1].amount - a[1].amount);
              const grandTotal = entries.reduce((s, [, v]) => s + v.amount, 0);
              return (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {entries.map(([cat, v]) => {
                      const s = categoryStyle(cat);
                      const pct = grandTotal > 0 ? (v.amount / grandTotal) * 100 : 0;
                      const active = selectedCategory === cat;
                      const hasSubs = (MISC_MATERIAL_SUBCATEGORY_MAP[cat as MiscMaterialCategory]?.length ?? 0) > 0;
                      const expanded = expandedStatCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            if (hasSubs) {
                              onExpandedStatCategoryChange(expanded ? null : cat);
                            } else {
                              onSelectCategory(active ? 'all' : cat);
                            }
                          }}
                          className="rounded-lg border p-3 text-left transition-all hover:shadow-sm"
                          style={{
                            backgroundColor: active || expanded ? s.bg : 'var(--color-muted)',
                            borderColor: active || expanded ? s.dot : 'var(--border)',
                            borderWidth: active || expanded ? 1.5 : 1,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--foreground)' }}>
                              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: s.dot }} />
                              {cat}
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                                ¥{formatAmount(v.amount)}
                              </span>
                              {hasSubs && (
                                <ChevronDown
                                  className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
                                  style={{ color: 'var(--color-text-3)' }}
                                />
                              )}
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--border)' }}>
                            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: s.dot }} />
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-xs" style={{ color: 'var(--color-text-3)' }}>
                            <span>{v.count} 笔</span>
                            <span>{pct.toFixed(1)}%</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* 子类下钻面板 */}
                  {expandedStatCategory && (() => {
                    const cat = expandedStatCategory as MiscMaterialCategory;
                    const s = categoryStyle(cat);
                    const catStats = boardStats.categoryStats?.[cat] || { count: 0, amount: 0 };
                    const subs = (MISC_MATERIAL_SUBCATEGORY_MAP[cat] || [])
                      .map(sub => ({
                        ...sub,
                        count: boardStats.subcategoryStats?.[sub.value]?.count || 0,
                        amount: boardStats.subcategoryStats?.[sub.value]?.amount || 0,
                      }))
                      .sort((a, b) => b.amount - a.amount);
                    const classifiedCount = subs.reduce((sum, x) => sum + x.count, 0);
                    const classifiedAmount = subs.reduce((sum, x) => sum + x.amount, 0);
                    const unclassCount = catStats.count - classifiedCount;
                    const unclassAmount = catStats.amount - classifiedAmount;
                    return (
                      <div
                        className="mt-3 rounded-lg border p-3"
                        style={{ borderColor: s.dot, backgroundColor: s.bg }}
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--foreground)' }}>
                            <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: s.dot }} />
                            {cat} · 子类明细
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              style={{ color: 'var(--color-primary)' }}
                              onClick={() => onSelectCategory(cat)}
                            >
                              筛选该分类全部
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => onExpandedStatCategoryChange(null)}
                            >
                              收起
                            </Button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {subs.map(sub => {
                            const subPct = catStats.amount > 0 ? (sub.amount / catStats.amount) * 100 : 0;
                            const subActive = selectedCategory === cat && selectedSubcategory === sub.value;
                            return (
                              <button
                                key={sub.code}
                                type="button"
                                onClick={() => onSelectSubcategory(cat, sub.value)}
                                className="rounded-md border p-2.5 text-left transition-all hover:shadow-sm"
                                style={{
                                  backgroundColor: 'var(--color-background, #fff)',
                                  borderColor: subActive ? s.dot : 'var(--border)',
                                  borderWidth: subActive ? 1.5 : 1,
                                }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium" style={{ color: 'var(--foreground)' }}>
                                    <span className="mr-1 opacity-60">{sub.code}</span>
                                    {sub.value}
                                  </span>
                                  <span className="text-xs font-semibold" style={{ color: 'var(--foreground)' }}>
                                    ¥{formatAmount(sub.amount)}
                                  </span>
                                </div>
                                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--border)' }}>
                                  <div className="h-full rounded-full transition-all" style={{ width: `${subPct}%`, backgroundColor: s.dot }} />
                                </div>
                                <div className="mt-1 flex items-center justify-between text-xs" style={{ color: 'var(--color-text-3)' }}>
                                  <span>{sub.count} 笔</span>
                                  <span>{subPct.toFixed(1)}%</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        {unclassCount > 0 && (
                          <p className="mt-2 text-xs" style={{ color: 'var(--color-text-3)' }}>
                            未细分：{unclassCount} 笔 · ¥{formatAmount(unclassAmount)}（编辑记录可补选子类）
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </>
              );
            })()}
          </CardContent>
        </Card>
      )}
    </>
  );
}
