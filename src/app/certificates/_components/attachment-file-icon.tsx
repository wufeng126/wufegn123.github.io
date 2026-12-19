'use client';

import { FileIcon, Image as ImageIcon } from 'lucide-react';
import { isImageFile } from '../_lib/certificates-shared';

interface AttachmentFileIconProps {
  fileName: string;
}

// 获取文件图标
export function AttachmentFileIcon({ fileName }: AttachmentFileIconProps) {
  if (isImageFile(fileName)) {
    return <ImageIcon className="w-4 h-4" style={{ color: 'var(--color-primary)' }} />;
  }
  return <FileIcon className="w-4 h-4" style={{ color: 'var(--color-text-3)' }} />;
}
