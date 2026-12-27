import { Loader2 } from 'lucide-react'
import * as React from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { formatCurrency, formatDate } from '@/lib/format'
import type { Expense } from '@/lib/types'
import { ExpenseStatusBadge } from './ExpenseStatusBadge'
import { resolveShares } from './shareUtils'

interface ExpenseDetailDialogProps {
  expense: Expense | null
  memberName: Map<string, string>
  onOpenChange: (open: boolean) => void
  onViewReceipt: (src: string) => void
}

function ExpenseDetailDialog({ expense, memberName, onOpenChange, onViewReceipt }: ExpenseDetailDialogProps) {
  // Ảnh bill không kèm sẵn trong expense nữa (nặng — xem client/src/lib/types.ts)
  // nên tải riêng ở đây khi mở chi tiết 1 khoản chi có ảnh.
  const [receiptSrc, setReceiptSrc] = React.useState<string | null>(null)
  const expenseId = expense?.id
  const hasReceipt = expense?.hasReceipt ?? false

  React.useEffect(() => {
    setReceiptSrc(null)
    if (!expenseId || !hasReceipt) return
    let cancelled = false
    api.getExpenseReceipt(expenseId).then(({ receipt }) => {
      if (!cancelled) setReceiptSrc(receipt)
    })
    return () => {
      cancelled = true
    }
  }, [expenseId, hasReceipt])

  return (
    <Dialog open={!!expense} onOpenChange={onOpenChange}>
      <DialogContent scrollBody={false}>
        {expense && (
          <>
            <DialogHeader className="min-w-0 shrink-0">
              <div className="flex min-w-0 items-start gap-2 pr-6">
                <DialogTitle className="min-w-0 flex-1 truncate" title={expense.description}>{expense.description}</DialogTitle>
                <span className="shrink-0">
                  <ExpenseStatusBadge status={expense.status} />
                </span>
              </div>
              <DialogDescription>{formatDate(expense.date)}</DialogDescription>
            </DialogHeader>

            <div className="flex min-h-0 flex-1 flex-col gap-4 text-sm">
              <div className="grid shrink-0 grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Số tiền</p>
                  <p className="font-semibold tabular-nums">{formatCurrency(expense.amount)}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Người trả</p>
                  <p className="truncate font-medium">{memberName.get(expense.payerId) ?? '?'}</p>
                </div>
              </div>

              {/* Chỉ danh sách "Chia cho" cuộn — tiêu đề + số tiền/người trả
                  đứng yên phía trên (scrollBody={false} ở DialogContent). */}
              <div className="flex min-h-0 flex-1 flex-col gap-1.5">
                <p className="shrink-0 text-xs text-muted-foreground">Chia cho</p>
                <div className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain rounded-lg border border-border/70">
                  {resolveShares(expense).map(({ memberId, amount }) => (
                    <div key={memberId} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="min-w-0 truncate">{memberName.get(memberId) ?? '?'}</span>
                      <span className="shrink-0 font-medium tabular-nums">{formatCurrency(Math.round(amount))}</span>
                    </div>
                  ))}
                </div>
              </div>

              {expense.hasReceipt && (
                <div className="flex shrink-0 flex-col gap-1.5">
                  <p className="text-xs text-muted-foreground">Ảnh bill</p>
                  {receiptSrc ? (
                    <button
                      type="button"
                      onClick={() => onViewReceipt(receiptSrc)}
                      className="w-fit overflow-hidden rounded-md border border-input outline-none transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      {/* max-h co theo chiều cao màn hình để ảnh bill không
                          đẩy phần đứng yên vượt quá max-h-[85vh] của thẻ. */}
                      <img src={receiptSrc} alt="Ảnh bill — bấm để phóng to" className="block max-h-[min(12rem,28vh)] max-w-[200px] object-contain" />
                    </button>
                  ) : (
                    <div className="flex h-24 w-[200px] items-center justify-center rounded-md border border-input text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export { ExpenseDetailDialog }
