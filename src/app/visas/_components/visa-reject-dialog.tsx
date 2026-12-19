'use client';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import type { Visa } from '../_lib/visas-shared';

interface VisaRejectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visa: Visa | null;
  rejectReason: string;
  saving: boolean;
  onRejectReasonChange: (reason: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function VisaRejectDialog({
  open,
  onOpenChange,
  visa: currentVisa,
  rejectReason,
  saving,
  onRejectReasonChange,
  onCancel,
  onConfirm,
}: VisaRejectDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle style={{ color: 'var(--foreground)' }}>驳回签证</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="p-4 rounded-lg" style={{ background: '#FFF2F0' }}>
            <p className="text-sm mb-2" style={{ color: '#F53F3F' }}>签证信息</p>
            <p className="font-mono font-medium mb-1" style={{ color: 'var(--color-primary)' }}>{currentVisa?.visa_number}</p>
            <p className="text-sm" style={{ color: 'var(--color-text-2)' }}>{currentVisa?.visa_name}</p>
          </div>
          <div className="space-y-2">
            <Label className="required">驳回原因</Label>
            <Textarea
              value={rejectReason}
              onChange={(e) => onRejectReasonChange(e.target.value)}
              placeholder="请输入驳回原因，以便提交人修改后重新提交"
              rows={4}
            />
          </div>
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={onCancel}>取消</Button>
          <Button onClick={onConfirm} disabled={saving || !rejectReason.trim()} className="bg-red-500 hover:bg-red-600">
            {saving ? '驳回中...' : '确认驳回'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
