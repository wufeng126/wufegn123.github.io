'use client';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

interface CertificateImagePreviewDialogProps {
  previewUrl: string | null;
  previewName: string;
  onClose: () => void;
}

export function CertificateImagePreviewDialog({
  previewUrl,
  previewName,
  onClose,
}: CertificateImagePreviewDialogProps) {
  return (
    <Dialog open={!!previewUrl} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-[700px]">
        <DialogHeader>
          <DialogTitle style={{ color: 'var(--foreground)' }}>{previewName}</DialogTitle>
        </DialogHeader>
        {previewUrl && (
          <div className="flex items-center justify-center py-4">
            <img src={previewUrl} alt={previewName} className="max-w-full max-h-[60vh] object-contain rounded-lg" />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>关闭</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
