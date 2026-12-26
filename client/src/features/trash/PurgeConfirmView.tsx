import { ArrowLeft, Trash2 } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { formatCurrency } from '@/lib/format'

interface PurgeConfirmViewProps {
  /** Tiêu đề chính, ví dụ "Xoá vĩnh viễn?" hoặc "Xoá vĩnh viễn 3 mục?" */
  title: string
  /** Dòng mô tả ngắn: mô tả khoản chi, "A trả cho B", hoặc "N mục đã chọn". */
  subtitle: string
  /** Số tiền của 1 mục; bỏ trống khi xoá nhiều mục. */
  amount?: number
  /** Số mục đang bị xoá — dùng khi không có `amount`. */
  count: number
  /** Quay lại danh sách thùng rác (nút "←" ở hàng tiêu đề). */
  onBack: () => void
  /** Thực thi xoá vĩnh viễn; view tự lo trạng thái đang xử lý. */
  onConfirm: () => Promise<void>
}

// Màn xác nhận xoá vĩnh viễn — hiện NGAY TRONG cùng Dialog "Thùng rác" (thay
// cho danh sách), giống cách SettleDebtView/DebtDetailView hiện màn con: cùng 1
// Dialog, có nút "←" quay lại, không mở thêm lớp modal nào đè lên.
function PurgeConfirmView({ title, subtitle, amount, count, onBack, onConfirm }: PurgeConfirmViewProps) {
  const [busy, setBusy] = React.useState(false)
  // Chặn bấm xác nhận 2 lần liên tiếp (đồng bộ, trước khi React render lại).
  const submittingRef = React.useRef(false)

  const handleConfirm = async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setBusy(true)
    try {
      await onConfirm()
    } catch (err) {
      console.error(err)
    } finally {
      submittingRef.current = false
      setBusy(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Nút quay về nằm trong hàng tiêu đề — cùng bố cục với SettleDebtView. */}
      <div className="flex min-w-0 items-start gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-ml-1 -mt-0.5 size-8 shrink-0 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label="Quay lại thùng rác"
          onClick={onBack}
          disabled={busy}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate pr-6" title={title}>
            {title}
          </DialogTitle>
          <DialogDescription className="min-w-0 truncate" title={subtitle}>
            {subtitle}
          </DialogDescription>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-destructive/25 bg-destructive/[0.06] p-4">
        <span className="flex size-10 items-center justify-center rounded-full bg-destructive/10">
          <Trash2 className="size-5 text-destructive" aria-hidden="true" />
        </span>
        <p className="text-2xl font-semibold tabular-nums tracking-tight">
          {amount !== undefined ? formatCurrency(amount) : `${count} mục`}
        </p>
        <p className="text-xs text-muted-foreground">Không thể hoàn tác.</p>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onBack} disabled={busy}>
          Huỷ
        </Button>
        <Button type="button" variant="destructive" loading={busy} onClick={handleConfirm}>
          {!busy && <Trash2 />}
          Xoá vĩnh viễn
        </Button>
      </div>
    </div>
  )
}

export { PurgeConfirmView }
