'use client';
import type { Dispatch, SetStateAction } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Sparkles } from 'lucide-react';
import {
  MISC_MATERIAL_SUBCATEGORY_MAP,
  guessMiscCategory,
  isValidSubcategory,
  shouldSuggestLargeMachinery,
  type MiscMaterialCategory,
} from '@/lib/misc-material-categories';
import { CATEGORY_OPTIONS, formatAmount, type MiscMaterialForm } from '../_lib/misc-shared';

interface MaterialFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  projects: Array<{ id: number; name: string }>;
  form: MiscMaterialForm;
  setForm: Dispatch<SetStateAction<MiscMaterialForm>>;
  saving: boolean;
  aiClassifying: boolean;
  onAiClassify: () => void;
  onSave: () => void;
}

export function MaterialFormDialog({
  open,
  onOpenChange,
  title,
  projects,
  form,
  setForm,
  saving,
  aiClassifying,
  onAiClassify,
  onSave,
}: MaterialFormDialogProps) {
  // 表单当前生效分类（未手动选择时按名称智能识别）与可选子类
  const formEffectiveCategory = (form.category || guessMiscCategory(form.material_name).category) as MiscMaterialCategory;
  const formSubOptions = MISC_MATERIAL_SUBCATEGORY_MAP[formEffectiveCategory] || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label style={{ color: 'var(--foreground)' }}>项目 *</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="选择项目" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map(project => (
                    <SelectItem key={project.id} value={project.id.toString()}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label style={{ color: 'var(--foreground)' }}>材料名称 *</Label>
              <Input
                placeholder="请输入材料名称"
                value={form.material_name}
                onChange={(e) => {
                  const name = e.target.value;
                  // 未手动固定分类时随名称智能识别（两级）
                  const guessed = guessMiscCategory(name);
                  setForm(prev => ({
                    ...prev,
                    material_name: name,
                    category: prev.category || guessed.category,
                    subcategory: prev.category ? prev.subcategory : (guessed.subcategory || ''),
                  }));
                }}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex h-6 items-center justify-between">
                <Label style={{ color: 'var(--foreground)' }}>材料分类</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onAiClassify}
                  disabled={aiClassifying || !form.material_name.trim()}
                  className="h-6 gap-1 px-2 text-xs"
                  style={{ color: 'var(--color-primary)' }}
                >
                  {aiClassifying ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                  AI识别
                </Button>
              </div>
              <Select
                value={formEffectiveCategory}
                onValueChange={(v) => {
                  const cat = v as MiscMaterialCategory;
                  setForm(prev => ({
                    ...prev,
                    category: cat,
                    subcategory: prev.subcategory && isValidSubcategory(cat, prev.subcategory) ? prev.subcategory : '',
                  }));
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择分类" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORY_OPTIONS.map(cat => (
                    <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div className="flex h-6 items-center justify-between">
                <Label style={{ color: 'var(--foreground)' }}>材料子类</Label>
                {formSubOptions.length > 0 && (
                  <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>{formSubOptions.length} 项可选</span>
                )}
              </div>
              <Select
                value={
                  formSubOptions.length === 0
                    ? ''
                    : (form.subcategory && isValidSubcategory(formEffectiveCategory, form.subcategory) ? form.subcategory : '__none__')
                }
                onValueChange={(v) => setForm({ ...form, subcategory: v === '__none__' ? '' : v })}
                disabled={formSubOptions.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder={formSubOptions.length === 0 ? '该分类暂不细分子类' : '选择子类（可选）'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">未细分</SelectItem>
                  {formSubOptions.map(sub => (
                    <SelectItem key={sub.code} value={sub.value}>{sub.code} {sub.value}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-2">
              <Label style={{ color: 'var(--foreground)' }}>规格型号</Label>
              <Input
                placeholder="如：M16×80"
                value={form.specification}
                onChange={(e) => setForm({ ...form, specification: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label style={{ color: 'var(--foreground)' }}>单位</Label>
              <Input
                placeholder="如：个、米"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label style={{ color: 'var(--foreground)' }}>数量 *</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="数量"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label style={{ color: 'var(--foreground)' }}>单价 *</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="单价"
                value={form.unit_price}
                onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label style={{ color: 'var(--foreground)' }}>采购日期 *</Label>
              <Input
                type="date"
                value={form.purchase_date}
                onChange={(e) => setForm({ ...form, purchase_date: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label style={{ color: 'var(--foreground)' }}>采购人</Label>
              <Input
                placeholder="填写采购人"
                value={form.supplier}
                onChange={(e) => setForm({ ...form, supplier: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label style={{ color: 'var(--foreground)' }}>备注</Label>
            <Textarea
              placeholder="备注信息"
              value={form.remark}
              onChange={(e) => setForm({ ...form, remark: e.target.value })}
              rows={2}
            />
          </div>
          {form.quantity && form.unit_price && (
            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>金额合计：</span>
              <span className="text-lg font-bold" style={{ color: '#FF7D00' }}>
                ¥{formatAmount((parseFloat(form.quantity) || 0) * (parseFloat(form.unit_price) || 0))}
              </span>
            </div>
          )}
          <p className="text-xs" style={{ color: 'var(--color-text-3)' }}>
            金额由系统按“数量 × 单价”自动计算，保存后以系统计算结果为准。
          </p>
          {(() => {
            const amount = (parseFloat(form.quantity) || 0) * (parseFloat(form.unit_price) || 0);
            const cat = (form.category || guessMiscCategory(form.material_name).category) as MiscMaterialCategory;
            if (!shouldSuggestLargeMachinery(cat, amount)) return null;
            return (
              <p className="text-xs rounded-md px-2 py-1.5" style={{ backgroundColor: '#FFF7E8', color: '#D46B08' }}>
                提示：该笔金额较大（≥5000元），如为机械设备/台班费用，建议归入「大型机具」分类。
              </p>
            );
          })()}
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={onSave} disabled={saving} style={{ backgroundColor: 'var(--color-primary)' }}>
            {saving ? '保存中...' : '保存'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
