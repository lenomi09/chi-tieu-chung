import type { LucideIcon } from 'lucide-react'
import { CloudOff } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/utils'

interface ErrorStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  /** Nút hành động (thường là "Thử lại"). */
  action?: React.ReactNode
  className?: string
}

// Màn FALLBACK khi tải dữ liệu thất bại — cặp đôi của EmptyState: cùng bố cục
// (vòng tròn icon 44px, tiêu đề 14px đậm, mô tả, nút hành động), chỉ khác tông
// màu (đỏ + viền liền thay vì xám + viền đứt) để người dùng phân biệt ngay
// "chưa có dữ liệu" với "tải lỗi".
//
// Dùng cho: màn tải dữ liệu toàn trang, thùng rác tải lỗi, chi tiết khoản
// nợ / thanh toán tải lỗi, màn chặn lỗi giao diện (ErrorBoundary).
function ErrorState({ icon: Icon = CloudOff, title, description, action, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-xl border border-destructive/25 bg-destructive/[0.05] px-6 py-10 text-center',
        className
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-destructive/10">
        <Icon className="size-5 text-destructive" aria-hidden="true" />
      </span>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export { ErrorState }
