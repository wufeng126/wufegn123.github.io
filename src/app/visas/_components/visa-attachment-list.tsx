'use client';

import type { ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { FileText } from 'lucide-react';
import { ATTACHMENT_ACCEPT, formatFileSize, getFileColor } from '../_lib/visas-shared';
import type { Attachment } from '../_lib/visas-shared';

interface VisaAttachmentListProps {
  visaStatus: string;
  attachments: Attachment[];
  loadingAttachments: boolean;
  uploading: boolean;
  onFileSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onPreview: (att: Attachment) => void;
  onDownload: (att: Attachment) => void;
  onDeleteAttachment: (attachmentId: string) => void;
}

export function VisaAttachmentList({
  visaStatus,
  attachments,
  loadingAttachments,
  uploading,
  onFileSelect,
  onPreview,
  onDownload,
  onDeleteAttachment,
}: VisaAttachmentListProps) {
  return (
    <div className="border-t pt-4 mt-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-3">
        <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>
          附件列表 {attachments.length > 0 && `(${attachments.length})`}
        </p>
        {(visaStatus === '已提交' || visaStatus === '已驳回') ? (
          <div>
            <input
              type="file"
              id="visa-attachment-input"
              multiple
              accept={ATTACHMENT_ACCEPT}
              onChange={onFileSelect}
              className="hidden"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => document.getElementById('visa-attachment-input')?.click()}
              disabled={uploading}
            >
              {uploading ? '上传中...' : (visaStatus === '已提交' ? '+ 上传签字附件（替换）' : '+ 上传附件')}
            </Button>
          </div>
        ) : null}
      </div>

      {loadingAttachments ? (
        <div className="text-center py-4 text-sm" style={{ color: 'var(--color-text-3)' }}>加载附件...</div>
      ) : attachments.length === 0 ? (
        <div className="text-center py-6 text-sm" style={{ color: 'var(--color-text-3)', background: 'var(--color-muted)', borderRadius: '8px' }}>
          暂无附件，点击上方按钮上传
        </div>
      ) : (
        <div className="space-y-2 max-h-48 overflow-y-auto">
          {attachments.map((att) => (
            <div key={att.id} className="flex items-center justify-between p-2 rounded-lg" style={{ background: 'var(--color-muted)' }}>
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <FileText className="w-4 h-4 flex-shrink-0" style={{ color: getFileColor(att.file_type) }} />
                <span className="text-sm truncate" style={{ color: 'var(--color-text-2)' }}>{att.file_name}</span>
                <span className="text-xs flex-shrink-0" style={{ color: 'var(--color-text-3)' }}>{formatFileSize(att.file_size)}</span>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <Button variant="ghost" size="sm" onClick={() => onPreview(att)}>预览</Button>
                <Button variant="ghost" size="sm" onClick={() => onDownload(att)}>下载</Button>
                {(visaStatus === '已提交' || visaStatus === '已驳回') && (
                  <Button variant="ghost" size="sm" className="text-red-500" onClick={() => onDeleteAttachment(att.id)}>删除</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
