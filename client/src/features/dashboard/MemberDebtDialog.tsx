import { ArrowLeft } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import type { Debt, Member, Settlement } from '@/lib/types'
import { DebtDetailView } from './DebtDetailView'
import { DebtRow } from './DebtRow'

interface MemberDebtDialogProps {
  member: Member | null
  debts: Debt[]
  members: Member[]
  settlements: Settlement[]
  isAdmin: boolean
  onOpenChange: (open: boolean) => void
}

// Bấm vào 1 người trong "Tổng kết" để xem người đó đang nợ ai và ai đang nợ
// người đó — gộp thẳng vào đây thay vì tách riêng thành mục "Ai nợ ai". Bấm
// tiếp vào 1 dòng nợ để xem chi tiết — hiện NGAY TRONG cùng 1 Dialog này
// (đổi nội dung + nút "←" quay lại), KHÔNG mở thêm 1 Dialog đè lên, để tránh
// 2 lớp nền tối chồng nhau.
function MemberDebtDialog({ member, debts, members, settlements, isAdmin, onOpenChange }: MemberDebtDialogProps) {
  const [detailDebt, setDetailDebt] = React.useState<Debt | null>(null)
  const memberName = new Map(members.map((m) => [m.id, m.name]))
  const owedByMember = member ? debts.filter((d) => d.fromId === member.id) : []
  const owedToMember = member ? debts.filter((d) => d.toId === member.id) : []
  // Khoản nợ nào đã có sẵn 1 yêu cầu ghi nhận trả nợ đang chờ duyệt (cùng
  // người trả/người nhận) thì không cho bấm "Báo đã trả" nữa — nợ vẫn còn
  // hiện ở đây (chỉ thanh toán ĐÃ DUYỆT mới trừ vào số dư), nên nếu không
  // chặn, người dùng có thể bấm gửi thêm 1 yêu cầu trùng trong lúc chờ admin
  // duyệt yêu cầu trước.
  const isPending = (d: Debt) =>
    settlements.some((s) => s.status === 'pending' && s.fromId === d.fromId && s.toId === d.toId)

  const handleOpenChange = (open: boolean) => {
    if (!open) setDetailDebt(null)
    onOpenChange(open)
  }

  return (
    <Dialog open={!!member} onOpenChange={handleOpenChange}>
      <DialogContent>
        {member &&
          (detailDebt ? (
            <div className="flex min-w-0 items-start gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-ml-2 -mt-0.5 size-8 shrink-0 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Quay lại danh sách nợ"
                onClick={() => setDetailDebt(null)}
              >
                <ArrowLeft className="size-4" />
              </Button>
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <DebtDetailView debt={detailDebt} memberName={memberName} onBack={() => setDetailDebt(null)} />
              </div>
            </div>
          ) : (
            <>
              <DialogHeader className="min-w-0">
                <DialogTitle className="truncate" title={member.name}>{member.name}</DialogTitle>
                <DialogDescription className="min-w-0 truncate" title={`Các khoản nợ liên quan tới ${member.name}.`}>Các khoản nợ liên quan tới {member.name}.</DialogDescription>
              </DialogHeader>

              <div className="flex min-w-0 flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <p className="truncate text-xs font-medium text-muted-foreground">{member.name} còn nợ</p>
                  {owedByMember.length === 0 ? (
                    <EmptyState title={`${member.name} không nợ ai`} className="[&_p:first-of-type]:max-w-full [&_p:first-of-type]:truncate" />
                  ) : (
                    <div className="flex flex-col divide-y rounded-lg border border-border/70">
                      {owedByMember.map((d) => (
                        <DebtRow
                          key={`${d.fromId}-${d.toId}`}
                          debt={d}
                          fromName={memberName.get(d.fromId) ?? '?'}
                          toName={memberName.get(d.toId) ?? '?'}
                          isAdmin={isAdmin}
                          isPending={isPending(d)}
                          onOpenDetail={() => setDetailDebt(d)}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <p className="truncate text-xs font-medium text-muted-foreground">Nợ {member.name}</p>
                  {owedToMember.length === 0 ? (
                    <EmptyState title={`Không ai nợ ${member.name}`} className="[&_p:first-of-type]:max-w-full [&_p:first-of-type]:truncate" />
                  ) : (
                    <div className="flex flex-col divide-y rounded-lg border border-border/70">
                      {owedToMember.map((d) => (
                        <DebtRow
                          key={`${d.fromId}-${d.toId}`}
                          debt={d}
                          fromName={memberName.get(d.fromId) ?? '?'}
                          toName={memberName.get(d.toId) ?? '?'}
                          isAdmin={isAdmin}
                          isPending={isPending(d)}
                          onOpenDetail={() => setDetailDebt(d)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ))}
      </DialogContent>
    </Dialog>
  )
}

export { MemberDebtDialog }
