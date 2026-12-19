'use client';

import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  Building2, User, RefreshCw, Eye, Pencil, Trash2, CreditCard, Paperclip, Image as ImageIcon,
} from 'lucide-react';
import type { Certificate } from '../_lib/certificates-shared';
import { getRemainingDays, getStatusStyle, getStatusText, isImageFile } from '../_lib/certificates-shared';

interface CertificateTableProps {
  loading: boolean;
  certificates: Certificate[];
  listThumbnailUrls: Record<string, string>;
  onView: (cert: Certificate) => void;
  onEdit: (cert: Certificate) => void;
  onDelete: (cert: Certificate) => void;
}

export function CertificateTable({
  loading,
  certificates,
  listThumbnailUrls,
  onView,
  onEdit,
  onDelete,
}: CertificateTableProps) {
  return (
    <div className="hidden table-sticky max-h-[68vh] overflow-auto md:block">
    <Table className="min-w-[920px]">
      <TableHeader>
        <TableRow style={{ background: 'var(--color-muted)' }}>
          <TableHead className="font-medium h-10" style={{ color: 'var(--color-text-3)' }}>证件名称</TableHead>
          <TableHead className="font-medium" style={{ color: 'var(--color-text-3)' }}>证件编号</TableHead>
          <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>归属类型</TableHead>
          <TableHead className="font-medium" style={{ color: 'var(--color-text-3)' }}>关联名称</TableHead>
          <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>发证日期</TableHead>
          <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>到期日期</TableHead>
          <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>状态</TableHead>
          <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>附件</TableHead>
          <TableHead className="font-medium text-center" style={{ color: 'var(--color-text-3)' }}>操作</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading ? (
          <TableRow>
            <TableCell colSpan={9} className="text-center py-12">
              <div className="flex items-center justify-center gap-2" style={{ color: 'var(--color-text-3)' }}>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>加载中...</span>
              </div>
            </TableCell>
          </TableRow>
        ) : certificates.length === 0 ? (
          <TableRow>
            <TableCell colSpan={9} className="text-center py-12">
              <div className="flex flex-col items-center gap-2" style={{ color: 'var(--color-text-3)' }}>
                <CreditCard className="w-10 h-10 opacity-30" />
                <span>暂无证件数据</span>
              </div>
            </TableCell>
          </TableRow>
        ) : (
          certificates.map((cert) => {
            const remainingDays = getRemainingDays(cert.expiry_date);
            return (
            <TableRow 
              key={cert.id} 
              className={`hover:bg-blue-50/50 transition-colors ${
                cert.status === 'expired' ? 'bg-red-50/30' : 
                cert.status === 'expiring' ? 'bg-amber-50/30' : ''
              }`}
            >
              <TableCell className="font-medium max-w-[150px] truncate py-3" style={{ color: 'var(--foreground)' }}>
                {cert.name}
              </TableCell>
              <TableCell className="font-mono text-sm py-3" style={{ color: 'var(--color-primary)' }}>
                {cert.certificate_number}
              </TableCell>
              <TableCell className="text-center py-3">
                <div className="flex items-center justify-center gap-1">
                  {cert.owner_type === 'company' ? (
                    <Building2 className="w-3.5 h-3.5" style={{ color: '#00B42A' }} />
                  ) : (
                    <User className="w-3.5 h-3.5" style={{ color: '#165DFF' }} />
                  )}
                  <span className="text-sm" style={{ color: 'var(--color-text-2)' }}>
                    {cert.owner_type === 'company' ? '公司' : '人员'}
                  </span>
                </div>
              </TableCell>
              <TableCell className="py-3">
                <span className="text-sm truncate max-w-[100px] block" style={{ color: 'var(--color-text-2)' }}>
                  {cert.owner_name}
                </span>
              </TableCell>
              <TableCell className="text-center text-sm py-3" style={{ color: 'var(--color-text-2)' }}>
                {cert.issue_date}
              </TableCell>
              <TableCell className="text-center text-sm py-3" style={{ color: 'var(--color-text-2)' }}>
                <div className="flex flex-col items-center">
                  <span>{cert.expiry_date}</span>
                  {cert.status !== 'normal' && (
                    <span className="text-xs mt-0.5" style={{ color: cert.status === 'expired' ? '#F53F3F' : '#FF7D00' }}>
                      {remainingDays < 0 ? `已过期${Math.abs(remainingDays)}天` : `剩余${remainingDays}天`}
                    </span>
                  )}
                </div>
              </TableCell>
              <TableCell className="text-center py-3">
                <Badge variant="outline" className={`${getStatusStyle(cert.status)} font-medium`}>
                  {getStatusText(cert.status)}
                </Badge>
              </TableCell>
              <TableCell className="text-center py-2">
                {(cert.attachments && cert.attachments.length > 0) ? (
                  <div className="flex items-center justify-center gap-1 cursor-pointer" onClick={() => onView(cert)}>
                    {cert.attachments.filter(att => isImageFile(att.name)).slice(0, 2).map((att) => (
                      <div key={att.key} className="relative w-8 h-8 rounded overflow-hidden border border-[var(--border)] bg-[var(--color-muted)] flex-shrink-0">
                        {listThumbnailUrls[att.key] ? (
                          <img src={listThumbnailUrls[att.key]} alt={att.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <ImageIcon className="w-3 h-3 text-[var(--color-text-3)]" />
                          </div>
                        )}
                      </div>
                    ))}
                    {cert.attachments.filter(att => isImageFile(att.name)).length === 0 && (
                      <Paperclip className="w-3.5 h-3.5" style={{ color: 'var(--color-primary)' }} />
                    )}
                    {cert.attachments.length > 2 && (
                      <span className="text-xs" style={{ color: 'var(--color-primary)' }}>+{cert.attachments.length - 2}</span>
                    )}
                    {cert.attachments.length <= 2 && cert.attachments.filter(att => isImageFile(att.name)).length === 0 && (
                      <span className="text-xs" style={{ color: 'var(--color-primary)' }}>{cert.attachments.length}</span>
                    )}
                  </div>
                ) : (
                  <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>-</span>
                )}
              </TableCell>
              <TableCell className="py-3">
                <div className="flex items-center justify-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onView(cert)}
                    className="h-7 w-7 p-0"
                    title="查看"
                  >
                    <Eye className="w-3.5 h-3.5" style={{ color: 'var(--color-primary)' }} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onEdit(cert)}
                    className="h-7 w-7 p-0"
                    title="编辑"
                  >
                    <Pencil className="w-3.5 h-3.5" style={{ color: '#FF7D00' }} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onDelete(cert)}
                    className="h-7 w-7 p-0"
                    title="删除"
                  >
                    <Trash2 className="w-3.5 h-3.5" style={{ color: '#F53F3F' }} />
                  </Button>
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
