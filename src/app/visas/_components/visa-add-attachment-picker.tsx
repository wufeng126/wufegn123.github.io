'use client';

import type { ChangeEvent } from 'react';
import { Label } from '@/components/ui/label';
import { FileText } from 'lucide-react';
import { ATTACHMENT_ACCEPT } from '../_lib/visas-shared';

interface VisaAddAttachmentPickerProps {
  files: File[];
  onFileSelect: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemove: (index: number) => void;
}

export function VisaAddAttachmentPicker({ files, onFileSelect, onRemove }: VisaAddAttachmentPickerProps) {
  return (
    <div className="space-y-2">
      <Label>附件上传</Label>
      <div className="border-2 border-dashed border-[var(--border)] rounded-lg p-4">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <p className="text-sm text-[var(--color-text-3)] mb-2">支持图片、PDF、Word、Excel 格式，单个文件不超过 10MB</p>
            {files.length > 0 && (
              <div className="space-y-2">
                {files.map((file, index) => (
                  <div key={index} className="flex items-center gap-2 text-sm p-2 bg-[var(--color-muted)] rounded">
                    <FileText className="w-4 h-4 text-blue-500" />
                    <span className="flex-1 truncate">{file.name}</span>
                    <span className="text-[var(--color-text-3)]">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                    <button
                      onClick={() => onRemove(index)}
                      className="text-[var(--color-text-3)] hover:text-red-500"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <label className="cursor-pointer">
            <input
              type="file"
              multiple
              accept={ATTACHMENT_ACCEPT}
              onChange={onFileSelect}
              className="hidden"
            />
            <div className="ml-4 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: files.length > 0 ? '#EBF5FF' : 'var(--color-muted)', color: 'var(--color-primary)' }}>
              {files.length > 0 ? `已选 ${files.length} 个文件` : '选择文件'}
            </div>
          </label>
        </div>
      </div>
    </div>
  );
}
