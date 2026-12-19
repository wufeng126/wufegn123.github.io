'use client';

import { CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Search, RefreshCw } from 'lucide-react';
import { getStatusText } from '../_lib/certificates-shared';

interface CertificateFilterBarProps {
  searchKeyword: string;
  selectedOwnerType: string;
  selectedStatus: string;
  onSearchKeywordChange: (keyword: string) => void;
  onOwnerTypeChange: (ownerType: string) => void;
  onStatusChange: (status: string) => void;
  onReset: () => void;
  onRefresh: () => void;
}

export function CertificateFilterBar({
  searchKeyword,
  selectedOwnerType,
  selectedStatus,
  onSearchKeywordChange,
  onOwnerTypeChange,
  onStatusChange,
  onReset,
  onRefresh,
}: CertificateFilterBarProps) {
  return (
    <CardContent className="pt-4 pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
      <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-center">
        {/* 当前筛选状态提示 */}
        {(selectedStatus !== 'all' || selectedOwnerType !== 'all') && (
          <div className="mb-2 flex w-full flex-wrap items-center gap-2">
            <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>当前筛选：</span>
            {selectedOwnerType !== 'all' && (
              <Badge variant="outline" className="text-xs gap-1" style={{ borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}>
                {selectedOwnerType === 'company' ? '公司证件' : '人员证件'}
                <button onClick={() => onOwnerTypeChange('all')} className="ml-1 hover:bg-blue-100 rounded-full p-0.5">×</button>
              </Badge>
            )}
            {selectedStatus !== 'all' && (
              <Badge variant="outline" className="text-xs gap-1" style={{ borderColor: selectedStatus === 'expired' ? '#F53F3F' : '#FF7D00', color: selectedStatus === 'expired' ? '#F53F3F' : '#FF7D00' }}>
                {getStatusText(selectedStatus)}
                <button onClick={() => onStatusChange('all')} className="ml-1 hover:bg-orange-100 rounded-full p-0.5">×</button>
              </Badge>
            )}
            <button 
              onClick={onReset}
              className="text-xs hover:underline" 
              style={{ color: 'var(--color-primary)' }}
            >
              清除筛选
            </button>
          </div>
        )}
        <div className="flex min-w-0 items-center gap-2">
          <Search className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />
          <Input
            placeholder="搜索证件名称/编号..."
            value={searchKeyword}
            onChange={(e) => onSearchKeywordChange(e.target.value)}
            className="h-8 w-full sm:w-48"
          />
        </div>
        
        <Select value={selectedOwnerType} onValueChange={onOwnerTypeChange}>
          <SelectTrigger className="h-8 w-full sm:w-32">
            <SelectValue placeholder="证件类型" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部类型</SelectItem>
            <SelectItem value="company">公司证件</SelectItem>
            <SelectItem value="personnel">人员证件</SelectItem>
          </SelectContent>
        </Select>

        <div className="grid grid-cols-2 gap-2 sm:ml-auto sm:flex sm:items-center">
          <Button variant="ghost" size="sm" onClick={onReset} className="h-8">
            重置
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="h-8 w-8 p-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </CardContent>
  );
}
