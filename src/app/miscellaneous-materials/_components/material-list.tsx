'use client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Ban, CheckCircle2, ChevronLeft, ChevronRight, Loader2, Package, Pencil, Trash2,
} from 'lucide-react';
import {
  formatAmount, formatDate, statusMeta,
  type MaterialStatus, type MiscMaterial, type Pagination,
} from '../_lib/misc-shared';
import { CategoryBadge } from './category-badge';

interface MaterialListProps {
  materials: MiscMaterial[];
  loading: boolean;
  pagination: Pagination;
  statusUpdatingId: number | null;
  onPageChange: (page: number) => void;
  onStatusChange: (material: MiscMaterial, nextStatus: MaterialStatus) => void;
  onEdit: (material: MiscMaterial) => void;
  onDelete: (material: MiscMaterial) => void;
}

export function MaterialListCard({
  materials,
  loading,
  pagination,
  statusUpdatingId,
  onPageChange,
  onStatusChange,
  onEdit,
  onDelete,
}: MaterialListProps) {
  const renderStatusBadge = (material: MiscMaterial) => {
    const meta = statusMeta[material.status] || statusMeta.draft;
    return (
      <span
        className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium"
        style={{
          color: meta.color,
          backgroundColor: meta.background,
          borderColor: `${meta.color}55`,
        }}
      >
        {meta.label}
      </span>
    );
  };

  const renderMaterialActions = (material: MiscMaterial) => {
    const isUpdating = statusUpdatingId === material.id;

    return (
      <div className="flex flex-wrap items-center justify-end gap-1">
        {material.status === 'draft' && (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onStatusChange(material, 'reviewed')}
              disabled={isUpdating}
              className="h-8 px-2"
              title="审核"
              aria-label="审核"
            >
              {isUpdating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" style={{ color: '#008A39' }} />
              )}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onStatusChange(material, 'voided')}
              disabled={isUpdating}
              className="h-8 px-2"
              title="作废"
              aria-label="作废"
            >
              <Ban className="h-4 w-4" style={{ color: '#86909C' }} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onEdit(material)}
              className="h-8 px-2"
              title="编辑"
              aria-label="编辑"
            >
              <Pencil className="h-4 w-4" style={{ color: 'var(--color-primary)' }} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(material)}
              className="h-8 px-2"
              title="删除"
              aria-label="删除"
            >
              <Trash2 className="h-4 w-4" style={{ color: '#F53F3F' }} />
            </Button>
          </>
        )}

        {material.status === 'reviewed' && (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onEdit(material)}
              className="h-8 px-2"
              title="编辑"
              aria-label="编辑"
            >
              <Pencil className="h-4 w-4" style={{ color: 'var(--color-primary)' }} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onStatusChange(material, 'voided')}
              disabled={isUpdating}
              className="h-8 px-2"
              title="作废"
              aria-label="作废"
            >
              <Ban className="h-4 w-4" style={{ color: '#86909C' }} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(material)}
              className="h-8 px-2"
              title="删除"
              aria-label="删除"
            >
              <Trash2 className="h-4 w-4" style={{ color: '#F53F3F' }} />
            </Button>
          </>
        )}

        {material.status === 'voided' && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDelete(material)}
            className="h-8 px-2"
            title="删除"
            aria-label="删除"
          >
            <Trash2 className="h-4 w-4" style={{ color: '#F53F3F' }} />
          </Button>
        )}
      </div>
    );
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base" style={{ color: 'var(--foreground)' }}>
          材料明细
          <span className="ml-2 text-sm font-normal" style={{ color: 'var(--color-text-3)' }}>
            共 {pagination.total} 条
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="text-center" style={{ color: 'var(--color-text-3)' }}>加载中...</div>
          </div>
        ) : materials.length === 0 ? (
          <div className="flex items-center justify-center h-40">
            <div className="text-center" style={{ color: 'var(--color-text-3)' }}>
              <Package className="h-12 w-12 mx-auto mb-2 opacity-30" />
              <p>暂无材料记录</p>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {materials.map(material => (
                <div key={material.id} className="rounded-xl border bg-card p-3" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold" style={{ color: 'var(--foreground)' }}>{material.material_name}</p>
                        <CategoryBadge category={material.category} subcategory={material.subcategory} />
                      </div>
                      {material.specification && (
                        <p className="mt-1 truncate text-xs" style={{ color: 'var(--color-text-3)' }}>
                          {material.specification}
                        </p>
                      )}
                      <p className="mt-1 truncate text-xs" style={{ color: 'var(--color-text-3)' }}>{material.projects?.name || '-'}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {renderStatusBadge(material)}
                      <span className="text-sm font-semibold" style={{ color: '#FF7D00' }}>
                        ¥{formatAmount(material.total_price)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-[var(--color-muted)] px-2 py-1.5">
                      <span style={{ color: 'var(--color-text-3)' }}>数量</span>
                      <span className="ml-2 font-medium" style={{ color: 'var(--foreground)' }}>{material.quantity}{material.unit || ''}</span>
                    </div>
                    <div className="rounded-lg bg-[var(--color-muted)] px-2 py-1.5">
                      <span style={{ color: 'var(--color-text-3)' }}>单价</span>
                      <span className="ml-2 font-medium" style={{ color: 'var(--foreground)' }}>¥{formatAmount(material.unit_price)}</span>
                    </div>
                    <div className="rounded-lg bg-[var(--color-muted)] px-2 py-1.5">
                      <span style={{ color: 'var(--color-text-3)' }}>日期</span>
                      <span className="ml-2 font-medium" style={{ color: 'var(--foreground)' }}>{material.purchase_date}</span>
                    </div>
                    <div className="rounded-lg bg-[var(--color-muted)] px-2 py-1.5">
                      <span style={{ color: 'var(--color-text-3)' }}>采购人</span>
                      <span className="ml-2 font-medium" style={{ color: 'var(--foreground)' }}>{material.supplier || '-'}</span>
                    </div>
                  </div>
                  <div className="mt-3 border-t pt-2" style={{ borderColor: 'var(--border)' }}>
                    {renderMaterialActions(material)}
                  </div>
                </div>
              ))}
            </div>
            <div className="table-sticky hidden max-h-[68vh] overflow-auto md:block">
              <table className="w-full">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                    <th className="text-left py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>项目名称</th>
                    <th className="text-left py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>分类</th>
                    <th className="text-left py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>材料名称</th>
                    <th className="text-left py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>规格型号</th>
                    <th className="text-center py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>单位</th>
                    <th className="text-right py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>数量</th>
                    <th className="text-right py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>单价</th>
                    <th className="text-right py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>金额</th>
                    <th className="text-center py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>采购日期</th>
                    <th className="text-left py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>采购人</th>
                    <th className="text-center py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>状态</th>
                    <th className="text-center py-3 px-4 text-sm font-medium" style={{ color: 'var(--color-text-3)' }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {materials.map((material) => (
                    <tr key={material.id} className="border-b hover:bg-[var(--color-muted)]" style={{ borderColor: 'var(--border)' }}>
                      <td className="py-3 px-4">
                        <span className="text-sm" style={{ color: 'var(--foreground)' }}>
                          {material.projects?.name || '-'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <CategoryBadge category={material.category} subcategory={material.subcategory} />
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>
                          {material.material_name}
                        </span>
                      </td>
                      <td className="max-w-48 py-3 px-4">
                        <span className="block truncate text-sm" style={{ color: 'var(--color-text-3)' }} title={material.specification || undefined}>
                          {material.specification || '-'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>
                          {material.unit || '-'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="text-sm" style={{ color: 'var(--foreground)' }}>
                          {parseFloat(material.quantity).toLocaleString('zh-CN')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="text-sm" style={{ color: 'var(--foreground)' }}>
                          ¥{formatAmount(material.unit_price)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="text-sm font-medium" style={{ color: '#FF7D00' }}>
                          ¥{formatAmount(material.total_price)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>
                          {formatDate(material.purchase_date)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-sm" style={{ color: 'var(--color-text-3)' }}>
                          {material.supplier || '-'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {renderStatusBadge(material)}
                      </td>
                      <td className="py-3 px-4">
                        {renderMaterialActions(material)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            {/* 分页 */}
            {pagination.totalPages > 1 && (
              <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: 'var(--border)' }}>
                <div className="text-sm" style={{ color: 'var(--color-text-3)' }}>
                  第 {(pagination.page - 1) * pagination.pageSize + 1} - {Math.min(pagination.page * pagination.pageSize, pagination.total)} 条，共 {pagination.total} 条
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page === 1}
                    onClick={() => onPageChange(pagination.page - 1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-sm px-3" style={{ color: 'var(--color-text-3)' }}>
                    {pagination.page} / {pagination.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pagination.page === pagination.totalPages}
                    onClick={() => onPageChange(pagination.page + 1)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
