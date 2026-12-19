'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  FileCheck, Clock, CheckCircle2, Building2,
  Plus, AlertCircle, BarChart3, Download,
} from 'lucide-react';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Progress } from '@/components/ui/progress';
import type { Project, Stats } from '../_lib/visas-shared';

interface VisaOverviewProps {
  showContent: boolean;
  stats: Stats;
  selectedStatus: string;
  selectedProjectId: string;
  projects: Project[];
  onStatusChange: (status: string) => void;
  onProjectChange: (projectId: string) => void;
  onAdd: () => void;
  onExport: () => void;
  onStatsCardClick: (status: string) => void;
  onResetProjectAndStatus: () => void;
}

export function VisaOverview({
  showContent,
  stats,
  selectedStatus,
  selectedProjectId,
  projects,
  onStatusChange,
  onProjectChange,
  onAdd,
  onExport,
  onStatsCardClick,
  onResetProjectAndStatus,
}: VisaOverviewProps) {
  return (
    <>
      {/* 顶部操作栏 */}
      <div className={`flex items-center justify-between transition-all duration-500 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        {/* 左侧按钮 */}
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
            新增签证
          </Button>
          <Button
            variant="outline"
            onClick={onExport}
            className="gap-2 h-9 px-4"
            style={{ borderColor: 'var(--border)', color: 'var(--color-text-2)' }}
          >
            <Download className="w-4 h-4" />
            导出签证数据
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
            onClick={() => onStatusChange('已提交')}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
              selectedStatus === '已提交' 
                ? 'bg-amber-500 text-white shadow-md' 
                : 'bg-amber-50 text-amber-600 hover:bg-amber-100'
            }`}
          >
            待签字
          </button>
          <button
            onClick={() => onStatusChange('已签字')}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
              selectedStatus === '已签字'
                ? 'bg-blue-500 text-white shadow-md'
                : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
            }`}
          >
            待商务确认
          </button>
          <button
            onClick={() => onStatusChange('待预算员确认')}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
              selectedStatus === '待预算员确认'
                ? 'bg-purple-500 text-white shadow-md'
                : 'bg-purple-50 text-purple-600 hover:bg-purple-100'
            }`}
          >
            待预算确认
          </button>
          <button
            onClick={() => onStatusChange('done')}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
              selectedStatus === 'done'
                ? 'bg-green-500 text-white shadow-md'
                : 'bg-green-50 text-green-600 hover:bg-green-100'
            }`}
          >
            已完成
          </button>
          
          {/* 风险预警提示 */}
          {(stats.overdueCount > 0 || stats.warningCount > 0) && (
            <div className="flex items-center gap-2 ml-4 pl-4 border-l" style={{ borderColor: 'var(--border)' }}>
              {stats.overdueCount > 0 && (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 animate-pulse">
                  <AlertCircle className="w-3.5 h-3.5" style={{ color: '#F53F3F' }} />
                  <span className="text-xs font-medium" style={{ color: '#F53F3F' }}>
                    待处理 {stats.overdueCount}
                  </span>
                </div>
              )}
              {stats.warningCount > 0 && (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50">
                  <Clock className="w-3.5 h-3.5" style={{ color: '#FF7D00' }} />
                  <span className="text-xs font-medium" style={{ color: '#FF7D00' }}>
                    即将到期 {stats.warningCount}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 数据概览区域 */}
      <div className={`grid grid-cols-12 gap-4 transition-all duration-500 delay-100 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'}`}>
        {/* 左侧大卡片 - 签证概览 */}
        <Card className="col-span-12 lg:col-span-5 hover:shadow-lg transition-all duration-300" style={{ background: '#FFFFFF', border: '1px solid #E5E6EB' }}>
          <CardContent className="pt-6 pb-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'var(--color-primary-gradient)' }}>
                  <BarChart3 className="w-5 h-5 text-white" />
                </div>
                <span className="text-base font-semibold" style={{ color: 'var(--foreground)' }}>签证概览</span>
              </div>
              <Select value={selectedProjectId} onValueChange={onProjectChange}>
                <SelectTrigger className="w-40 h-8 text-sm" style={{ background: 'var(--color-muted)', border: '1px solid #E5E6EB' }}>
                  <SelectValue placeholder="选择项目筛选" />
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
            </div>
            
            <div className="grid grid-cols-2 gap-6 mb-6">
              <div>
                <p className="text-sm mb-2" style={{ color: 'var(--color-text-3)' }}>签证总份数</p>
                <p className="text-3xl font-bold" style={{ color: 'var(--foreground)' }}>{stats.totalCount}</p>
              </div>
              <div>
                <p className="text-sm mb-2" style={{ color: 'var(--color-text-3)' }}>签证总金额</p>
                <p className="text-2xl font-bold" style={{ color: '#165DFF' }}>
                  ¥<AnimatedNumber value={stats.totalAmount} format={(v) => v.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} />
                </p>
              </div>
            </div>
            
            <div className="pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium" style={{ color: 'var(--color-text-2)' }}>签回完成率</p>
                <p className="text-lg font-bold" style={{ color: 'var(--color-primary)' }}>{stats.completedRate.toFixed(1)}%</p>
              </div>
              <Progress value={stats.completedRate} className="h-3" style={{ background: 'var(--border)' }} />
              <div className="flex items-center justify-between mt-2 text-xs" style={{ color: 'var(--color-text-3)' }}>
                <span>已完成 {stats.completedCount} 份</span>
                <span>共 {stats.totalCount} 份</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 右侧四个小统计卡片 */}
        <div className="col-span-12 grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-7 lg:grid-cols-4">
          {/* 进行中项目 */}
          <Card 
            className="group hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer" 
            style={{ background: '#FFFFFF', border: '1px solid #E5E6EB' }}
            onClick={onResetProjectAndStatus}
          >
            <CardContent className="pt-5 pb-5">
              <div className="flex min-w-0 items-center justify-between gap-2 mb-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#E8F3FF' }}>
                  <Building2 className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
                </div>
              </div>
              <p className="text-3xl font-bold" style={{ color: 'var(--color-primary)' }}>{stats.activeProjectsCount}</p>
              <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>进行中项目</p>
            </CardContent>
          </Card>

          {/* 签证总数 */}
          <Card 
            className="group hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer" 
            style={{ background: '#FFFFFF', border: '1px solid #E5E6EB' }}
            onClick={() => onStatsCardClick('all')}
          >
            <CardContent className="pt-5 pb-5">
              <div className="flex min-w-0 items-center justify-between gap-2 mb-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#E8FFEA' }}>
                  <FileCheck className="w-5 h-5" style={{ color: '#00B42A' }} />
                </div>
              </div>
              <p className="text-3xl font-bold" style={{ color: '#00B42A' }}>{stats.totalCount}</p>
              <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>签证总数</p>
            </CardContent>
          </Card>

          {/* 流转中签证 */}
          <Card
            className={`group hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer ${selectedStatus === 'active' ? 'ring-2 ring-amber-400' : ''}`}
            style={{ background: '#FFFFFF', border: '1px solid #E5E6EB' }}
            onClick={() => onStatsCardClick('active')}
          >
            <CardContent className="pt-5 pb-5">
              <div className="flex min-w-0 items-center justify-between gap-2 mb-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#FFF7E8' }}>
                  <Clock className="w-5 h-5" style={{ color: '#FF7D00' }} />
                </div>
                {stats.pendingCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-600 animate-pulse">
                    需处理
                  </span>
                )}
              </div>
              <p className="text-3xl font-bold" style={{ color: '#FF7D00' }}>{stats.pendingCount}</p>
              <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>流转中签证</p>
              <p className="text-xs mt-1 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: '#FF7D00' }}>点击查看 →</p>
            </CardContent>
          </Card>

          {/* 已完成签证 */}
          <Card
            className={`group hover:shadow-lg hover:-translate-y-1 transition-all duration-300 cursor-pointer ${selectedStatus === 'done' ? 'ring-2 ring-purple-400' : ''}`}
            style={{ background: '#FFFFFF', border: '1px solid #E5E6EB' }}
            onClick={() => onStatsCardClick('done')}
          >
            <CardContent className="pt-5 pb-5">
              <div className="flex min-w-0 items-center justify-between gap-2 mb-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: '#F5E8FF' }}>
                  <CheckCircle2 className="w-5 h-5" style={{ color: '#165DFF' }} />
                </div>
              </div>
              <p className="text-3xl font-bold" style={{ color: '#165DFF' }}>{stats.completedCount}</p>
              <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>已完成签证</p>
              <p className="text-xs mt-1 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: '#165DFF' }}>点击查看 →</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
