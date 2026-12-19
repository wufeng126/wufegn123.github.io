'use client';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import type { Visa } from '../_lib/visas-shared';

interface VisaReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visa: Visa | null;
  reviewComment: string;
  saving: boolean;
  onReviewCommentChange: (comment: string) => void;
  onReject: () => void;
  onApprove: () => void;
}

export function VisaReviewDialog({
  open,
  onOpenChange,
  visa: currentVisa,
  reviewComment,
  saving,
  onReviewCommentChange,
  onReject,
  onApprove,
}: VisaReviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle style={{ color: 'var(--foreground)' }}>
            {currentVisa?.status === '已签字' ? '确认甲方商务' : '确认工程部签字'}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="p-4 rounded-lg" style={{ background: 'var(--color-muted)' }}>
            <p className="text-sm mb-2" style={{ color: 'var(--color-text-3)' }}>签证信息</p>
            <p className="font-mono font-medium mb-1" style={{ color: 'var(--color-primary)' }}>{currentVisa?.visa_number}</p>
            <p className="text-sm" style={{ color: 'var(--color-text-2)' }}>{currentVisa?.visa_name}</p>
            <p className="text-lg font-medium mt-2" style={{ color: '#165DFF' }}>
              ¥{currentVisa ? parseFloat(currentVisa.visa_amount).toLocaleString('zh-CN', { minimumFractionDigits: 2 }) : '0.00'}
            </p>
          </div>
          {currentVisa?.status === '已提交' && (
            <div className="text-sm rounded-lg p-3" style={{ background: '#FFF7E8', color: '#FF7D00' }}>
              请确认已上传甲方工程部签字后的最新附件。该附件会替换原始附件，作为后续商务确认依据。
            </div>
          )}
          <div className="space-y-2">
            <Label>流转备注（可选）</Label>
            <Textarea
              value={reviewComment}
              onChange={(e) => onReviewCommentChange(e.target.value)}
              placeholder="输入本次办理说明"
              rows={3}
            />
          </div>
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={onReject} style={{ color: '#F53F3F', borderColor: '#F53F3F' }}>
            驳回
          </Button>
          <Button onClick={onApprove} disabled={saving} style={{ background: 'var(--color-primary-gradient)' }}>
            {saving ? '处理中...' : (currentVisa?.status === '已签字' ? '提交预算员确认' : '确认已签字')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
