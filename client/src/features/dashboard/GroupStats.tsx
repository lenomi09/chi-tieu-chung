import { formatCurrency } from '@/lib/format'
import { Panel } from '@/components/ui/panel'
import type { AppState } from '@/lib/types'
import { cn } from '@/lib/utils'

interface GroupStatsProps {
  state: AppState
  className?: string
}

// Tổng quan nhóm — nằm trong tab "Dữ liệu" của dialog Quản lý. Tab chỉ rộng
// ~464px nên luôn xếp DỌC (nhãn trái — giá trị phải), không còn dải ngang
// full-width như bố cục cũ.
//
// Chỉ đếm khoản ĐÃ DUYỆT cho phần tiền và số lượng (khoản bị từ chối không ảnh
// hưởng số dư), còn "Chờ duyệt" tách riêng vì đó là việc admin cần xử lý.
function GroupStats({ state, className }: GroupStatsProps) {
  const approvedExpenses = state.expenses.filter((e) => e.status === 'approved')
  const approvedSettlements = state.settlements.filter((s) => s.status === 'approved')
  const totalSpent = approvedExpenses.reduce((sum, e) => sum + e.amount, 0)
  const pending =
    state.expenses.filter((e) => e.status === 'pending').length +
    state.settlements.filter((s) => s.status === 'pending').length

  return (
    <Panel className={cn('gap-2', className)}>
      <p className="eyebrow shrink-0">Tổng quan nhóm</p>
      <dl className="flex flex-col gap-1.5 text-xs">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">Tổng chi tiêu</dt>
          <dd className="font-semibold tabular-nums">{formatCurrency(totalSpent)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">Đã duyệt</dt>
          <dd className="font-medium tabular-nums">
            {approvedExpenses.length} khoản chi · {approvedSettlements.length} thanh toán
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">Chờ duyệt</dt>
          <dd
            className={
              pending > 0 ? 'font-semibold tabular-nums text-warning' : 'font-medium tabular-nums text-muted-foreground'
            }
          >
            {pending > 0 ? `${pending} mục` : 'Không có'}
          </dd>
        </div>
      </dl>
    </Panel>
  )
}

export { GroupStats }
