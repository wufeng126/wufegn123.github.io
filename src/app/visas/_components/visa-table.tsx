'use client';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Building2, FileCheck, RefreshCw, AlertCircle, Clock, CheckCircle2,
  Eye, Pencil, Trash2,
} from 'lucide-react';
import {
  canDeleteVisa,
  canEditVisa,
  getRiskWarning,
  getStatusStyle,
  getVisaStatusLabel,
  isDoneVisaStatus,
} from '../_lib/visas-shared';
import type { Visa } from '../_lib/visas-shared';

interface VisaTableProps {
  loading: boolean;
  visas: Visa[];
  onView: (visa: Visa) => void;
  onEdit: (visa: Visa) => void;
  onDelete: (visa: Visa) => void;
  onReview: (visa: Visa) => void;
  onSettle: (visa: Visa) => void;
}

export function VisaTable({ loading, visas, onView, onEdit, onDelete, onReview, onSettle }: VisaTableProps) {
  return (
    <div className="hidden table-sticky max-h-[68vh] overflow-auto md:block">
      <Table className="min-w-[1080px]">
        <TableHeader>
          <TableRow style={{ background: 'var(--color-muted)' }}>
            <TableHead className="font-medium h-10" style={{ color: 'var(--color-text-3)' }}>签证编号</TableHead>
            <TableHead className="font-medium" style={{ color: 'var(--color-text-3)' }}>签证名称</TableHead>
            <TableHead className="font-medium" style={{ color: 'var(--color-text-3)' }}>关联项目</TableHead>
            <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>发生日期</TableHead>
            <TableHead className="font-medium text-right" style={{ color: 'var(--color-text-3)' }}>工程量</TableHead>
            <TableHead className="font-medium text-right" style={{ color: 'var(--color-text-3)' }}>金额</TableHead>
            <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>状态</TableHead>
            <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>当前负责人</TableHead>
            <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>风险预警</TableHead>
            <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={10} className="text-center py-12">
                <div className="flex items-center justify-center gap-2" style={{ color: 'var(--color-text-3)' }}>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>加载中...</span>
                </div>
              </TableCell>
            </TableRow>
          ) : visas.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="text-center py-12">
                <div className="flex flex-col items-center gap-2" style={{ color: 'var(--color-text-3)' }}>
                  <FileCheck className="w-10 h-10 opacity-30" />
                  <span>暂无签证数据</span>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            visas.map((visa) => {
              const riskWarning = getRiskWarning(visa);
              return (
              <TableRow key={visa.id} className={`hover:bg-blue-50/50 transition-colors ${riskWarning.type === 'overdue' ? 'bg-red-50/30' : riskWarning.type === 'warning' ? 'bg-amber-50/30' : ''}`}>
                <TableCell className="font-mono text-sm py-3" style={{ color: 'var(--color-primary)' }}>
                  {visa.visa_number}
                </TableCell>
                <TableCell className="font-medium max-w-[180px] truncate py-3" style={{ color: 'var(--foreground)' }}>
                  {visa.visa_name}
                </TableCell>
                <TableCell className="py-3">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" style={{ color: 'var(--color-text-3)' }} />
                    <span className="text-sm truncate max-w-[100px]" style={{ color: 'var(--color-text-2)' }}>{visa.projects?.name || '-'}</span>
                  </div>
                </TableCell>
                <TableCell className="text-center text-sm py-3" style={{ color: 'var(--color-text-2)' }}>
                  {visa.occurrence_date}
                </TableCell>
                <TableCell className="text-right text-sm py-3" style={{ color: 'var(--color-text-2)' }}>
                  {visa.visa_quantity ? `${parseFloat(visa.visa_quantity).toLocaleString()} ${visa.visa_unit || ''}` : '-'}
                </TableCell>
                <TableCell className="text-right font-medium py-3" style={{ color: '#165DFF' }}>
                  ¥{parseFloat(visa.visa_amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                </TableCell>
                <TableCell className="text-center py-3">
                  <Badge variant="outline" className={`${getStatusStyle(visa.status)} font-medium`}>
                    {getVisaStatusLabel(visa.status)}
                  </Badge>
                </TableCell>
                <TableCell className="text-center text-sm py-3" style={{ color: 'var(--color-text-2)' }}>
                  {visa.current_responsible_name || (isDoneVisaStatus(visa.status) ? '-' : visa.project_manager_name || visa.handler || '-')}
                </TableCell>
                <TableCell className="text-center py-3">
                  {riskWarning.type === 'overdue' && (
                    <div className="flex items-center justify-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" style={{ color: '#F53F3F' }} />
                      <span className="text-xs font-medium animate-pulse" style={{ color: '#F53F3F' }}>
                        {riskWarning.text || '超期未推进'}
                      </span>
                    </div>
                  )}
                  {riskWarning.type === 'warning' && (
                    <div className="flex items-center justify-center gap-1">
                      <Clock className="w-3.5 h-3.5" style={{ color: '#FF7D00' }} />
                      <span className="text-xs font-medium" style={{ color: '#FF7D00' }}>
                        {riskWarning.text || '即将到期'}
                      </span>
                    </div>
                  )}
                  {riskWarning.type === 'normal' && (
                    <div className="flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" style={{ color: '#00B42A' }} />
                      <span className="text-xs font-medium" style={{ color: '#00B42A' }}>
                        正常
                      </span>
                    </div>
                  )}
                </TableCell>
                <TableCell className="py-3">
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onView(visa)}
                      className="h-7 w-7 p-0"
                      title="查看"
                    >
                      <Eye className="w-3.5 h-3.5" style={{ color: 'var(--color-primary)' }} />
                    </Button>
                    {canEditVisa(visa.status) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(visa)}
                        className="h-7 w-7 p-0"
                        title="编辑"
                      >
                        <Pencil className="w-3.5 h-3.5" style={{ color: '#FF7D00' }} />
                      </Button>
                    )}
                    {canDeleteVisa(visa.status) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDelete(visa)}
                        className="h-7 w-7 p-0"
                        title="删除"
                      >
                        <Trash2 className="w-3.5 h-3.5" style={{ color: '#F53F3F' }} />
                      </Button>
                    )}
                    {visa.status === '已提交' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onReview(visa)}
                        className="h-7 px-2"
                        title="确认签字"
                        style={{ color: 'var(--color-primary)' }}
                      >
                        签字
                      </Button>
                    )}
                    {visa.status === '已签字' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onReview(visa)}
                        className="h-7 px-2"
                        title="商务确认"
                        style={{ color: '#165DFF' }}
                      >
                        商务确认
                      </Button>
                    )}
                    {visa.status === '待预算员确认' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onSettle(visa)}
                        className="h-7 px-2"
                        title="确认完成"
                        style={{ color: '#00B42A' }}
                      >
                        完成
                      </Button>
                    )}
                    {isDoneVisaStatus(visa.status) && (
                      <span className="text-xs px-2 py-1 rounded" style={{ background: '#F6FFED', color: '#00B42A' }}>
                        已完成
                      </span>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )})
          )}
        </TableBody>
      </Table>
    </div>
  );
}
