import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface DangerZoneProps {
  /** Mở màn xác nhận xoá toàn bộ dữ liệu (hiện ngay trong Dialog "Quản lý"). */
  onRequestReset: () => void
}

// Hàng "xoá toàn bộ dữ liệu" ở CUỐI dialog Quản lý — cố ý LẶNG LẼ: chỉ 1 dòng
// chữ phụ + nút CHỮ đỏ, ngăn cách bằng đường kẻ mảnh, không khung nền hồng.
// Trước đây là băng cảnh báo đỏ (nền hồng + chữ đỏ + nút đỏ ĐẶC) nằm ngay
// dưới ô thêm thành viên: thao tác phá huỷ lại nổi bật nhất dialog, dễ bấm
// nhầm và làm nhẹ đi cảm giác "thêm thành viên là việc bình thường".
//
// Màu đỏ vẫn giữ ở chữ nút (đủ để nhận ra đây là thao tác phá huỷ), nhưng nút
// dạng ghost: chỉ tô đỏ nhạt khi rê chuột, không chiếm ưu thế thị giác. Mô tả
// ngắn nói rõ xoá gì / giữ gì ngay tại chỗ, để không phải mở màn xác nhận mới
// hiểu. Việc xác nhận và gọi API nằm ở ManageDialog (màn ResetDataView) để có
// nút "←" quay lại danh sách quản lý trong cùng Dialog, thay vì mở thêm 1 hộp
// confirm đè lên.
function DangerZone({ onRequestReset }: DangerZoneProps) {
  return (
    <div className="flex flex-col gap-2.5 border-t border-border/70 pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <div className="flex min-w-0 items-start gap-2">
        <Trash2 className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p className="min-w-0 text-xs text-muted-foreground">
          Xoá toàn bộ khoản chi và thanh toán. Danh sách thành viên vẫn được giữ lại.
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="shrink-0 self-start text-destructive hover:bg-destructive/10 hover:text-destructive sm:self-auto"
        onClick={onRequestReset}
        aria-label="Xoá toàn bộ dữ liệu"
      >
        Xoá toàn bộ dữ liệu
      </Button>
    </div>
  )
}

export { DangerZone }
