import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface PaginationProps {
  page: number
  pageCount: number
  onPageChange: (page: number) => void
}

function Pagination({ page, pageCount, onPageChange }: PaginationProps) {
  if (pageCount <= 1) return null
  return (
    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3" aria-label="Điều hướng trang">
      {/* Mobile: chỉ còn mũi tên (chevron) — chữ "Trước"/"Sau" ẩn đi vì mũi tên
          trái/phải đã đủ rõ nghĩa và tiết kiệm chỗ trên màn hẹp. Nhãn đầy đủ
          vẫn nằm ở aria-label cho trình đọc màn hình. */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        aria-label="Trang trước"
      >
        <ChevronLeft />
        <span className="hidden sm:inline">Trước</span>
      </Button>
      <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium tabular-nums text-muted-foreground">
        Trang {page}/{pageCount}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
        aria-label="Trang sau"
      >
        <span className="hidden sm:inline">Sau</span>
        <ChevronRight />
      </Button>
    </div>
  )
}

export { Pagination }
