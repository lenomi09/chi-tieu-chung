import { Trash2 } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ConfirmDetails } from '@/components/ui/confirm-details'
import { DialogSubView } from '@/components/ui/dialog-subview'

interface ResetDataViewProps {
  /** Số khoản chi đang có (kể cả chờ duyệt) — hiện trong màn xác nhận. */
  expenseCount: number
  /** Số thanh toán đang có (kể cả chờ duyệt) — hiện trong màn xác nhận. */
  settlementCount: number
  /** Quay lại danh sách quản lý (nút "←" ở hàng tiêu đề). */
  onBack: () => void
  /** Thực thi xoá; view tự lo trạng thái đang xử lý. */
  onConfirm: () => Promise<void>
}

// Màn xác nhận "xoá toàn bộ dữ liệu" — hiện NGAY TRONG cùng Dialog "Quản lý"
// (thay cho danh sách), giống cách SettleDebtView/PurgeConfirmView hiện màn
// con: cùng 1 Dialog, có nút "←" quay lại, không mở thêm lớp modal nào đè lên
// (trước đây dùng hộp confirm chung nên thành 2 lớp nền tối chồng nhau).
function ResetDataView({ expenseCount, settlementCount, onBack, onConfirm }: ResetDataViewProps) {
  const [busy, setBusy] = React.useState(false)
  // Lỗi hiện ngay trong màn con — trước đây chỉ console.error.
  const [error, setError] = React.useState<string | null>(null)
  // Chặn bấm xác nhận 2 lần liên tiếp (đồng bộ, trước khi React render lại).
  const submittingRef = React.useRef(false)

  const handleConfirm = async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xoá được dữ liệu')
    } finally {
      submittingRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogSubView
      title="Xoá toàn bộ dữ liệu?"
      backLabel="Quay lại quản lý"
      onBack={onBack}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onBack} disabled={busy}>
            Huỷ
          </Button>
          <Button type="button" variant="destructive" loading={busy} onClick={handleConfirm}>
            {!busy && <Trash2 />}
            Xoá hết dữ liệu
          </Button>
        </>
      }
    >
      {/* Cùng format với các modal xác nhận khác: danh sách nhãn — giá trị.
          Kèm SỐ LƯỢNG từng loại để người dùng biết mình sắp xoá bao nhiêu mục,
          không phải chỉ đọc "toàn bộ" trừu tượng. */}
      <ConfirmDetails
        items={[
          { label: 'Khoản chi', value: <span className="tabular-nums">{expenseCount} khoản</span> },
          { label: 'Thanh toán', value: <span className="tabular-nums">{settlementCount} khoản</span> },
          { label: 'Giữ lại', value: 'Danh sách thành viên' },
        ]}
      />
      {/* Server xoá MỌI dòng (kể cả mục đã xoá mềm đang nằm trong thùng rác) —
          nói đúng phạm vi thay vì chỉ ghi "không thể hoàn tác". */}
      <p className="text-xs text-muted-foreground">
        Không thể hoàn tác. Cả mục trong thùng rác cũng bị xoá.
      </p>
      {error && (
        <Alert variant="destructive" size="sm">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </DialogSubView>
  )
}

export { ResetDataView }
