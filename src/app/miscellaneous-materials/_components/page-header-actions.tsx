'use client';
import { Button } from '@/components/ui/button';
import { Camera, Download, Mic, Plus, Upload } from 'lucide-react';
import type { AssistMode } from '../_lib/misc-shared';

interface PageHeaderActionsProps {
  onOpenAssist: (mode: AssistMode) => void;
  onOpenImport: () => void;
  onExport: () => void;
  onAdd: () => void;
}

export function PageHeaderActions({ onOpenAssist, onOpenImport, onExport, onAdd }: PageHeaderActionsProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight" style={{ color: 'var(--foreground)' }}>零星材料登记台账</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--color-text-3)' }}>登记采购发生、核对审核状态，已审核记录进入项目成本统计</p>
      </div>
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
        <Button
          variant="outline"
          onClick={() => onOpenAssist('image')}
          className="gap-2"
        >
          <Camera className="h-4 w-4" />
          拍照录入
        </Button>
        <Button
          variant="outline"
          onClick={() => onOpenAssist('voice')}
          className="gap-2"
        >
          <Mic className="h-4 w-4" />
          语音录入
        </Button>
        <Button
          variant="outline"
          onClick={onOpenImport}
          className="gap-2"
        >
          <Upload className="h-4 w-4" />
          批量导入
        </Button>
        <Button
          variant="outline"
          onClick={onExport}
          className="gap-2"
        >
          <Download className="h-4 w-4" />
          导出CSV
        </Button>
        <Button
          onClick={onAdd}
          className="gap-2"
          style={{ backgroundColor: 'var(--color-primary)' }}
        >
          <Plus className="h-4 w-4" />
          新增登记
        </Button>
      </div>
    </div>
  );
}
