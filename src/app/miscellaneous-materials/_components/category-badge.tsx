'use client';
import { categoryStyle } from '../_lib/misc-shared';

export function CategoryBadge({ category, subcategory }: { category: string | null | undefined; subcategory?: string | null }) {
  const cat = category || '其他材料';
  const s = categoryStyle(cat);
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium"
      style={{ backgroundColor: s.bg, color: s.color }}
    >
      <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.dot }} />
      {cat}
      {subcategory && <span className="opacity-70">/{subcategory}</span>}
    </span>
  );
}
