'use client';

import { Card, CardContent } from '@/components/ui/card';
import { FileCheck, Clock, AlertCircle, Building2, CreditCard } from 'lucide-react';
import type { Stats } from '../_lib/certificates-shared';

interface CertificateStatsCardsProps {
  showContent: boolean;
  stats: Stats;
  selectedOwnerType: string;
  selectedStatus: string;
  onOwnerTypeChange: (ownerType: string) => void;
  onStatusChange: (status: string) => void;
}

export function CertificateStatsCards({
  showContent,
  stats,
  selectedOwnerType,
  selectedStatus,
  onOwnerTypeChange,
  onStatusChange,
}: CertificateStatsCardsProps) {
  return (
    <div className={`grid grid-cols-12 gap-4 transition-all duration-500 delay-100 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
      {/* 左侧大卡片 - 证件概览 */}
      <Card className="col-span-12 lg:col-span-5 hover:shadow-lg transition-all duration-300" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
        <CardContent className="pt-6 pb-6">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'var(--color-primary-gradient)' }}>
              <CreditCard className="w-5 h-5 text-white" />
            </div>
            <span className="text-base font-semibold" style={{ color: 'var(--foreground)' }}>证件概览</span>
          </div>
          
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
            <div>
              <p className="text-sm mb-2" style={{ color: 'var(--color-text-3)' }}>证件总数</p>
              <p className="text-3xl font-bold" style={{ color: 'var(--color-primary)' }}>{stats.totalCount}</p>
            </div>
            <div>
              <p className="text-sm mb-2" style={{ color: 'var(--color-text-3)' }}>公司证件</p>
              <p className="text-3xl font-bold" style={{ color: 'var(--foreground)' }}>{stats.companyCount}</p>
            </div>
            <div>
              <p className="text-sm mb-2" style={{ color: 'var(--color-text-3)' }}>人员证件</p>
              <p className="text-3xl font-bold" style={{ color: '#165DFF' }}>{stats.personnelCount}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 右侧四个小统计卡片 */}
      <div className="col-span-12 lg:col-span-7 grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 证件总数 */}
        <Card 
          className="group hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer" 
          style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}
          onClick={() => { onOwnerTypeChange('all'); onStatusChange('all'); }}
        >
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#E8F3FF' }}>
                <FileCheck className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
              </div>
            </div>
            <p className="text-3xl font-bold" style={{ color: 'var(--color-primary)' }}>{stats.totalCount}</p>
            <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>证件总数</p>
          </CardContent>
        </Card>

        {/* 公司证件 */}
        <Card 
          className={`group hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer ${selectedOwnerType === 'company' ? 'ring-2 ring-blue-400' : ''}`} 
          style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}
          onClick={() => onOwnerTypeChange(selectedOwnerType === 'company' ? 'all' : 'company')}
        >
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#E8FFEA' }}>
                <Building2 className="w-5 h-5" style={{ color: '#00B42A' }} />
              </div>
            </div>
            <p className="text-3xl font-bold" style={{ color: '#00B42A' }}>{stats.companyCount}</p>
            <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>公司证件</p>
            <p className="text-xs mt-1 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: '#00B42A' }}>点击筛选 →</p>
          </CardContent>
        </Card>

        {/* 即将到期 */}
        <Card 
          className={`group hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer ${selectedStatus === 'expiring' ? 'ring-2 ring-amber-400' : ''}`} 
          style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}
          onClick={() => onStatusChange(selectedStatus === 'expiring' ? 'all' : 'expiring')}
        >
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#FFF7E8' }}>
                <Clock className="w-5 h-5" style={{ color: '#FF7D00' }} />
              </div>
              {stats.expiringCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-600">
                  需关注
                </span>
              )}
            </div>
            <p className="text-3xl font-bold" style={{ color: '#FF7D00' }}>{stats.expiringCount}</p>
            <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>即将到期</p>
            <p className="text-xs mt-1 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: '#FF7D00' }}>点击查看 →</p>
          </CardContent>
        </Card>

        {/* 已过期 */}
        <Card 
          className={`group hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer ${selectedStatus === 'expired' ? 'ring-2 ring-red-400' : ''}`} 
          style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}
          onClick={() => onStatusChange(selectedStatus === 'expired' ? 'all' : 'expired')}
        >
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#FFECE8' }}>
                <AlertCircle className="w-5 h-5" style={{ color: '#F53F3F' }} />
              </div>
              {stats.expiredCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-600 animate-pulse">
                  需处理
                </span>
              )}
            </div>
            <p className="text-3xl font-bold" style={{ color: '#F53F3F' }}>{stats.expiredCount}</p>
            <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>已过期</p>
            <p className="text-xs mt-1 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: '#F53F3F' }}>点击查看 →</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
