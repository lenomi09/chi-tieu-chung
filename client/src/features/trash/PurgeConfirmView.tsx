import { Trash2 } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ConfirmDetails } from '@/components/ui/confirm-details'
import { DialogSubView } from '@/components/ui/dialog-subview'

interface PurgeConfirmViewProps {
  /** Tiêu đề chính, ví dụ "Xoá vĩnh viễn?" hoặc "Xoá vĩnh viễn 3 mục?" */
  title: string
  /**
   * Chi tiết mục sắp xoá, cùng format với các modal xác nhận khác và theo thứ
   * tự cột của bảng tương ứng (khoản chi: Ngày · Mô tả · Người trả · Số tiền;
   * thanh toán: Ngày · Người trả · Người nhận · Số tiền). Xoá nhiều mục thì chỉ
   * có dòng "Số mục".
   */
  items: { label: string; value: React.ReactNode }[]
  /** Quay lại danh sách thùng rác (nút "←" ở hàng tiêu đề). */
  onBack: () => void
  /** Thực thi xoá vĩnh viễn; view tự lo trạng thái đang xử lý. */
  onConfirm: () => Promise<void>
}

// Màn xác nhận xoá vĩnh viễn — hiện NGAY TRONG cùng Dialog "Thùng rác" (thay
// cho danh sách), giống cách SettleDebtView/DebtDetailView hiện màn con: cùng 1
// Dialog, có nút "←" quay lại, không mở thêm lớp modal nào đè lên.
function PurgeConfirmView({ title, items, onBack, onConfirm }: PurgeConfirmViewProps) {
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
      setError(err instanceof Error ? err.message : 'Không xoá vĩnh viễn được')
    } finally {
      submittingRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogSubView
      title={title}
      backLabel="Quay lại thùng rác"
      onBack={onBack}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onBack} disabled={busy}>
            Huỷ
          </Button>
          <Button type="button" variant="destructive" loading={busy} onClick={handleConfirm}>
            {!busy && <Trash2 />}
            Xoá vĩnh viễn
          </Button>
        </>
      }
    >
      <ConfirmDetails items={items} />
      <p className="text-xs text-muted-foreground">Không thể hoàn tác.</p>
      {error && (
        <Alert variant="destructive" size="sm">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </DialogSubView>
  )
}

export { PurgeConfirmView }
