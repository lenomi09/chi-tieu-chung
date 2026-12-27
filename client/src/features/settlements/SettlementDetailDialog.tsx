import { Loader2 } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ErrorState } from '@/components/ui/error-state'
import { useAppState } from '@/context/AppStateContext'
import { api } from '@/lib/api'
import { formatCurrency, formatDate } from '@/lib/format'
import type { Settlement, SettlementExplain } from '@/lib/types'

interface SettlementDetailDialogProps {
  settlement: Settlement | null
  memberName: Map<string, string>
  isAdmin: boolean
  onOpenChange: (open: boolean) => void
}

// Mặc định chỉ hiện chừng này khoản, bấm "Xem thêm" mới mở hết — tránh modal
// dài lê thê ngay từ đầu khi 1 lần trả nợ gồm rất nhiều khoản chi nhỏ lẻ.
// 5 khoản (không phải 8): modal gọn hơn, và chiều cao danh sách chốt đúng 5
// dòng nên bấm "Xem thêm" modal KHÔNG đổi kích thước.
const PREVIEW_COUNT = 5

function SettlementDetailDialog({ settlement, memberName, isAdmin, onOpenChange }: SettlementDetailDialogProps) {
  const { mutate } = useAppState()
  const [explain, setExplain] = React.useState<SettlementExplain | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [fixing, setFixing] = React.useState(false)
  const [expanded, setExpanded] = React.useState(false)
  // Lỗi khi sửa số tiền hiện trong dialog (banner đầu trang bị lớp phủ che).
  const [fixError, setFixError] = React.useState<string | null>(null)
  // Tăng lên khi bấm "Thử lại" ở khung tải lỗi — chạy lại effect tải chi tiết.
  const [retryKey, setRetryKey] = React.useState(0)
  const settlementId = settlement?.id

  React.useEffect(() => {
    setExplain(null)
    setExpanded(false)
    setFixError(null)
    if (!settlementId) return
    let cancelled = false
    setLoading(true)
    api
      .explainSettlement(settlementId)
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
  }, [settlementId, retryKey])

  const fromName = settlement ? (memberName.get(settlement.fromId) ?? '?') : ''
  const toName = settlement ? (memberName.get(settlement.toId) ?? '?') : ''

  return (
    <Dialog open={!!settlement} onOpenChange={onOpenChange}>
      <DialogContent scrollBody={false}>
        {settlement && (
          <>
            <DialogHeader className="min-w-0 shrink-0">
              <DialogTitle className="truncate pr-6" title={`${fromName} trả cho ${toName}`}>
                {fromName} trả cho {toName}
              </DialogTitle>
              <DialogDescription className="tabular-nums">
                {formatCurrency(settlement.amount)} · Ngày thanh toán {formatDate(settlement.date)}
              </DialogDescription>
            </DialogHeader>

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
              <div className="flex min-h-0 flex-1 flex-col gap-3 text-sm">
                {(() => {
                  const expected = explain.debtBeforeAToB > 0 ? explain.debtBeforeAToB : explain.debtBeforeBToA
                  const diff = explain.paidAmount - expected
                  const matches = Math.abs(diff) <= 1
                  const handleFix = async () => {
                    if (!settlementId) return
                    setFixing(true)
                    setFixError(null)
                    try {
                      await mutate(() => api.fixSettlementAmount(settlementId))
                      onOpenChange(false)
                    } catch (err) {
                      setFixError(err instanceof Error ? err.message : 'Không sửa được số tiền')
                    } finally {
                      setFixing(false)
                    }
                  }
                  return matches ? (
                    <Alert variant="success" className="shrink-0">
                      <AlertTitle>Khớp đúng số nợ ({formatCurrency(expected)})</AlertTitle>
                    </Alert>
                  ) : (
                    // Cảnh báo lệch chỉ 1 DÒNG: "Trả dư/thiếu X · Nợ: Y" + nút
                    // sửa bên phải. Trước đây chữ nằm 2 dòng (tiêu đề + dòng
                    // phụ) và trên mobile nút tụt xuống dưới thành 3 dòng, làm
                    // khối cảnh báo cao gấp ba. Nhãn hiện gọn ("Nợ:" thay vì
                    // "Nợ thực tế lúc đó:") để vừa đúng 1 dòng trong dialog
                    // max-w-lg mà vẫn đủ cả 2 số tiền; title giữ câu đầy đủ, chữ
                    // quá dài thì cắt "…" chứ không xuống dòng.
                    <Alert variant="warning" className="shrink-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <AlertTitle
                          className="min-w-0 flex-1 truncate"
                          title={`${diff > 0 ? `Trả dư ${formatCurrency(diff)}` : `Trả thiếu ${formatCurrency(-diff)}`} · Nợ thực tế lúc đó: ${formatCurrency(expected)}`}
                        >
                          {diff > 0 ? `Trả dư ${formatCurrency(diff)}` : `Trả thiếu ${formatCurrency(-diff)}`}
                          {/* Mobile: BỎ phần "· Nợ: …" — màn hẹp, chỉ giữ số
                              lệch là thông tin chính; số nợ thực tế vẫn có
                              trong title (rê chuột) và trong danh sách khoản
                              chi bên dưới. Từ sm trở lên mới hiện thêm. */}
                          <span className="hidden font-normal opacity-90 sm:inline">
                            {' '}
                            · Nợ: {formatCurrency(expected)}
                          </span>
                        </AlertTitle>
                        {isAdmin && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={fixing}
                            onClick={handleFix}
                            className="shrink-0"
                            aria-label="Sửa đúng số tiền"
                            title="Sửa đúng số tiền"
                          >
                            {/* Màn hẹp (<sm) chỉ hiện "Sửa": nhãn đầy đủ chiếm
                                ~65px, đẩy chữ cảnh báo bị cắt quá sớm. */}
                            Sửa<span className="hidden sm:inline"> đúng số tiền</span>
                          </Button>
                        )}
                      </div>
                    </Alert>
                  )
                })()}

                {fixError && (
                  <Alert variant="destructive" size="sm" className="shrink-0">
                    <AlertDescription>{fixError}</AlertDescription>
                  </Alert>
                )}

                {explain.items.length === 0 ? (
                  <p className="rounded-md border px-3 py-2 text-muted-foreground">
                    Số tiền trả lần này không ứng với khoản chi nào cả.
                  </p>
                ) : (
                  (() => {
                    // Hiện khoản mới nhất lên đầu — explain.items gốc vẫn giữ
                    // thứ tự tăng dần cần thiết cho logic tất toán bên trong.
                    const sortedItems = [...explain.items].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
                    const visibleItems = expanded ? sortedItems : sortedItems.slice(0, PREVIEW_COUNT)
                    const remaining = sortedItems.length - visibleItems.length
                    return (
                      // Chỉ danh sách khoản chi cuộn — tiêu đề "A trả cho B" và
                      // ô khớp/lệch số nợ đứng yên phía trên (scrollBody={false}
                      // ở DialogContent). Nút "Xem thêm" nằm ngoài vùng cuộn để
                      // luôn bấm được mà không phải cuộn xuống đáy danh sách.
                      <div className="flex min-h-0 flex-1 flex-col gap-2">
                        {/* max-h chốt chiều cao danh sách bằng đúng 5 khoản xem
                            trước (5 dòng × ~53px = 266px): bấm "Xem thêm" thì
                            danh sách TỰ CUỘN bên trong chứ modal KHÔNG cao thêm
                            (trước đây modal nhảy 663 -> 777px, rất khó chịu).
                            Danh sách ngắn hơn 5 khoản vẫn co lại bình thường vì
                            đây là max-h, không phải h cố định. */}
                        <div className="min-h-0 max-h-[266px] flex-1 divide-y overflow-y-auto overscroll-contain rounded-lg border border-border/70 text-sm">
                          {visibleItems.map((item) => (
                            <div key={item.expenseId} className="flex items-center justify-between gap-2 px-3 py-2">
                              <div className="min-w-0">
                                <p className="truncate">{item.description}</p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {formatDate(item.date)} · {memberName.get(item.ower) ?? '?'} chịu phần này
                                </p>
                              </div>
                              <span className="shrink-0 font-medium tabular-nums">{formatCurrency(item.amount)}</span>
                            </div>
                          ))}
                        </div>
                        {/* Danh sách dài: "Xem thêm" mở hết, và khi đã mở hết
                            thì đổi thành "Thu gọn" để quay lại 8 khoản đầu —
                            không có nút thu gọn thì người dùng phải đóng modal
                            mở lại mới thấy danh sách gọn. */}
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
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export { SettlementDetailDialog }
