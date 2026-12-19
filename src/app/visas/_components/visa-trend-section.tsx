'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Building2, TrendingUp, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { ActiveProjectWithVisa, Stats, VisaChartDatum } from '../_lib/visas-shared';

interface VisaTrendSectionProps {
  showContent: boolean;
  activeProjectsWithVisa: ActiveProjectWithVisa[];
  selectedProjectId: string;
  stats: Stats;
  chartData: VisaChartDatum[];
  onProjectClick: (projectId: number) => void;
  onSelectAllProjects: () => void;
}

export function VisaTrendSection({
  showContent,
  activeProjectsWithVisa,
  selectedProjectId,
  stats,
  chartData,
  onProjectClick,
  onSelectAllProjects,
}: VisaTrendSectionProps) {
  return (
    <>
      {/* 图表区域 */}
      <div className={`grid grid-cols-12 gap-4 transition-all duration-500 delay-200 ${showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
        {/* 左侧辅助信息区 */}
        <Card className="col-span-12 lg:col-span-3 hover:shadow-lg transition-all" style={{ background: '#FFFFFF', border: '1px solid #E5E6EB' }}>
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
              <Building2 className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
              进行中项目
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="space-y-2">
              {activeProjectsWithVisa.length === 0 ? (
                <div className="text-center py-8" style={{ color: 'var(--color-text-3)' }}>
                  <Building2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">暂无进行中项目</p>
                </div>
              ) : (
                activeProjectsWithVisa.slice(0, 6).map((project) => (
                  <div 
                    key={project.id} 
                    className={`flex items-center justify-between p-2.5 rounded-lg transition-all cursor-pointer ${
                      selectedProjectId === project.id.toString() 
                        ? 'bg-blue-50 ring-1 ring-blue-200' 
                        : 'hover:bg-[var(--color-muted)]'
                    }`}
                    onClick={() => onProjectClick(project.id)}
                  >
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${selectedProjectId === project.id.toString() ? 'bg-blue-600' : ''}`} style={{ background: selectedProjectId === project.id.toString() ? 'var(--color-primary)' : 'var(--color-primary)' }} />
                      <span className="text-sm truncate max-w-[120px]" style={{ color: selectedProjectId === project.id.toString() ? 'var(--color-primary)' : 'var(--foreground)', fontWeight: selectedProjectId === project.id.toString() ? 600 : 400 }}>{project.name}</span>
                    </div>
                    <Badge variant="outline" className={`text-xs font-medium ${selectedProjectId === project.id.toString() ? 'border-blue-300 text-blue-600' : ''}`} style={{ borderColor: selectedProjectId === project.id.toString() ? 'var(--color-primary)' : 'var(--border)', color: selectedProjectId === project.id.toString() ? 'var(--color-primary)' : 'var(--color-text-2)' }}>
                      {project.visaCount} 份
                    </Badge>
                  </div>
                ))
              )}
            </div>
            {activeProjectsWithVisa.length > 6 && (
              <div className="pt-2 mt-2 border-t text-center" style={{ borderColor: 'var(--border)' }}>
                <button 
                  className="text-xs font-medium hover:underline" 
                  style={{ color: 'var(--color-primary)' }}
                  onClick={onSelectAllProjects}
                >
                  查看全部 {activeProjectsWithVisa.length} 个项目
                </button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 右侧图表区 */}
        <Card className="col-span-12 lg:col-span-9 hover:shadow-lg transition-all" style={{ background: '#FFFFFF', border: '1px solid #E5E6EB' }}>
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
              <TrendingUp className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />
              签证趋势 · 近6个月
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E6EB" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--color-text-3)', fontSize: 12 }} axisLine={{ stroke: 'var(--border)' }} />
                  <YAxis tick={{ fill: 'var(--color-text-3)', fontSize: 12 }} axisLine={{ stroke: 'var(--border)' }} />
                  <Tooltip 
                    contentStyle={{ 
                      background: '#FFFFFF', 
                      border: '1px solid #E5E6EB',
                      borderRadius: '8px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.08)'
                    }}
                    formatter={(value: number | string, name: string) => {
                      if (name === '涉及金额') return [`¥${Number(value).toFixed(2)}万`, name];
                      return [value, name];
                    }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="新增签证" stroke="#165DFF" strokeWidth={2} dot={{ fill: 'var(--color-primary)', strokeWidth: 2, r: 4 }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="已完成签证" stroke="#00B42A" strokeWidth={2} dot={{ fill: '#00B42A', strokeWidth: 2, r: 4 }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="涉及金额" stroke="#FF7D00" strokeWidth={2} dot={{ fill: '#FF7D00', strokeWidth: 2, r: 4 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            
            {/* 图表下方标注 */}
            <div className="grid grid-cols-1 gap-3 pt-4 border-t mt-4 sm:grid-cols-3 sm:gap-4" style={{ borderColor: 'var(--border)' }}>
              <div className="text-center">
                <p className="text-xs mb-1" style={{ color: 'var(--color-text-3)' }}>本月新增</p>
                <p className="text-2xl font-bold" style={{ color: 'var(--color-primary)' }}>{stats.currentMonthNew}</p>
                <div className="flex items-center justify-center gap-1 mt-1">
                  {parseFloat(stats.newGrowth) >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" style={{ color: '#00B42A' }} />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" style={{ color: '#F53F3F' }} />
                  )}
                  <span className="text-xs font-medium" style={{ color: parseFloat(stats.newGrowth) >= 0 ? '#00B42A' : '#F53F3F' }}>
                    {Math.abs(parseFloat(stats.newGrowth))}%
                  </span>
                </div>
              </div>
              <div className="text-center">
                <p className="text-xs mb-1" style={{ color: 'var(--color-text-3)' }}>本月已完成</p>
                <p className="text-2xl font-bold" style={{ color: '#00B42A' }}>{stats.currentMonthCompleted}</p>
                <div className="flex items-center justify-center gap-1 mt-1">
                  {parseFloat(stats.completedGrowth) >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" style={{ color: '#00B42A' }} />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" style={{ color: '#F53F3F' }} />
                  )}
                  <span className="text-xs font-medium" style={{ color: parseFloat(stats.completedGrowth) >= 0 ? '#00B42A' : '#F53F3F' }}>
                    {Math.abs(parseFloat(stats.completedGrowth))}%
                  </span>
                </div>
              </div>
              <div className="text-center">
                <p className="text-xs mb-1" style={{ color: 'var(--color-text-3)' }}>本月金额</p>
                <p className="text-2xl font-bold" style={{ color: '#FF7D00' }}>
                  ¥{(stats.currentMonthAmount / 10000).toFixed(1)}万
                </p>
                <div className="flex items-center justify-center gap-1 mt-1">
                  {parseFloat(stats.amountGrowth) >= 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5" style={{ color: '#00B42A' }} />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" style={{ color: '#F53F3F' }} />
                  )}
                  <span className="text-xs font-medium" style={{ color: parseFloat(stats.amountGrowth) >= 0 ? '#00B42A' : '#F53F3F' }}>
                    {Math.abs(parseFloat(stats.amountGrowth))}%
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
