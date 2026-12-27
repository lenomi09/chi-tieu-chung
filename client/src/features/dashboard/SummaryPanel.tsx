import * as React from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { formatCurrency } from '@/lib/format'
import type { Debt, Member, MemberSummary, Settlement } from '@/lib/types'
import { cn } from '@/lib/utils'
import { MemberDebtDialog } from './MemberDebtDialog'

interface SummaryPanelProps {
  summary: MemberSummary[]
  debts: Debt[]
  members: Member[]
  settlements: Settlement[]
  isAdmin: boolean
}

function SummaryPanel({ summary, debts, members, settlements, isAdmin }: SummaryPanelProps) {
  const [selectedMember, setSelectedMember] = React.useState<Member | null>(null)

  if (summary.length === 0) {
    return <EmptyState title="Chưa có dữ liệu" description="Thêm thành viên và khoản chi để xem tổng kết." />
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {summary.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSelectedMember(members.find((m) => m.id === s.id) ?? null)}
            className="group flex min-w-0 flex-col gap-2 rounded-xl border border-border/80 bg-card p-4 text-left shadow-xs outline-none transition-[transform,box-shadow,background-color,border-color] duration-base ease-standard hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:hover:translate-y-0"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-medium">{s.name}</p>
              <p
                className={cn(
                  'shrink-0 text-base font-semibold tabular-nums tracking-tight',
                  s.balance > 0 ? 'text-success' : s.balance < 0 ? 'text-destructive' : 'text-muted-foreground'
                )}
              >
                {s.balance > 0 ? '+' : ''}
                {formatCurrency(s.balance)}
              </p>
            </div>
            <p className="text-xs tabular-nums text-muted-foreground">
              Đã trả {formatCurrency(s.totalPaid)} · Phải chịu {formatCurrency(s.totalOwed)}
            </p>
            <p
              className={cn(
                'w-fit rounded-full px-2 py-0.5 text-[11px] font-medium',
                s.balance > 0
                  ? 'bg-success/10 text-success'
                  : s.balance < 0
                    ? 'bg-destructive/10 text-destructive'
                    : 'bg-muted text-muted-foreground'
              )}
            >
              {s.balance > 0 ? 'được nhận lại' : s.balance < 0 ? 'còn phải trả' : 'đã cân bằng'}
            </p>
          </button>
        ))}
      </div>
      <MemberDebtDialog
        member={selectedMember}
        debts={debts}
        members={members}
        settlements={settlements}
        isAdmin={isAdmin}
        onOpenChange={(open) => !open && setSelectedMember(null)}
      />
    </>
  )
}

export { SummaryPanel }
