import { Loader2 } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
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
const PREVIEW_COUNT = 8

function SettlementDetailDialog({ settlement, memberName, isAdmin, onOpenChange }: SettlementDetailDialogProps) {
  const { mutate } = useAppState()
  const [explain, setExplain] = React.useState<SettlementExplain | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [fixing, setFixing] = React.useState(false)
  const [expanded, setExpanded] = React.useState(false)
  const settlementId = settlement?.id

  React.useEffect(() => {
    setExplain(null)
    setExpanded(false)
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
  }, [settlementId])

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
              <EmptyState title="Không tải được chi tiết" description="Thử mở lại sau." />
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-3 text-sm">
                {(() => {
                  const expected = explain.debtBeforeAToB > 0 ? explain.debtBeforeAToB : explain.debtBeforeBToA
                  const diff = explain.paidAmount - expected
                  const matches = Math.abs(diff) <= 1
                  const handleFix = async () => {
                    if (!settlementId) return
                    setFixing(true)
                    try {
                      await mutate(() => api.fixSettlementAmount(settlementId))
                      onOpenChange(false)
                    } catch (err) {
                      console.error(err)
                    } finally {
                      setFixing(false)
                    }
                  }
                  return matches ? (
                    <Alert variant="success" className="shrink-0">
                      <AlertTitle>Khớp đúng số nợ ({formatCurrency(expected)})</AlertTitle>
                    </Alert>
                  ) : (
                    <Alert variant="warning" className="shrink-0">
                      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <AlertTitle>
                            {diff > 0 ? `Trả dư ${formatCurrency(diff)}` : `Trả thiếu ${formatCurrency(-diff)}`}
                          </AlertTitle>
                          <p className="text-xs opacity-90">Nợ thực tế lúc đó: {formatCurrency(expected)}</p>
                        </div>
                        {isAdmin && (
                          <Button type="button" size="sm" variant="outline" loading={fixing} onClick={handleFix}>
                            Sửa đúng số tiền
                          </Button>
                        )}
                      </div>
                    </Alert>
                  )
                })()}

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
                        <div className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain rounded-lg border border-border/70 text-sm">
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
                        {remaining > 0 && (
                          <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={() => setExpanded(true)}>
                            Xem thêm {remaining} khoản
                          </Button>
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
