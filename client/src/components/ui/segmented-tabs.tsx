import * as React from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface SegmentedTabItem<T extends string> {
  value: T
  label: React.ReactNode
  /** Số đếm nhỏ sau nhãn; bỏ trống thì không hiện badge. */
  count?: number
}

interface SegmentedTabsProps<T extends string> {
  items: SegmentedTabItem<T>[]
  value: T
  onValueChange: (value: T) => void
  /** aria-label cho cả nhóm tab (vd "Loại dữ liệu", "Nội dung quản lý"). */
  label: string
  className?: string
}

// Nhóm tab dạng "viên thuốc" (segmented control) dùng chung: Thùng rác (Khoản
// chi / Thanh toán) và dialog Quản lý (Thành viên / Dữ liệu). Trước đây mỗi
// dialog tự dựng 1 khối `role="group"` + hàm tabButton riêng, nên sửa kiểu tab
// phải sửa 2 nơi và dễ lệch nhau.
//
// Khung: 1 viền ngoài, nền xám nhạt, các tab là Button ghost nằm trong; tab
// đang chọn nổi lên bằng nền card + bóng nhẹ (không dùng màu tím — tab là điều
// hướng, không phải hành động chính). Dùng aria-pressed (nút bật/tắt) thay vì
// role="tab" vì nội dung bên dưới không phải tabpanel có id liên kết.
function SegmentedTabs<T extends string>({ items, value, onValueChange, label, className }: SegmentedTabsProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex w-fit gap-1 rounded-lg border border-border/70 bg-muted/40 p-0.5', className)}
    >
      {items.map((item) => {
        const active = item.value === value
        return (
          <Button
            key={item.value}
            type="button"
            size="sm"
            variant="ghost"
            aria-pressed={active}
            onClick={() => onValueChange(item.value)}
            className={
              active
                ? 'bg-card font-medium text-foreground shadow-xs hover:bg-card'
                : 'text-muted-foreground hover:bg-accent'
            }
          >
            {item.label}
            {item.count !== undefined && (
              <span className="rounded-full bg-muted px-1.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                {item.count}
              </span>
            )}
          </Button>
        )
      })}
    </div>
  )
}

export { SegmentedTabs }
