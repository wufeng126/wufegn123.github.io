'use client';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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

interface VisaMobileCardsProps {
  loading: boolean;
  visas: Visa[];
  onView: (visa: Visa) => void;
  onEdit: (visa: Visa) => void;
  onDelete: (visa: Visa) => void;
}

export function VisaMobileCards({ loading, visas, onView, onEdit, onDelete }: VisaMobileCardsProps) {
  return (
    <div className="space-y-3 p-3 md:hidden">
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-[#E5E6EB] bg-white py-10 text-sm" style={{ color: 'var(--color-text-3)' }}>
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>加载中...</span>
        </div>
      ) : visas.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-[#E5E6EB] bg-white py-12 text-sm" style={{ color: 'var(--color-text-3)' }}>
          <FileCheck className="w-10 h-10 opacity-30" />
          <span>暂无签证数据</span>
        </div>
      ) : (
        visas.map((visa) => {
          const riskWarning = getRiskWarning(visa);
          return (
            <article key={visa.id} className={`rounded-lg border bg-white p-3 ${riskWarning.type === 'overdue' ? 'border-red-200 bg-red-50/30' : riskWarning.type === 'warning' ? 'border-amber-200 bg-amber-50/30' : 'border-[#E5E6EB]'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs" style={{ color: 'var(--color-primary)' }}>{visa.visa_number}</p>
                  <h3 className="mt-1 line-clamp-2 text-sm font-semibold" style={{ color: 'var(--foreground)' }}>{visa.visa_name}</h3>
                  <div className="mt-2 flex items-center gap-1.5 text-xs" style={{ color: 'var(--color-text-2)' }}>
                    <Building2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-text-3)' }} />
                    <span className="truncate">{visa.projects?.name || '-'}</span>
                  </div>
                </div>
                <Badge variant="outline" className={`${getStatusStyle(visa.status)} shrink-0 font-medium`}>
                  {getVisaStatusLabel(visa.status)}
                </Badge>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-md bg-[#F7F8FA] p-2">
                  <div style={{ color: 'var(--color-text-3)' }}>发生日期</div>
                  <div className="mt-1 font-medium" style={{ color: 'var(--foreground)' }}>{visa.occurrence_date || '-'}</div>
                </div>
                <div className="rounded-md bg-[#F7F8FA] p-2">
                  <div style={{ color: 'var(--color-text-3)' }}>当前负责人</div>
                  <div className="mt-1 truncate font-medium" style={{ color: 'var(--foreground)' }}>
                    {visa.current_responsible_name || (isDoneVisaStatus(visa.status) ? '-' : visa.project_manager_name || visa.handler || '-')}
                  </div>
                </div>
                <div className="rounded-md bg-[#F7F8FA] p-2">
                  <div style={{ color: 'var(--color-text-3)' }}>工程量</div>
                  <div className="mt-1 font-medium" style={{ color: 'var(--foreground)' }}>
                    {visa.visa_quantity ? `${parseFloat(visa.visa_quantity).toLocaleString()} ${visa.visa_unit || ''}` : '-'}
                  </div>
                </div>
                <div className="rounded-md bg-[#F7F8FA] p-2">
                  <div style={{ color: 'var(--color-text-3)' }}>金额</div>
                  <div className="mt-1 font-semibold" style={{ color: '#165DFF' }}>
                    ¥{parseFloat(visa.visa_amount || '0').toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-md bg-[#F7F8FA] px-3 py-2 text-xs">
                <span style={{ color: 'var(--color-text-3)' }}>风险预警</span>
                {riskWarning.type === 'overdue' && (
                  <span className="inline-flex items-center gap-1 font-medium" style={{ color: '#F53F3F' }}>
                    <AlertCircle className="h-3.5 w-3.5" />
                    {riskWarning.text || '超期未推进'}
                  </span>
                )}
                {riskWarning.type === 'warning' && (
                  <span className="inline-flex items-center gap-1 font-medium" style={{ color: '#FF7D00' }}>
                    <Clock className="h-3.5 w-3.5" />
                    {riskWarning.text || '即将到期'}
                  </span>
                )}
                {riskWarning.type === 'normal' && (
                  <span className="inline-flex items-center gap-1 font-medium" style={{ color: '#00B42A' }}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    正常
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <Button variant="outline" size="sm" onClick={() => onView(visa)} className="h-9 gap-1">
                  <Eye className="h-3.5 w-3.5" />
                  查看
                </Button>
                {canEditVisa(visa.status) && (
                  <Button variant="outline" size="sm" onClick={() => onEdit(visa)} className="h-9 gap-1">
                    <Pencil className="h-3.5 w-3.5" />
                    编辑
                  </Button>
                )}
                {canDeleteVisa(visa.status) && (
                  <Button variant="outline" size="sm" onClick={() => onDelete(visa)} className="h-9 gap-1 text-red-500">
                    <Trash2 className="h-3.5 w-3.5" />
                    删除
                  </Button>
                )}
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
