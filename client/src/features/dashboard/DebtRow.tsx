import { ArrowRight, CheckCircle2, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/format'
import type { Debt } from '@/lib/types'

interface DebtRowProps {
  debt: Debt
  fromName: string
  toName: string
  isAdmin: boolean
  /** Đã có 1 yêu cầu ghi nhận trả nợ (cùng người trả/nhận) đang chờ duyệt. */
  isPending: boolean
  /** Bấm vào dòng (không phải nút Đã trả) để xem khoản nợ này gồm những khoản chi nào. */
  onOpenDetail: () => void
  /** Bấm "Đã trả"/"Báo đã trả" — mở màn xác nhận riêng (SettleDebtView) trong
   * cùng Dialog, có nút "←" quay lại danh sách. */
  onRequestSettle: () => void
}

// Bấm vào dòng để xem chi tiết; nút "Đã trả" ghi nhận đã trả — KHÔNG có form
// nhập tay người trả/người nhận/số tiền, để tránh ghi nhầm: số tiền luôn
// đúng bằng đúng số nợ đang hiện tại thời điểm bấm.
function DebtRow({ debt, fromName, toName, isAdmin, isPending, onOpenDetail, onRequestSettle }: DebtRowProps) {
  return (
    <div
      className="flex cursor-pointer items-center justify-between gap-2 px-3.5 py-3 text-sm outline-none transition-colors hover:bg-accent/40 focus-visible:bg-accent/40"
      role="button"
      tabIndex={0}
      onClick={onOpenDetail}
      onKeyDown={(ev) => {
        if (ev.target !== ev.currentTarget) return
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault()
          onOpenDetail()
        }
      }}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="min-w-0 truncate font-medium">{fromName}</span>
        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 truncate font-medium">{toName}</span>
      </div>
      <div
        className="flex shrink-0 items-center justify-end gap-2"
        onClick={(ev) => ev.stopPropagation()}
      >
        <span className="font-semibold tabular-nums text-destructive">{formatCurrency(debt.amount)}</span>
        {/* Ô hành động chỉ có icon, cỡ tối thiểu (size-7 = 28px, cùng cỡ nút
            icon ở Lịch sử thanh toán). Cả 2 trạng thái dùng CÙNG 1 ô vuông nên
            số tiền thẳng hàng dọc giữa mọi dòng, không cần khung rộng cố định.
            Nhãn đầy đủ nằm ở aria-label + title (tooltip khi rê chuột). */}
        {isPending ? (
          <span
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-warning/30 bg-warning/10 text-warning"
            role="img"
            aria-label="Chờ duyệt"
            title="Chờ duyệt"
          >
            <Clock className="size-3.5 shrink-0" aria-hidden="true" />
          </span>
        ) : (
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="size-7"
            onClick={onRequestSettle}
            aria-label={isAdmin ? 'Đã trả' : 'Báo đã trả'}
            title={isAdmin ? 'Đã trả' : 'Báo đã trả'}
          >
            <CheckCircle2 className="size-3.5" />
          </Button>
        )}
      </div>
    </div>
  )
}

export { DebtRow }
