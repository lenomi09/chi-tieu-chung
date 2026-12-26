import { ArrowRight, CheckCircle2 } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { useAppState } from '@/context/AppStateContext'
import { api } from '@/lib/api'
import { formatCurrency, todayIso } from '@/lib/format'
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
}

// Bấm vào dòng để xem chi tiết; nút "Đã trả" ghi nhận đã trả — KHÔNG có form
// nhập tay người trả/người nhận/số tiền, để tránh ghi nhầm: số tiền luôn
// đúng bằng đúng số nợ đang hiện tại thời điểm bấm.
//
// Xác nhận làm NGAY TRÊN DÒNG (kiểu Gmail/Linear/Notion) thay vì mở modal
// chồng lên modal "ai nợ ai": bấm "Báo đã trả" → khu thao tác đổi thành
// "Xác nhận? [Huỷ] [Đồng ý]", không có lớp phủ nào chen vào.
function DebtRow({ debt, fromName, toName, isAdmin, isPending, onOpenDetail }: DebtRowProps) {
  const { mutate } = useAppState()
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  // Chặn bấm xác nhận 2 lần liên tiếp (đồng bộ, trước khi React render lại) —
  // tránh tạo 2 yêu cầu ghi nhận trùng cho cùng 1 khoản nợ.
  const submittingRef = React.useRef(false)

  const handleSettle = async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setBusy(true)
    try {
      const payload = { date: todayIso(), fromId: debt.fromId, toId: debt.toId, amount: debt.amount }
      if (isAdmin) {
        await mutate(() => api.addSettlement(payload))
      } else {
        await mutate(() => api.addSettlementRequest(payload))
      }
      setConfirming(false)
    } catch (err) {
      console.error(err)
    } finally {
      submittingRef.current = false
      setBusy(false)
    }
  }

  const cancelConfirm = () => {
    if (busy) return
    setConfirming(false)
  }

  return (
    <div
      className="flex cursor-pointer items-center justify-between gap-2 px-3.5 py-3 text-sm outline-none transition-colors hover:bg-accent/40 focus-visible:bg-accent/40"
      role="button"
      tabIndex={0}
      onClick={() => {
        // Mở chi tiết thì bỏ trạng thái xác nhận đang dở, tránh quay lại thấy
        // dòng còn treo nút "Đồng ý" từ lần bấm trước.
        setConfirming(false)
        onOpenDetail()
      }}
      onKeyDown={(ev) => {
        if (ev.target !== ev.currentTarget) return
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault()
          setConfirming(false)
          onOpenDetail()
        }
        if (ev.key === 'Escape' && confirming) {
          ev.preventDefault()
          cancelConfirm()
        }
      }}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="min-w-0 truncate font-medium">{fromName}</span>
        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 truncate font-medium">{toName}</span>
      </div>
      <div
        className="flex shrink-0 flex-wrap items-center justify-end gap-x-2 gap-y-1"
        onClick={(ev) => ev.stopPropagation()}
      >
        <span className="font-semibold tabular-nums text-destructive">{formatCurrency(debt.amount)}</span>
        {isPending ? (
          <span className="rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-[11px] font-medium text-warning">
            Đang chờ duyệt
          </span>
        ) : confirming ? (
          <>
            <span className="text-xs text-muted-foreground">Xác nhận?</span>
            <Button type="button" size="sm" variant="ghost" onClick={cancelConfirm} disabled={busy}>
              Huỷ
            </Button>
            <Button type="button" size="sm" loading={busy} onClick={handleSettle}>
              Đồng ý
            </Button>
          </>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(true)}>
            <CheckCircle2 />
            {isAdmin ? 'Đã trả' : 'Báo đã trả'}
          </Button>
        )}
      </div>
    </div>
  )
}

export { DebtRow }
