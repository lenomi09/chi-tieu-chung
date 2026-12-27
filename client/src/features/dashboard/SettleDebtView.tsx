import * as React from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ConfirmDetails } from '@/components/ui/confirm-details'
import { DialogSubView } from '@/components/ui/dialog-subview'
import { useAppState } from '@/context/AppStateContext'
import { api, ApiError } from '@/lib/api'
import { formatCurrency, formatDate, todayIso } from '@/lib/format'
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
  // Lỗi hiện NGAY trong màn con (cùng khung với MemberDeleteView) — trước đây
  // chỉ console.error nên bấm "Đồng ý" thất bại mà màn hình không phản ứng gì.
  const [error, setError] = React.useState<string | null>(null)
  // Chặn bấm xác nhận 2 lần liên tiếp (đồng bộ, trước khi React render lại) —
  // tránh tạo 2 yêu cầu ghi nhận trùng cho cùng 1 khoản nợ.
  const submittingRef = React.useRef(false)

  const handleConfirm = async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setBusy(true)
    setError(null)
    try {
      const payload = { date: todayIso(), fromId: debt.fromId, toId: debt.toId, amount: debt.amount }
      if (isAdmin) {
        await mutate(() => api.addSettlement(payload))
      } else {
        await mutate(() => api.addSettlementRequest(payload))
      }
      onBack()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không ghi nhận được thanh toán')
    } finally {
      submittingRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogSubView
      title={isAdmin ? 'Ghi nhận đã trả nợ?' : 'Báo đã trả nợ?'}
      backLabel="Quay lại danh sách nợ"
      onBack={onBack}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onBack} disabled={busy}>
            Huỷ
          </Button>
          <Button type="button" loading={busy} onClick={handleConfirm}>
            Đồng ý
          </Button>
        </>
      }
    >
      {/* Cùng format với các modal xác nhận khác: danh sách nhãn — giá trị,
          theo thứ tự của bảng thanh toán (Ngày · Người trả · Người nhận ·
          Số tiền) — trước đây chỉ có 1 con số to giữa màn, thiếu ngữ cảnh. */}
      <ConfirmDetails
        items={[
          { label: 'Ngày', value: formatDate(todayIso()) },
          { label: 'Người trả', value: fromName },
          { label: 'Người nhận', value: toName },
          { label: 'Số tiền', value: formatCurrency(debt.amount) },
        ]}
      />
      <p className="text-xs text-muted-foreground">
        {isAdmin
          ? 'Số dư sẽ được cập nhật ngay sau khi ghi nhận.'
          : 'Yêu cầu sẽ chờ admin duyệt trước khi tính vào số dư.'}
      </p>
      {error && (
        <Alert variant="destructive" size="sm">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </DialogSubView>
  )
}

export { SettleDebtView }
