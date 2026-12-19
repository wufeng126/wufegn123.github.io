'use client';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Building2, User, Eye, Paperclip, Image as ImageIcon } from 'lucide-react';
import type { Certificate } from '../_lib/certificates-shared';
import { formatFileSize, getRemainingDays, getStatusStyle, getStatusText, isImageFile } from '../_lib/certificates-shared';
import { AttachmentFileIcon } from './attachment-file-icon';

interface CertificateDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  certificate: Certificate | null;
  thumbnailUrls: Record<string, string>;
  onPreviewAttachment: (attachmentKey: string, fileName: string) => void;
  onEdit: () => void;
}

export function CertificateDetailDialog({
  open,
  onOpenChange,
  certificate,
  thumbnailUrls,
  onPreviewAttachment,
  onEdit,
}: CertificateDetailDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle style={{ color: 'var(--foreground)' }}>证件详情</DialogTitle>
        </DialogHeader>
        {certificate && (
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>证件名称</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{certificate.name}</p>
              </div>
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>证件编号</p>
                <p className="font-mono font-medium" style={{ color: 'var(--color-primary)' }}>{certificate.certificate_number}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>归属类型</p>
                <div className="flex items-center gap-1">
                  {certificate.owner_type === 'company' ? (
                    <Building2 className="w-4 h-4" style={{ color: '#00B42A' }} />
                  ) : (
                    <User className="w-4 h-4" style={{ color: '#165DFF' }} />
                  )}
                  <span style={{ color: 'var(--foreground)' }}>
                    {certificate.owner_type === 'company' ? '公司证件' : '人员证件'}
                  </span>
                </div>
              </div>
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>关联名称</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{certificate.owner_name}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>发证日期</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{certificate.issue_date}</p>
              </div>
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>到期日期</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{certificate.expiry_date}</p>
              </div>
            </div>
            <div>
              <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>状态</p>
              <Badge variant="outline" className={`${getStatusStyle(certificate.status)} font-medium`}>
                {getStatusText(certificate.status)}
              </Badge>
              {certificate.status !== 'normal' && (
                <span className="ml-2 text-sm" style={{ color: certificate.status === 'expired' ? '#F53F3F' : '#FF7D00' }}>
                  {getRemainingDays(certificate.expiry_date) < 0 
                    ? `已过期${Math.abs(getRemainingDays(certificate.expiry_date))}天` 
                    : `剩余${getRemainingDays(certificate.expiry_date)}天`}
                </span>
              )}
            </div>
            {certificate.remark && (
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>备注说明</p>
                <p style={{ color: 'var(--color-text-2)' }}>{certificate.remark}</p>
              </div>
            )}
            {/* 附件展示区域 */}
            <div>
              <div className="flex items-center gap-1 mb-2">
                <Paperclip className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>附件</p>
                {certificate.attachments && certificate.attachments.length > 0 && (
                  <span className="text-xs px-1.5 py-0.5 rounded-full bg-blue-50" style={{ color: 'var(--color-primary)' }}>
                    {certificate.attachments.length}
                  </span>
                )}
              </div>
              {certificate.attachments && certificate.attachments.length > 0 ? (
                <div className="space-y-2">
                  {/* 图片附件缩略图网格 */}
                  {certificate.attachments.filter((att) => isImageFile(att.name)).length > 0 && (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {certificate.attachments.filter((att) => isImageFile(att.name)).map((att) => (
                        <div
                          key={att.key}
                          className="relative group cursor-pointer rounded-lg overflow-hidden border border-[var(--border)] hover:border-blue-400 transition-colors"
                          onClick={() => onPreviewAttachment(att.key, att.name)}
                        >
                          {thumbnailUrls[att.key] ? (
                            <img
                              src={thumbnailUrls[att.key]}
                              alt={att.name}
                              className="w-full h-24 object-cover"
                            />
                          ) : (
                            <div className="w-full h-24 flex items-center justify-center bg-[var(--color-muted)]">
                              <ImageIcon className="w-8 h-8 animate-pulse" style={{ color: 'var(--color-text-3)' }} />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                            <Eye className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                          </div>
                          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/50 to-transparent px-1.5 py-1">
                            <p className="text-xs text-white truncate">{att.name}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* 非图片附件列表 */}
                  {certificate.attachments.filter((att) => !isImageFile(att.name)).map((att) => (
                    <div key={att.key} className="flex items-center gap-2 p-2 rounded-md bg-[var(--color-muted)] hover:bg-[var(--color-muted)] transition-colors">
                      <button
                        className="flex items-center gap-2 flex-1 min-w-0 text-left"
                        onClick={() => onPreviewAttachment(att.key, att.name)}
                        type="button"
                      >
                        <AttachmentFileIcon fileName={att.name} />
                        <span className="text-sm truncate hover:underline" style={{ color: 'var(--color-primary)' }}>{att.name}</span>
                      </button>
                      <span className="text-xs shrink-0" style={{ color: 'var(--color-text-3)' }}>{formatFileSize(att.size)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm" style={{ color: 'var(--color-text-3)' }}>暂无附件</p>
              )}
            </div>
          </div>
        )}
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>关闭</Button>
          <Button onClick={onEdit} style={{ background: 'var(--color-primary-gradient)' }}>
            编辑
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
