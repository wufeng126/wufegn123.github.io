'use client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Download, Loader2 } from 'lucide-react';
import { CATEGORY_OPTIONS } from '../_lib/misc-shared';

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  importFile: File | null;
  onFileChange: (file: File | null) => void;
  importResult: { success: number; failed: number; errors: string[] } | null;
  importing: boolean;
  onImport: () => void;
}

export function ImportDialog({
  open,
  onOpenChange,
  importFile,
  onFileChange,
  importResult,
  importing,
  onImport,
}: ImportDialogProps) {
  // 下载导入模板
  const downloadTemplate = async () => {
    const XLSX = await import('xlsx');
    const rows = [
      ['项目名称', '材料名称', '材料分类', '材料子类', '规格型号', '单位', '数量', '单价', '采购日期', '采购人', '备注'],
      ['XX项目', '铁丝', '五金电料', '钢丝·绳·网', '8#镀锌', '公斤', 10, 25, '2026-01-15', '张三', '示例行，导入前请删除'],
      ['XX项目', '劳保手套', '劳保安全', '防护服装', '棉纱加厚', '双', 50, 3.5, '2026-01-16', '李四', ''],
      ['XX项目', '扣件租赁费', '周转辅材', '周转其他', '十字扣件', '个', 100, 0.5, '2026-01-17', '赵六', ''],
      ['XX项目', 'PPR管', '', '', 'DN25', '米', 20, 8, '2026-01-16', '王五', '分类留空按材料名自动识别；也支持"一级/二级"合并写法，如：水暖管件/管材管件'],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    worksheet['!cols'] = [
      { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 8 },
      { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 40 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '零星材料导入');
    XLSX.writeFile(workbook, '零星材料导入模板.xlsx');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>批量导入零星材料</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label style={{ color: 'var(--foreground)' }}>选择Excel或CSV文件</Label>
            <Input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => onFileChange(e.target.files?.[0] || null)}
            />
            <p className="text-xs" style={{ color: 'var(--color-text-3)' }}>
              支持 .xlsx、.xls、.csv 格式，文件大小不超过 10MB
            </p>
          </div>
          
          <Button variant="outline" onClick={downloadTemplate} className="gap-2">
            <Download className="h-4 w-4" />
            下载导入模板
          </Button>
          
          <div className="p-3 rounded-lg" style={{ backgroundColor: 'var(--color-muted)' }}>
            <p className="text-sm font-medium mb-2" style={{ color: 'var(--foreground)' }}>Excel格式要求：</p>
            <ul className="text-xs space-y-1" style={{ color: 'var(--color-text-3)' }}>
              <li>• 第一行为表头，数据从第二行开始</li>
              <li>• 必填列：项目名称、材料名称、数量、单价</li>
              <li>• 可选列：材料分类、材料子类、规格型号、单位、采购日期、采购人、备注</li>
              <li>• 材料分类支持：{CATEGORY_OPTIONS.join('、')}；留空或无法识别时按材料名称自动归类（含子类）</li>
              <li>• 材料子类须属于所选一级分类，也支持在材料分类列直接写“一级/二级”组合（如：五金电料/紧固件）</li>
              <li>• 金额由系统按“数量 × 单价”自动计算，旧模板中的金额列会被忽略</li>
              <li>• 导入即计入成本统计（无需审核），可直接点击“下载导入模板”获取 Excel 模板</li>
              <li>• 采购日期格式：YYYY-MM-DD（如：2024-01-15）</li>
            </ul>
          </div>
          
          {importResult && (
            <div className={`p-3 rounded-lg ${importResult.failed > 0 ? 'bg-orange-50' : 'bg-green-50'}`}>
              <p className="text-sm font-medium" style={{ color: importResult.failed > 0 ? '#FF7D00' : '#00B42A' }}>
                导入完成：成功 {importResult.success} 条，失败 {importResult.failed} 条
              </p>
              {importResult.errors.length > 0 && (
                <div className="mt-2 max-h-48 overflow-y-auto text-xs space-y-1 pr-1" style={{ color: '#F53F3F' }}>
                  {importResult.errors.map((err, idx) => (
                    <p key={idx}>{err}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>关闭</Button>
          <Button onClick={onImport} disabled={importing || !importFile} style={{ backgroundColor: 'var(--color-primary)' }}>
            {importing ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                导入中...
              </>
            ) : '开始导入'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
