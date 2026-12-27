import * as React from 'react'

interface ConfirmDetailsProps {
  /** Các dòng "nhãn — giá trị" hiển thị trong khung nền nhạt. */
  items: { label: string; value: React.ReactNode }[]
}

/**
 * Danh sách "nhãn — giá trị" cho mọi màn XÁC NHẬN (xoá khoản chi, xoá thanh
 * toán, báo đã trả nợ, xoá vĩnh viễn, xoá thành viên).
 *
 * Nhãn dùng class .eyebrow (11px, viết hoa, giãn chữ) để cùng thang phân cấp
 * với nhãn field và header bảng; giá trị 14px chữ thường, căn phải.
 */
function ConfirmDetails({ items }: ConfirmDetailsProps) {
  return (
    <dl className="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-muted/25 px-3 py-2.5">
      {items.map((item) => (
        <div key={item.label} className="flex items-baseline justify-between gap-3">
          <dt className="eyebrow shrink-0">{item.label}</dt>
          <dd className="min-w-0 truncate text-right text-sm">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export { ConfirmDetails }
