'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Search, RefreshCw, Building2, Clock, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { getStatusFilterLabel } from '../_lib/visas-shared';
import type { Pagination, Project, Visa } from '../_lib/visas-shared';
import { VisaTable } from './visa-table';
import { VisaMobileCards } from './visa-mobile-cards';

interface VisaListSectionProps {
  showContent: boolean;
  selectedStatus: string;
  selectedProjectId: string;
  projects: Project[];
  searchKeyword: string;
  startDate: string;
  endDate: string;
  loading: boolean;
  visas: Visa[];
  pagination: Pagination;
  onSearchKeywordChange: (keyword: string) => void;
  onProjectChange: (projectId: string) => void;
  onStatusChange: (status: string) => void;
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
  onReset: () => void;
  onRefresh: () => void;
  onPageChange: (page: number) => void;
  onView: (visa: Visa) => void;
  onEdit: (visa: Visa) => void;
  onDelete: (visa: Visa) => void;
  onReview: (visa: Visa) => void;
  onSettle: (visa: Visa) => void;
}

export function VisaListSection({
  showContent,
  selectedStatus,
  selectedProjectId,
  projects,
  searchKeyword,
  startDate,
  endDate,
  loading,
  visas,
  pagination,
  onSearchKeywordChange,
  onProjectChange,
  onStatusChange,
  onStartDateChange,
  onEndDateChange,
  onReset,
  onRefresh,
  onPageChange,
  onView,
  onEdit,
  onDelete,
  onReview,
  onSettle,
}: VisaListSectionProps) {
  return (
    <div id="visa-list-section" className={`transition-all duration-500 delay-300 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
      <Card style={{ background: '#FFFFFF', border: '1px solid #E5E6EB' }}>
        {/* 筛选区域 */}
        <CardContent className="pt-4 pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-center">
            {/* 当前筛选状态提示 */}
            {(selectedStatus !== 'all' || selectedProjectId !== 'all') && (
              <div className="mb-2 flex w-full flex-wrap items-center gap-2">
                <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>当前筛选：</span>
                {selectedProjectId !== 'all' && (
                  <Badge variant="outline" className="text-xs gap-1" style={{ borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}>
                    <Building2 className="w-3 h-3" />
                    {projects.find(p => p.id.toString() === selectedProjectId)?.name}
                    <button onClick={() => onProjectChange('all')} className="ml-1 hover:bg-blue-100 rounded-full p-0.5">×</button>
                  </Badge>
                )}
                {selectedStatus !== 'all' && (
                  <Badge variant="outline" className="text-xs gap-1" style={{ borderColor: '#FF7D00', color: '#FF7D00' }}>
                    <Clock className="w-3 h-3" />
                    {getStatusFilterLabel(selectedStatus)}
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
                placeholder="搜索编号/名称..."
                value={searchKeyword}
                onChange={(e) => onSearchKeywordChange(e.target.value)}
                className="h-8 w-full sm:w-48"
              />
            </div>
            
            <Select value={selectedProjectId} onValueChange={onProjectChange}>
              <SelectTrigger className="h-8 w-full sm:w-36">
                <SelectValue placeholder="选择项目" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部项目</SelectItem>
                {projects.map((project) => (
                  <SelectItem key={project.id} value={project.id.toString()}>
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex">
              <Input
                type="date"
                value={startDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="h-8 w-full sm:w-32"
                placeholder="开始日期"
              />
              <span style={{ color: 'var(--color-text-3)' }}>至</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className="h-8 w-full sm:w-32"
                placeholder="结束日期"
              />
            </div>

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

        {/* 列表区域 */}
        <CardContent className="p-0">
          <VisaTable
            loading={loading}
            visas={visas}
            onView={onView}
            onEdit={onEdit}
            onDelete={onDelete}
            onReview={onReview}
            onSettle={onSettle}
          />
          <VisaMobileCards
            loading={loading}
            visas={visas}
            onView={onView}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </CardContent>

        {/* 分页 */}
        {pagination.totalPages > 1 && (
          <div className="grid gap-3 px-4 py-3 border-t sm:flex sm:items-center sm:justify-between" style={{ borderColor: 'var(--border)' }}>
            <div className="text-sm" style={{ color: 'var(--color-text-3)' }}>
              共 {pagination.total} 条记录，第 {pagination.page} / {pagination.totalPages} 页
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onPageChange(pagination.page - 1)}
                disabled={pagination.page <= 1}
                className="gap-1 h-8"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                上一页
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onPageChange(pagination.page + 1)}
                disabled={pagination.page >= pagination.totalPages}
                className="gap-1 h-8"
              >
                下一页
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
