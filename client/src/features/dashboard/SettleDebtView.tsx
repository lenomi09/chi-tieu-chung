import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useAppState } from '@/context/AppStateContext'
import { api } from '@/lib/api'
import { formatCurrency, todayIso } from '@/lib/format'
import type { Debt } from '@/lib/types'

interface SettleDebtViewProps {
  debt: Debt
  fromName: string
  toName: string
  isAdmin: boolean
  /** Quay lại danh sách nợ (nút "←" ở hàng tiêu đề). */
  onBack: () => void
}

// Màn xác nhận ghi nhận/báo đã trả nợ — hiện NGAY TRONG cùng Dialog "ai nợ ai"
// (thay cho dòng danh sách), giống cách DebtDetailView hiện chi tiết nợ: cùng
// 1 Dialog, có nút "←" quay lại danh sách, không mở thêm lớp modal nào đè lên.
// KHÔNG có ô nhập tay — số tiền luôn bằng đúng số nợ lúc bấm.
function SettleDebtView({ debt, fromName, toName, isAdmin, onBack }: SettleDebtViewProps) {
  const { mutate } = useAppState()
  const [busy, setBusy] = React.useState(false)
  // Chặn bấm xác nhận 2 lần liên tiếp (đồng bộ, trước khi React render lại) —
  // tránh tạo 2 yêu cầu ghi nhận trùng cho cùng 1 khoản nợ.
  const submittingRef = React.useRef(false)

  const handleConfirm = async () => {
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
      onBack()
    } catch (err) {
      console.error(err)
    } finally {
      submittingRef.current = false
      setBusy(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Nút quay về nằm trong hàng tiêu đề — cùng bố cục với DebtDetailView. */}
      <div className="flex min-w-0 items-start gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-ml-1 -mt-0.5 size-8 shrink-0 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label="Quay lại danh sách nợ"
          onClick={onBack}
          disabled={busy}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate pr-6" title={isAdmin ? 'Ghi nhận đã trả nợ?' : 'Báo đã trả nợ?'}>
            {isAdmin ? 'Ghi nhận đã trả nợ?' : 'Báo đã trả nợ?'}
          </DialogTitle>
          <DialogDescription className="min-w-0 truncate" title={`${fromName} trả cho ${toName}`}>
            {fromName} trả cho {toName}
          </DialogDescription>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border/70 bg-muted/25 p-4">
        <span className="flex size-10 items-center justify-center rounded-full bg-success/10">
          <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
        </span>
        <p className="text-2xl font-semibold tabular-nums tracking-tight">{formatCurrency(debt.amount)}</p>
        <p className="text-xs text-muted-foreground">
          {isAdmin
            ? 'Số dư sẽ được cập nhật ngay sau khi ghi nhận.'
            : 'Yêu cầu sẽ chờ admin duyệt trước khi tính vào số dư.'}
        </p>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onBack} disabled={busy}>
          Huỷ
        </Button>
        <Button type="button" loading={busy} onClick={handleConfirm}>
          Đồng ý
        </Button>
      </div>
    </div>
  )
}

export { SettleDebtView }
