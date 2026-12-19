'use client';

import type { ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { canEditVisa, getStatusStyle, getVisaStatusLabel, isDoneVisaStatus } from '../_lib/visas-shared';
import type { Attachment, Visa } from '../_lib/visas-shared';
import { VisaAttachmentList } from './visa-attachment-list';

interface VisaDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visa: Visa | null;
  attachments: Attachment[];
  loadingAttachments: boolean;
  uploading: boolean;
  onFileSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onPreview: (att: Attachment) => void;
  onDownload: (att: Attachment) => void;
  onDeleteAttachment: (attachmentId: string) => void;
  onEdit: (visa: Visa) => void;
  onReview: (visa: Visa) => void | Promise<void>;
  onSettle: (visa: Visa) => void | Promise<void>;
}

export function VisaDetailDialog({
  open,
  onOpenChange,
  visa: currentVisa,
  attachments,
  loadingAttachments,
  uploading,
  onFileSelect,
  onPreview,
  onDownload,
  onDeleteAttachment,
  onEdit,
  onReview,
  onSettle,
}: VisaDetailDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle style={{ color: 'var(--foreground)' }}>签证详情</DialogTitle>
        </DialogHeader>
        {currentVisa && (
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>签证编号</p>
                <p className="font-mono font-medium" style={{ color: 'var(--color-primary)' }}>{currentVisa.visa_number}</p>
              </div>
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>发生日期</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{currentVisa.occurrence_date}</p>
              </div>
            </div>
            <div>
              <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>签证名称/事由</p>
              <p className="font-medium" style={{ color: 'var(--foreground)' }}>{currentVisa.visa_name}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>关联项目</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{currentVisa.projects?.name || '-'}</p>
              </div>
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>办理状态</p>
                <Badge variant="outline" className={`${getStatusStyle(currentVisa.status)} font-medium`}>
                  {getVisaStatusLabel(currentVisa.status)}
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>发起预算员</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{currentVisa.budget_user_name || currentVisa.submitter_name || '-'}</p>
              </div>
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>项目经理</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{currentVisa.project_manager_name || '-'}</p>
              </div>
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>当前负责人</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{currentVisa.current_responsible_name || (isDoneVisaStatus(currentVisa.status) ? '-' : currentVisa.project_manager_name || '-')}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>工程量</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>
                  {currentVisa.visa_quantity ? `${currentVisa.visa_quantity} ${currentVisa.visa_unit || ''}` : '-'}
                </p>
              </div>
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>签证金额</p>
                <p className="font-medium" style={{ color: '#165DFF' }}>
                  ¥{parseFloat(currentVisa.visa_amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>办理人</p>
                <p className="font-medium" style={{ color: 'var(--foreground)' }}>{currentVisa.handler || '-'}</p>
              </div>
            </div>
            {currentVisa.remark && (
              <div>
                <p className="text-sm mb-1" style={{ color: 'var(--color-text-3)' }}>备注</p>
                <p style={{ color: 'var(--color-text-2)' }}>{currentVisa.remark}</p>
              </div>
            )}

            {/* 流转信息区域 */}
            {(currentVisa.submitted_at || currentVisa.reviewed_at || currentVisa.reject_reason || currentVisa.review_comment) && (
              <div className="border-t pt-4 mt-4">
                <p className="text-sm font-medium mb-3" style={{ color: 'var(--foreground)' }}>流转信息</p>
                <div className="space-y-3 p-3 rounded-lg" style={{ background: 'var(--color-muted)' }}>
                  {currentVisa.submitter_name && (
                    <div className="grid gap-1 text-sm sm:flex sm:items-center sm:gap-4">
                      <span style={{ color: 'var(--color-text-3)' }}>提交人：</span>
                      <span style={{ color: 'var(--foreground)' }}>{currentVisa.submitter_name}</span>
                      {currentVisa.submitted_at && (
                        <span style={{ color: 'var(--color-text-3)' }}>{new Date(currentVisa.submitted_at).toLocaleString('zh-CN')}</span>
                      )}
                    </div>
                  )}
                  {currentVisa.reviewer_name && (
                    <div className="grid gap-1 text-sm sm:flex sm:items-center sm:gap-4">
                      <span style={{ color: 'var(--color-text-3)' }}>最近办理人：</span>
                      <span style={{ color: 'var(--foreground)' }}>{currentVisa.reviewer_name}</span>
                      {currentVisa.reviewed_at && (
                        <span style={{ color: 'var(--color-text-3)' }}>{new Date(currentVisa.reviewed_at).toLocaleString('zh-CN')}</span>
                      )}
                    </div>
                  )}
                  {currentVisa.signed_at && (
                    <div className="text-sm">
                      <span style={{ color: 'var(--color-text-3)' }}>工程部签字：</span>
                      <span style={{ color: 'var(--foreground)' }}>{new Date(currentVisa.signed_at).toLocaleString('zh-CN')}</span>
                    </div>
                  )}
                  {currentVisa.business_confirmed_at && (
                    <div className="text-sm">
                      <span style={{ color: 'var(--color-text-3)' }}>商务确认：</span>
                      <span style={{ color: 'var(--foreground)' }}>{new Date(currentVisa.business_confirmed_at).toLocaleString('zh-CN')}</span>
                    </div>
                  )}
                  {currentVisa.completed_at && (
                    <div className="text-sm">
                      <span style={{ color: 'var(--color-text-3)' }}>预算员确认完成：</span>
                      <span style={{ color: 'var(--foreground)' }}>{new Date(currentVisa.completed_at).toLocaleString('zh-CN')}</span>
                    </div>
                  )}
                  {currentVisa.review_comment && (
                    <div className="text-sm">
                      <span style={{ color: 'var(--color-text-3)' }}>流转备注：</span>
                      <span style={{ color: 'var(--foreground)' }}>{currentVisa.review_comment}</span>
                    </div>
                  )}
                  {currentVisa.reject_reason && (
                    <div className="text-sm">
                      <span style={{ color: '#F53F3F' }}>驳回原因：</span>
                      <span style={{ color: '#F53F3F' }}>{currentVisa.reject_reason}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 附件管理区域 */}
            <VisaAttachmentList
              visaStatus={currentVisa.status}
              attachments={attachments}
              loadingAttachments={loadingAttachments}
              uploading={uploading}
              onFileSelect={onFileSelect}
              onPreview={onPreview}
              onDownload={onDownload}
              onDeleteAttachment={onDeleteAttachment}
            />
          </div>
        )}
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>关闭</Button>
          {currentVisa && canEditVisa(currentVisa.status) && (
            <>
              <Button variant="outline" onClick={() => { onOpenChange(false); onEdit(currentVisa); }}>
                编辑
              </Button>
            </>
          )}
          {(currentVisa?.status === '已提交' || currentVisa?.status === '已签字') && (
            <Button onClick={() => { onOpenChange(false); void onReview(currentVisa); }} style={{ background: 'var(--color-primary-gradient)' }}>
              {currentVisa.status === '已提交' ? '确认签字' : '商务确认'}
            </Button>
          )}
          {currentVisa?.status === '待预算员确认' && (
            <Button onClick={() => { onOpenChange(false); void onSettle(currentVisa); }} style={{ background: 'linear-gradient(135deg, #00B42A 0%, #23AF41 100%)' }}>
              确认完成
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
