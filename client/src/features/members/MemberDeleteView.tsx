import { Trash2 } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ConfirmDetails } from '@/components/ui/confirm-details'
import { DialogSubView } from '@/components/ui/dialog-subview'
import type { Member } from '@/lib/types'

interface MemberDeleteViewProps {
  member: Member
  /** Quay lại danh sách quản lý (nút "←" ở hàng tiêu đề). */
  onBack: () => void
  /** Thực thi xoá; view tự lo trạng thái đang xử lý và hiện lỗi trả về. */
  onConfirm: () => Promise<void>
}

// Màn xác nhận xoá thành viên — hiện NGAY TRONG cùng Dialog "Quản lý" (thay
// cho danh sách), giống cách ResetDataView/PurgeConfirmView hiện màn con: cùng
// 1 Dialog, có nút "←" quay lại, không mở thêm lớp modal nào đè lên.
//
// Khác PurgeConfirmView ở chỗ lỗi phải HIỆN RA cho người dùng thấy: xoá thành
// viên đang có khoản chi/thanh toán liên quan sẽ bị server từ chối (400) kèm
// lời giải thích — trước đây lỗi này chỉ bị console.error nên người dùng bấm
// Xoá xong không hiểu vì sao thành viên vẫn còn.
function MemberDeleteView({ member, onBack, onConfirm }: MemberDeleteViewProps) {
  const [busy, setBusy] = React.useState(false)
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
      setError(err instanceof Error ? err.message : 'Không xoá được thành viên')
    } finally {
      submittingRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogSubView
      title="Xoá thành viên này?"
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
            Xoá
          </Button>
        </>
      }
    >
      {/* Cùng format với các modal xác nhận khác: danh sách nhãn — giá trị.
          Tên thành viên để ở đây (không nhét vào tiêu đề) để tiêu đề ngắn, không
          bị cắt khi tên dài. */}
      <ConfirmDetails items={[{ label: 'Thành viên', value: member.name }]} />
      <p className="text-xs text-muted-foreground">
        Không thể hoàn tác. Chỉ xoá được nếu thành viên chưa có khoản chi hoặc thanh toán liên quan.
      </p>
      {error && (
        <Alert variant="destructive" size="sm">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </DialogSubView>
  )
}

export { MemberDeleteView }
