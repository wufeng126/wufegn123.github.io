'use client';

import type { ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { RefreshCw, Paperclip, X, Image as ImageIcon, Upload } from 'lucide-react';
import type { Attachment, CertificateFormState } from '../_lib/certificates-shared';
import { formatFileSize, isImageFile } from '../_lib/certificates-shared';
import { AttachmentFileIcon } from './attachment-file-icon';

interface CertificateFormDialogProps {
  mode: 'add' | 'edit';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: CertificateFormState;
  onFormChange: (form: CertificateFormState) => void;
  attachments: Attachment[];
  thumbnailUrls: Record<string, string>;
  uploadingFile: boolean;
  saving: boolean;
  onUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onDeleteAttachment: (attachmentKey: string) => void;
  onPreviewAttachment: (attachmentKey: string, fileName: string) => void;
  onCancel: () => void;
  onSave: () => void;
}

// 新增与编辑共享的证件表单对话框（mode 仅决定标题与非图片附件的可预览性）
export function CertificateFormDialog({
  mode,
  open,
  onOpenChange,
  form,
  onFormChange,
  attachments,
  thumbnailUrls,
  uploadingFile,
  saving,
  onUpload,
  onDeleteAttachment,
  onPreviewAttachment,
  onCancel,
  onSave,
}: CertificateFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle style={{ color: 'var(--foreground)' }}>{mode === 'add' ? '新增证件' : '编辑证件'}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="required">证件名称</Label>
              <Input
                value={form.name}
                onChange={(e) => onFormChange({ ...form, name: e.target.value })}
                placeholder="如：营业执照、安全员C证"
              />
            </div>
            <div className="space-y-2">
              <Label className="required">证件编号</Label>
              <Input
                value={form.certificateNumber}
                onChange={(e) => onFormChange({ ...form, certificateNumber: e.target.value })}
                placeholder="证件编号"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="required">归属类型</Label>
              <Select value={form.ownerType} onValueChange={(v) => onFormChange({ ...form, ownerType: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="选择归属类型" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="company">公司证件</SelectItem>
                  <SelectItem value="personnel">人员证件</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="required">关联名称</Label>
              <Input
                value={form.ownerName}
                onChange={(e) => onFormChange({ ...form, ownerName: e.target.value })}
                placeholder="公司名或人员姓名"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="required">发证日期</Label>
              <Input
                type="date"
                value={form.issueDate}
                onChange={(e) => onFormChange({ ...form, issueDate: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label className="required">到期日期</Label>
              <Input
                type="date"
                value={form.expiryDate}
                onChange={(e) => onFormChange({ ...form, expiryDate: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>备注说明</Label>
            <Textarea
              value={form.remark}
              onChange={(e) => onFormChange({ ...form, remark: e.target.value })}
              placeholder="输入备注信息"
              rows={3}
            />
          </div>
          {/* 附件上传区域 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>附件</Label>
              <label className="cursor-pointer">
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={onUpload}
                  disabled={uploadingFile}
                />
                <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md hover:bg-blue-50 transition-colors" style={{ color: 'var(--color-primary)' }}>
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingFile ? '上传中...' : '上传文件'}
                </span>
              </label>
            </div>
            {attachments.length > 0 ? (
              <div className="space-y-2">
                {/* 图片附件缩略图网格 */}
                {attachments.filter(att => isImageFile(att.name)).length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {attachments.filter(att => isImageFile(att.name)).map((att) => (
                      <div key={att.key} className="relative group rounded-lg overflow-hidden border border-[var(--border)] hover:border-blue-400 transition-colors">
                        {thumbnailUrls[att.key] ? (
                          <img
                            src={thumbnailUrls[att.key]}
                            alt={att.name}
                            className="w-full h-20 object-cover"
                          />
                        ) : (
                          <div className="w-full h-20 flex items-center justify-center bg-[var(--color-muted)]">
                            <ImageIcon className="w-6 h-6" style={{ color: 'var(--color-text-3)' }} />
                          </div>
                        )}
                        <button
                          className="absolute top-1 right-1 h-5 w-5 p-0 rounded-full bg-white/80 hover:bg-white shadow-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          aria-label="删除该附件"
                          onClick={() => onDeleteAttachment(att.key)}
                          type="button"
                        >
                          <X className="w-3 h-3" style={{ color: '#F53F3F' }} />
                        </button>
                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/40 to-transparent px-1 py-0.5">
                          <p className="text-[10px] text-white truncate">{att.name}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {/* 非图片附件列表 */}
                {attachments.filter(att => !isImageFile(att.name)).map((att) => (
                  mode === 'edit' ? (
                    <div key={att.key} className="flex items-center gap-2 p-2 rounded-md bg-[var(--color-muted)] group hover:bg-[var(--color-muted)] transition-colors">
                      <button
                        className="flex items-center gap-2 flex-1 min-w-0 text-left"
                        onClick={() => onPreviewAttachment(att.key, att.name)}
                        type="button"
                      >
                        <AttachmentFileIcon fileName={att.name} />
                        <span className="text-sm truncate hover:underline" style={{ color: 'var(--color-primary)' }}>{att.name}</span>
                      </button>
                      <span className="text-xs shrink-0" style={{ color: 'var(--color-text-3)' }}>{formatFileSize(att.size)}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                        aria-label="删除该附件"
                        onClick={() => onDeleteAttachment(att.key)}
                      >
                        <X className="w-3.5 h-3.5" style={{ color: '#F53F3F' }} />
                      </Button>
                    </div>
                  ) : (
                    <div key={att.key} className="flex items-center gap-2 p-2 rounded-md bg-[var(--color-muted)] group hover:bg-[var(--color-muted)] transition-colors">
                      <AttachmentFileIcon fileName={att.name} />
                      <span className="text-sm flex-1 truncate" style={{ color: 'var(--foreground)' }}>{att.name}</span>
                      <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>{formatFileSize(att.size)}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                        aria-label="删除该附件"
                        onClick={() => onDeleteAttachment(att.key)}
                      >
                        <X className="w-3.5 h-3.5" style={{ color: '#F53F3F' }} />
                      </Button>
                    </div>
                  )
                ))}
              </div>
            ) : (
              <div className="text-center py-4 rounded-md border border-dashed" style={{ borderColor: 'var(--border)', color: 'var(--color-text-3)' }}>
                <Paperclip className="w-6 h-6 mx-auto mb-1 opacity-40" />
                <p className="text-xs">暂无附件，点击上方按钮上传</p>
              </div>
            )}
          </div>
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={onCancel}>取消</Button>
          <Button onClick={onSave} disabled={saving} className="gap-1.5" style={{ background: 'var(--color-primary-gradient)' }}>
            {saving && <RefreshCw className="w-4 h-4 animate-spin" />}
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
