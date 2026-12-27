import { ArrowLeft, Loader2 } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ErrorState } from '@/components/ui/error-state'
import { useAppState } from '@/context/AppStateContext'
import { api } from '@/lib/api'
import { formatCurrency, formatDate } from '@/lib/format'
import type { Debt, DebtExplain } from '@/lib/types'

interface DebtDetailViewProps {
  debt: Debt
  memberName: Map<string, string>
  /** Gọi khi bấm "Tải lại" sau khi phát hiện số nợ đã đổi — quay lại danh
   * sách để tránh hiển thị `debt` cũ (chụp lúc mở modal) đứng yên cạnh số
   * vừa tính lại mới hơn, gây rối. */
  onBack: () => void
}

// Mặc định chỉ hiện chừng này khoản, bấm "Xem thêm" mới mở hết — tránh modal
// dài lê thê ngay từ đầu khi 1 khoản nợ gồm rất nhiều khoản chi nhỏ lẻ.
// 5 khoản (không phải 8): modal gọn hơn, và chiều cao danh sách chốt đúng 5
// dòng nên bấm "Xem thêm" modal KHÔNG đổi kích thước.
const PREVIEW_COUNT = 5

// Nội dung "khoản nợ này gồm những khoản chi nào" — chỉ là nội dung, KHÔNG tự
// mở Dialog riêng (dùng lồng trong DialogContent đang mở sẵn của
// MemberDebtDialog, tránh 2 modal đè lên nhau).
function DebtDetailView({ debt, memberName, onBack }: DebtDetailViewProps) {
  const { refetch } = useAppState()
  const [explain, setExplain] = React.useState<DebtExplain | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [expanded, setExpanded] = React.useState(false)
  const [reloading, setReloading] = React.useState(false)
  // Tăng lên khi bấm "Thử lại" ở khung tải lỗi — chạy lại effect tải chi tiết.
  const [retryKey, setRetryKey] = React.useState(0)

  React.useEffect(() => {
    setExplain(null)
    setExpanded(false)
    let cancelled = false
    setLoading(true)
    api
      .explainDebt(debt.fromId, debt.toId)
      .then((data) => {
        if (!cancelled) setExplain(data)
      })
      .catch(() => {
        if (!cancelled) setExplain(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [debt.fromId, debt.toId, retryKey])

  // Tải lại state chung rồi quay về danh sách (thay vì cố cập nhật tại chỗ) —
  // `debt` truyền vào là 1 bản chụp lúc mở modal, tải lại xong nó vẫn đứng
  // yên với số cũ nếu ở lại màn chi tiết này, dễ gây rối hơn là giúp ích.
  const handleReload = async () => {
    setReloading(true)
    try {
      await refetch()
      onBack()
    } finally {
      setReloading(false)
    }
  }

  const fromName = memberName.get(debt.fromId) ?? '?'
  const toName = memberName.get(debt.toId) ?? '?'

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      {/* Nút quay về nằm trong hàng tiêu đề, KHÔNG chiếm chỗ của phần thân —
          nhờ vậy alert + danh sách khoản chi bên dưới trải hết bề ngang với lề
          trái/phải bằng nhau (trước đây nút nằm cạnh cả cột nội dung nên lề
          trái bị đẩy vào sâu hơn lề phải).
          Màn này CỐ Ý giữ bố cục riêng (không dùng DialogSubView): danh sách
          khoản chi dài cần co giãn theo nội dung, không gò vào 1 chiều cao cố
          định như các màn xác nhận. */}
      <div className="flex min-w-0 shrink-0 items-start gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-ml-1 -mt-0.5 size-8 shrink-0 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label="Quay lại danh sách nợ"
          onClick={onBack}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate pr-6" title={`${fromName} nợ ${toName}`}>
            {fromName} nợ {toName}
          </DialogTitle>
          <DialogDescription className="truncate tabular-nums" title={formatCurrency(debt.amount)}>
            {formatCurrency(debt.amount)}
          </DialogDescription>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        </div>
      ) : !explain ? (
        <ErrorState
          title="Không tải được chi tiết"
          description="Kiểm tra kết nối rồi thử lại."
          action={
            <Button type="button" size="sm" variant="outline" onClick={() => setRetryKey((k) => k + 1)}>
              Thử lại
            </Button>
          }
        />
      ) : (
        (() => {
          // Hiện khoản mới nhất lên đầu — dễ nhìn ra khoản chi gần đây nhất,
          // trong khi tính toán bên trong (explain.items) vẫn giữ đúng thứ tự
          // thời gian tăng dần cần thiết cho logic tất toán/nợ chồng chéo.
          const sortedItems = [...explain.items].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
          const visibleItems = expanded ? sortedItems : sortedItems.slice(0, PREVIEW_COUNT)
          const remaining = sortedItems.length - visibleItems.length
          // So khớp số nợ đang hiển thị (debt.amount, lấy từ danh sách lúc mở
          // modal) với số vừa TÍNH LẠI từ đầu (explain.amount) — 2 số này lẽ
          // ra phải luôn khớp vì cùng 1 công thức, chỉ lệch khi dữ liệu vừa
          // đổi (ai đó vừa thêm khoản chi/duyệt thanh toán) sau lúc danh sách
          // được tải mà modal chưa kịp cập nhật theo.
          const matches = Math.abs(explain.amount - debt.amount) <= 1
          return (
            <div className="flex min-h-0 flex-1 flex-col gap-2">
              {matches ? (
                <Alert variant="success" className="shrink-0">
                  <AlertTitle>Khớp đúng số nợ ({formatCurrency(debt.amount)})</AlertTitle>
                </Alert>
              ) : (
                <Alert variant="warning" className="shrink-0">
                  <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <AlertTitle>Số nợ vừa đổi thành {formatCurrency(explain.amount)}</AlertTitle>
                      <p className="text-xs opacity-90">Đang hiển thị: {formatCurrency(debt.amount)}</p>
                    </div>
                    <Button type="button" size="sm" variant="outline" loading={reloading} onClick={handleReload}>
                      Tải lại
                    </Button>
                  </div>
                </Alert>
              )}
              {/* Chỉ danh sách khoản chi cuộn — tiêu đề "A nợ B" và ô khớp/lệch
                  số nợ đứng yên phía trên (scrollBody={false} ở DialogContent
                  của MemberDebtDialog). Nút "Xem thêm" nằm ngoài vùng cuộn để
                  luôn bấm được mà không phải cuộn xuống đáy danh sách.
                  max-h chốt chiều cao bằng đúng 5 khoản xem trước (5 dòng ×
                  ~53px = 266px): bấm "Xem thêm" thì danh sách TỰ CUỘN bên trong
                  chứ modal KHÔNG cao thêm. Danh sách ngắn hơn 5 khoản vẫn co lại
                  bình thường vì đây là max-h, không phải h cố định. */}
              <div className="min-h-0 max-h-[266px] flex-1 divide-y overflow-y-auto overscroll-contain rounded-lg border border-border/70 text-sm">
                {visibleItems.map((item) => (
                  <div key={item.expenseId} className="flex items-start justify-between gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{item.description}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatDate(item.date)} · {memberName.get(item.ower) ?? '?'} chịu phần này
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5 pl-3">
                      <span className="font-semibold tabular-nums">{formatCurrency(item.amount)}</span>
                    </div>
                  </div>
                ))}
              </div>
              {/* Danh sách dài: "Xem thêm" mở hết, và khi đã mở hết thì đổi
                  thành "Thu gọn" để quay lại 8 khoản đầu. */}
              {expanded ? (
                <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={() => setExpanded(false)}>
                  Thu gọn
                </Button>
              ) : (
                remaining > 0 && (
                  <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={() => setExpanded(true)}>
                    Xem thêm {remaining} khoản
                  </Button>
                )
              )}
            </div>
          )
        })()
      )}
    </div>
  )
}

export { DebtDetailView }
