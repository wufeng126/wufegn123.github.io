'use client';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, Eye, Pencil, Trash2, CreditCard } from 'lucide-react';
import type { Certificate } from '../_lib/certificates-shared';
import { getRemainingDays, getStatusStyle, getStatusText } from '../_lib/certificates-shared';

interface CertificateMobileCardsProps {
  loading: boolean;
  certificates: Certificate[];
  onView: (cert: Certificate) => void;
  onEdit: (cert: Certificate) => void;
  onDelete: (cert: Certificate) => void;
}

export function CertificateMobileCards({
  loading,
  certificates,
  onView,
  onEdit,
  onDelete,
}: CertificateMobileCardsProps) {
  return (
    <div className="space-y-3 p-3 md:hidden">
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed py-8 text-sm" style={{ color: 'var(--color-text-3)' }}>
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>加载中...</span>
        </div>
      ) : certificates.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-8 text-sm" style={{ color: 'var(--color-text-3)' }}>
          <CreditCard className="h-10 w-10 opacity-30" />
          <span>暂无证件数据</span>
        </div>
      ) : (
        certificates.map((cert) => {
          const remainingDays = getRemainingDays(cert.expiry_date);
          return (
            <div
              key={cert.id}
              className={`rounded-xl border bg-white p-3 shadow-sm ${
                cert.status === 'expired' ? 'border-red-100 bg-red-50/30' :
                cert.status === 'expiring' ? 'border-amber-100 bg-amber-50/30' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-medium" style={{ color: 'var(--foreground)' }}>{cert.name}</div>
                  <div className="mt-1 truncate font-mono text-xs" style={{ color: 'var(--color-primary)' }}>{cert.certificate_number}</div>
                </div>
                <Badge variant="outline" className={`${getStatusStyle(cert.status)} shrink-0 font-medium`}>
                  {getStatusText(cert.status)}
                </Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-muted p-2">
                  <div style={{ color: 'var(--color-text-3)' }}>归属</div>
                  <div className="mt-1 truncate" style={{ color: 'var(--foreground)' }}>{cert.owner_name || '-'}</div>
                </div>
                <div className="rounded-lg bg-muted p-2">
                  <div style={{ color: 'var(--color-text-3)' }}>类型</div>
                  <div className="mt-1" style={{ color: 'var(--foreground)' }}>
                    {cert.owner_type === 'company' ? '公司' : '人员'}
                  </div>
                </div>
                <div className="rounded-lg bg-muted p-2">
                  <div style={{ color: 'var(--color-text-3)' }}>发证日期</div>
                  <div className="mt-1" style={{ color: 'var(--foreground)' }}>{cert.issue_date || '-'}</div>
                </div>
                <div className="rounded-lg bg-muted p-2">
                  <div style={{ color: 'var(--color-text-3)' }}>到期日期</div>
                  <div className="mt-1" style={{ color: cert.status === 'expired' ? '#F53F3F' : cert.status === 'expiring' ? '#FF7D00' : 'var(--foreground)' }}>
                    {cert.expiry_date || '-'}
                    {cert.status !== 'normal' && (
                      <span className="ml-1">
                        {remainingDays < 0 ? `过期${Math.abs(remainingDays)}天` : `剩${remainingDays}天`}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <Button variant="outline" size="sm" onClick={() => onView(cert)}>
                  <Eye className="mr-1 h-3.5 w-3.5" />
                  查看
                </Button>
                <Button variant="outline" size="sm" onClick={() => onEdit(cert)}>
                  <Pencil className="mr-1 h-3.5 w-3.5" />
                  编辑
                </Button>
                <Button variant="outline" size="sm" onClick={() => onDelete(cert)} className="text-red-600">
                  <Trash2 className="mr-1 h-3.5 w-3.5" />
                  删除
                </Button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
