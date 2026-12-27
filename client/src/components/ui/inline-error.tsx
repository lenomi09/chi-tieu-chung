import { AlertCircle } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/utils'

interface InlineErrorProps {
  /** id để ô nhập trỏ tới bằng aria-describedby (bỏ trống khi không gắn với ô nào). */
  id?: string
  className?: string
  children: React.ReactNode
}

// Lỗi cỡ NHỎ, không khung nền: dùng ngay dưới 1 ô nhập (FormField, thêm/đổi
// tên thành viên) hoặc dưới 1 khối nhỏ (ảnh bill tải lỗi). Trước đây mỗi chỗ
// một kiểu — có chỗ có icon, có chỗ chỉ chữ đỏ trơn — nên gom về đây để mọi
// lỗi cấp ô luôn cùng icon, cùng cỡ chữ (12px), cùng khoảng cách.
function InlineError({ id, className, children }: InlineErrorProps) {
  return (
    <p id={id} role="alert" className={cn('flex items-start gap-1 text-xs text-destructive', className)}>
      <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}

export { InlineError }
