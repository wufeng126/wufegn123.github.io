'use client';

import { Button } from '@/components/ui/button';
import { Plus, Download } from 'lucide-react';
import type { Stats } from '../_lib/certificates-shared';

interface CertificateTopBarProps {
  showContent: boolean;
  stats: Stats;
  selectedStatus: string;
  onStatusChange: (status: string) => void;
  onAdd: () => void;
  onExport: () => void;
}

export function CertificateTopBar({
  showContent,
  stats,
  selectedStatus,
  onStatusChange,
  onAdd,
  onExport,
}: CertificateTopBarProps) {
  return (
    <div className={`flex items-center justify-between transition-all duration-500 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
      <div className="flex items-center gap-3">
        <Button
          onClick={onAdd}
          className="gap-2 h-9 px-4"
          style={{ 
            background: 'var(--color-primary-gradient)',
            boxShadow: '0 2px 8px rgba(22, 93, 255, 0.25)'
          }}
        >
          <Plus className="w-4 h-4" />
          新增证件
        </Button>
        <Button
          variant="outline"
          onClick={onExport}
          className="gap-2 h-9 px-4"
          style={{ borderColor: 'var(--border)', color: 'var(--color-text-2)' }}
        >
          <Download className="w-4 h-4" />
          导出证件数据
        </Button>
      </div>
      
      {/* 右侧状态筛选标签 */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => onStatusChange('all')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
            selectedStatus === 'all' 
              ? 'text-white shadow-md' 
              : 'hover:bg-[var(--color-muted)]'
          }`}
          style={selectedStatus === 'all' ? { background: 'var(--color-primary-gradient)' } : { color: 'var(--color-text-2)' }}
        >
          全部
        </button>
        <button
          onClick={() => onStatusChange('normal')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
            selectedStatus === 'normal' 
              ? 'bg-green-500 text-white shadow-md' 
              : 'bg-green-50 text-green-600 hover:bg-green-100'
          }`}
        >
          正常
        </button>
        <button
          onClick={() => onStatusChange('expiring')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
            selectedStatus === 'expiring' 
              ? 'bg-amber-500 text-white shadow-md' 
              : 'bg-amber-50 text-amber-600 hover:bg-amber-100'
          }`}
        >
          即将到期
          {stats.expiringCount > 0 && selectedStatus !== 'expiring' && (
            <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-xs bg-amber-500 text-white">
              {stats.expiringCount}
            </span>
          )}
        </button>
        <button
          onClick={() => onStatusChange('expired')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
            selectedStatus === 'expired' 
              ? 'bg-red-500 text-white shadow-md' 
              : 'bg-red-50 text-red-600 hover:bg-red-100'
          }`}
        >
          已过期
          {stats.expiredCount > 0 && selectedStatus !== 'expired' && (
            <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-xs bg-red-500 text-white animate-pulse">
              {stats.expiredCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
