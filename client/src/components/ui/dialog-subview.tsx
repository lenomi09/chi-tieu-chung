import { ArrowLeft } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'

interface DialogSubViewProps {
  /** Tiêu đề chính của màn con. */
  title: string
  /** Dòng phụ dưới tiêu đề (có thể bỏ trống). */
  subtitle?: string
  /** aria-label cho nút "←" — nói rõ quay về đâu ("Quay lại quản lý", ...). */
  backLabel: string
  onBack: () => void
  /** Đang xử lý: chặn nút quay lại để không rời màn giữa lúc gửi request. */
  busy?: boolean
  /** Hàng nút ở đáy (Huỷ + hành động). Bỏ trống thì màn không có đáy. */
  footer?: React.ReactNode
  children?: React.ReactNode
}

// Khung chung cho CÁC MÀN CON XÁC NHẬN có nút "←": xác nhận xoá thành viên,
// xoá toàn bộ dữ liệu, báo đã trả nợ, xoá vĩnh viễn. (Màn chi tiết khoản nợ
// cố ý KHÔNG dùng khung này — danh sách khoản chi của nó cần co giãn theo nội
// dung thay vì gò vào 1 chiều cao cố định.)
//
// Trước đây mỗi màn tự dựng header + khối màu + hàng nút riêng, nên mỗi màn
// một kiểu trang trí (vòng tròn icon 40px + khối nền màu) trong khi nội dung
// thật chỉ là 1-2 dòng chữ.
//
// Sau đó gom về 1 khung CÙNG chiều cao CỐ ĐỊNH (h-[min(21rem,68vh)]). Nhưng
// nội dung các màn chỉ 1-4 dòng, nên khung cố định 336px để lại khoảng trống
// rất lớn trên/dưới (đo được: màn xoá thành viên chỉ có 1 dòng dữ liệu mà thẻ
// cao 386px).
//
// Nay: chiều cao theo NỘI DUNG (không còn h cố định, không còn flex-1 +
// justify-center kéo giãn thân), chỉ chặn TRẦN max-h-[min(21rem,68vh)] để màn
// hình thấp không bị cắt đáy. Các màn vẫn cùng bề ngang, cùng bố cục
// header/thân/đáy, cùng khoảng cách — chỉ khác chiều cao đúng bằng nội dung.
function DialogSubView({ title, subtitle, backLabel, onBack, busy, footer, children }: DialogSubViewProps) {
  return (
    <div className="flex max-h-[min(21rem,68vh)] min-w-0 flex-col gap-3">
      {/* Hàng tiêu đề: nút "←" + tiêu đề/mô tả. pr-6 để chừa chỗ cho nút X của
          DialogContent (absolute ở góc phải trên). */}
      <div className="flex min-w-0 shrink-0 items-start gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-ml-1 -mt-0.5 size-8 shrink-0 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label={backLabel}
          onClick={onBack}
          disabled={busy}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate pr-6" title={title}>
            {title}
          </DialogTitle>
          {subtitle && (
            <DialogDescription className="min-w-0 truncate" title={subtitle}>
              {subtitle}
            </DialogDescription>
          )}
        </div>
      </div>

      {/* Thân: cao đúng bằng nội dung. min-h-0 để nếu nội dung dài hơn trần
          max-h thì tự co lại và cuộn thay vì đẩy khung cao thêm. */}
      <div className="flex min-h-0 flex-col gap-2.5 overflow-y-auto overscroll-contain">{children}</div>

      {footer && (
        <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>
      )}
    </div>
  )
}

export { DialogSubView }
