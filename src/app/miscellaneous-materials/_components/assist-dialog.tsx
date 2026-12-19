'use client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Camera, Loader2, Mic, Sparkles } from 'lucide-react';
import type { AssistMode } from '../_lib/misc-shared';

interface AssistDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assistMode: AssistMode;
  onModeChange: (mode: AssistMode) => void;
  onAssistFileChange: (file: File | null) => void;
  assistText: string;
  onAssistTextChange: (text: string) => void;
  assistRawText: string;
  assistWarnings: string[];
  recognizing: boolean;
  listening: boolean;
  onStartVoiceInput: () => void;
  onRecognize: () => void;
}

export function AssistDialog({
  open,
  onOpenChange,
  assistMode,
  onModeChange,
  onAssistFileChange,
  assistText,
  onAssistTextChange,
  assistRawText,
  assistWarnings,
  recognizing,
  listening,
  onStartVoiceInput,
  onRecognize,
}: AssistDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" style={{ color: 'var(--color-primary)' }} />
            零星材料智能录入
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <Button variant={assistMode === 'image' ? 'default' : 'outline'} onClick={() => onModeChange('image')} className="gap-2">
              <Camera className="h-4 w-4" />拍照
            </Button>
            <Button variant={assistMode === 'voice' ? 'default' : 'outline'} onClick={() => onModeChange('voice')} className="gap-2">
              <Mic className="h-4 w-4" />语音
            </Button>
            <Button variant={assistMode === 'text' ? 'default' : 'outline'} onClick={() => onModeChange('text')} className="gap-2">
              <Sparkles className="h-4 w-4" />文字
            </Button>
          </div>

          {assistMode === 'image' && (
            <div className="space-y-2">
              <Label style={{ color: 'var(--foreground)' }}>拍照或上传材料票据</Label>
              <Input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => onAssistFileChange(e.target.files?.[0] || null)}
              />
              <p className="text-xs" style={{ color: 'var(--color-text-3)' }}>
                照片只用于文字识别，识别完成后不保存原始图片；保存前请人工核对项目、数量和单价。
              </p>
            </div>
          )}

          {assistMode === 'voice' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={onStartVoiceInput} disabled={listening} className="gap-2">
                  {listening ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
                  {listening ? '正在听写...' : '开始语音输入'}
                </Button>
                <Input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => onAssistFileChange(e.target.files?.[0] || null)}
                  className="max-w-xs"
                />
              </div>
              <p className="text-xs" style={{ color: 'var(--color-text-3)' }}>
                可直接说“某项目买水泥10袋，单价25元，采购人张三”。也可上传音频文件，音频只用于识别不保存。
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label style={{ color: 'var(--foreground)' }}>
              {assistMode === 'text' ? '材料描述' : '识别文字/补充说明'}
            </Label>
            <Textarea
              placeholder="例如：A项目采购水泥10袋，单价25元，采购人张三，7月14日"
              value={assistText}
              onChange={(e) => onAssistTextChange(e.target.value)}
              rows={4}
            />
          </div>

          {(assistWarnings.length > 0 || assistRawText) && (
            <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border)', backgroundColor: '#FAFBFF' }}>
              {assistWarnings.length > 0 && (
                <div className="space-y-1">
                  {assistWarnings.map((item, index) => (
                    <p key={index} className="text-xs" style={{ color: '#FF7D00' }}>{item}</p>
                  ))}
                </div>
              )}
              {assistRawText && (
                <div className="mt-3 max-h-28 overflow-auto whitespace-pre-wrap text-xs" style={{ color: 'var(--color-text-2)' }}>
                  {assistRawText}
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={onRecognize} disabled={recognizing} className="gap-2" style={{ backgroundColor: 'var(--color-primary)' }}>
            {recognizing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {recognizing ? '正在提炼...' : 'AI提炼为草稿'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
