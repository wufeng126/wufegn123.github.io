'use client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search } from 'lucide-react';
import { MISC_MATERIAL_SUBCATEGORY_MAP, type MiscMaterialCategory } from '@/lib/misc-material-categories';
import { CATEGORY_OPTIONS, type MaterialStatus } from '../_lib/misc-shared';

interface MaterialFiltersProps {
  projects: Array<{ id: number; name: string }>;
  selectedProjectId: string;
  onSelectedProjectIdChange: (value: string) => void;
  materialName: string;
  onMaterialNameChange: (value: string) => void;
  specification: string;
  onSpecificationChange: (value: string) => void;
  purchaser: string;
  onPurchaserChange: (value: string) => void;
  status: 'all' | MaterialStatus;
  onStatusChange: (value: 'all' | MaterialStatus) => void;
  selectedCategory: string;
  onCategoryChange: (value: string) => void;
  selectedSubcategory: string;
  onSubcategoryChange: (value: string) => void;
  startDate: string;
  onStartDateChange: (value: string) => void;
  endDate: string;
  onEndDateChange: (value: string) => void;
  onSearch: () => void;
  onReset: () => void;
}

export function MaterialFilters({
  projects,
  selectedProjectId,
  onSelectedProjectIdChange,
  materialName,
  onMaterialNameChange,
  specification,
  onSpecificationChange,
  purchaser,
  onPurchaserChange,
  status,
  onStatusChange,
  selectedCategory,
  onCategoryChange,
  selectedSubcategory,
  onSubcategoryChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  onSearch,
  onReset,
}: MaterialFiltersProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <div className="space-y-1.5">
            <Label style={{ color: 'var(--color-text-3)' }}>项目</Label>
            <Select value={selectedProjectId} onValueChange={onSelectedProjectIdChange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="全部项目" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部项目</SelectItem>
                {projects.map(project => (
                  <SelectItem key={project.id} value={project.id.toString()}>
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-1.5">
            <Label style={{ color: 'var(--color-text-3)' }}>材料名称</Label>
            <Input
              className="w-full"
              placeholder="搜索材料名称"
              value={materialName}
              onChange={(e) => onMaterialNameChange(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label style={{ color: 'var(--color-text-3)' }}>规格型号</Label>
            <Input
              className="w-full"
              placeholder="搜索规格型号"
              value={specification}
              onChange={(e) => onSpecificationChange(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label style={{ color: 'var(--color-text-3)' }}>采购人</Label>
            <Input
              className="w-full"
              placeholder="搜索采购人"
              value={purchaser}
              onChange={(e) => onPurchaserChange(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label style={{ color: 'var(--color-text-3)' }}>材料分类</Label>
            <Select
              value={selectedCategory}
              onValueChange={(v) => onCategoryChange(v)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="全部分类" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部分类</SelectItem>
                {CATEGORY_OPTIONS.map(cat => (
                  <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedCategory !== 'all' &&
            (MISC_MATERIAL_SUBCATEGORY_MAP[selectedCategory as MiscMaterialCategory]?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <Label style={{ color: 'var(--color-text-3)' }}>材料子类</Label>
              <Select value={selectedSubcategory} onValueChange={onSubcategoryChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="全部子类" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部子类</SelectItem>
                  {(MISC_MATERIAL_SUBCATEGORY_MAP[selectedCategory as MiscMaterialCategory] || []).map(sub => (
                    <SelectItem key={sub.code} value={sub.value}>{sub.code} {sub.value}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label style={{ color: 'var(--color-text-3)' }}>状态</Label>
            <Select value={status} onValueChange={(value) => onStatusChange(value as 'all' | MaterialStatus)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="全部状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value="draft">草稿</SelectItem>
                <SelectItem value="reviewed">已审核</SelectItem>
                <SelectItem value="voided">已作废</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-1.5">
            <Label style={{ color: 'var(--color-text-3)' }}>开始日期</Label>
            <Input
              type="date"
              className="w-full"
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
            />
          </div>
          
          <div className="space-y-1.5">
            <Label style={{ color: 'var(--color-text-3)' }}>结束日期</Label>
            <Input
              type="date"
              className="w-full"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            onClick={onSearch}
            className="gap-2"
            style={{ backgroundColor: 'var(--color-primary)' }}
          >
            <Search className="h-4 w-4" />
            查询
          </Button>
          <Button
            variant="outline"
            onClick={onReset}
          >
            重置
          </Button>
          <span className="text-xs" style={{ color: 'var(--color-text-3)' }}>
            统计金额仅包含已审核记录
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
