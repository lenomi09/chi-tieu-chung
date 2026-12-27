import * as React from 'react'
import { cn } from '@/lib/utils'

// Khung "mục" dùng chung cho các khối xếp dọc trong modal Quản lý (Thêm thành
// viên, Tổng quan nhóm, Khu vực nguy hiểm). Trước đây mỗi khối tự chọn khung
// riêng — khối không khung, card xám, card đỏ — nên 3 khối cạnh nhau trông như
// 3 hệ thống khác nhau: cùng padding/bo góc/viền giờ do component này quyết
// định, chỗ khác nhau chỉ còn MÀU (mức độ nguy hiểm), truyền qua className.
const Panel = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2.5',
        className
      )}
      {...props}
    />
  )
)
Panel.displayName = 'Panel'

export { Panel }
