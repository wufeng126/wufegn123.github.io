'use client';
import { Card, CardContent } from '@/components/ui/card';
import { Ban, CheckCircle2, Package } from 'lucide-react';
import { formatAmount, type Stats } from '../_lib/misc-shared';

export function MaterialSummaryCards({ stats }: { stats: Stats }) {
  return (
    <>
      {/* 汇总卡片 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg" style={{ backgroundColor: '#E8F3FF' }}>
                <CheckCircle2 className="h-5 w-5" style={{ color: 'var(--color-primary)' }} />
              </div>
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>已计入成本金额</p>
                <p className="text-xl font-bold" style={{ color: 'var(--foreground)' }}>¥{formatAmount(stats.reviewedAmount)}</p>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>{stats.reviewedCount} 笔进入成本</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg" style={{ backgroundColor: '#E8FFEA' }}>
                <Ban className="h-5 w-5" style={{ color: '#86909C' }} />
              </div>
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>已作废金额</p>
                <p className="text-xl font-bold" style={{ color: 'var(--foreground)' }}>¥{formatAmount(stats.voidedAmount)}</p>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>{stats.voidedCount} 笔保留留痕</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--color-muted)' }}>
                <Package className="h-5 w-5" style={{ color: 'var(--color-text-3)' }} />
              </div>
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>记录数</p>
                <p className="text-xl font-bold" style={{ color: 'var(--foreground)' }}>{stats.totalCount}</p>
                <p className="text-xs mt-1" style={{ color: 'var(--color-text-3)' }}>当前筛选范围</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
