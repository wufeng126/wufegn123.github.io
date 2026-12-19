'use client';

import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Pagination } from '../_lib/certificates-shared';

interface CertificatePaginationProps {
  pagination: Pagination;
  onPageChange: (page: number) => void;
}

export function CertificatePagination({ pagination, onPageChange }: CertificatePaginationProps) {
  if (pagination.totalPages <= 1) return null;

  return (
    <div className="grid gap-3 px-4 py-3 border-t sm:flex sm:items-center sm:justify-between" style={{ borderColor: 'var(--border)' }}>
      <div className="text-sm" style={{ color: 'var(--color-text-3)' }}>
        共 {pagination.total} 条记录，第 {pagination.page} / {pagination.totalPages} 页
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(pagination.page - 1)}
          disabled={pagination.page <= 1}
          className="gap-1 h-8"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          上一页
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(pagination.page + 1)}
          disabled={pagination.page >= pagination.totalPages}
          className="gap-1 h-8"
        >
          下一页
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}
