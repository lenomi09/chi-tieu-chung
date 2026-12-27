import * as React from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import type { Debt, Member, Settlement } from '@/lib/types'
import { withViewTransition } from '@/lib/view-transition'
import { DebtDetailView } from './DebtDetailView'
import { DebtRow } from './DebtRow'
import { SettleDebtView } from './SettleDebtView'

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
// tiếp vào 1 dòng nợ để xem chi tiết, hoặc bấm "Đã trả"/"Báo đã trả" để mở màn
// xác nhận — cả hai đều hiện NGAY TRONG cùng 1 Dialog này (đổi nội dung + nút
// "←" quay lại), KHÔNG mở thêm Dialog đè lên, để tránh 2 lớp nền tối chồng nhau.
function MemberDebtDialog({ member, debts, members, settlements, isAdmin, onOpenChange }: MemberDebtDialogProps) {
  const [detailDebt, setDetailDebt] = React.useState<Debt | null>(null)
  const [settleDebt, setSettleDebt] = React.useState<Debt | null>(null)

  // Dialog này được MỞ TỪ BÊN NGOÀI (bấm thẻ thành viên ở SummaryPanel), không
  // có DialogTrigger bên trong. Radix chỉ gọi onOpenChange khi có tương tác
  // (trigger/Escape/click nền), KHÔNG gọi khi prop `open` đổi từ false sang
  // true — nên reset-on-open trong handleOpenChange không bao giờ chạy. Hệ quả
  // đã đo: thoát màn con bằng Escape rồi mở lại vẫn thấy màn con
  // ("Ghi nhận đã trả nợ?").
  //
  // Sửa bằng cách chỉnh state ngay trong lúc render khi member đổi — đúng
  // pattern React khuyến nghị thay cho useEffect (không thêm vòng render thừa,
  // không có cảnh "hiện màn cũ 1 khung hình rồi mới reset").
  const memberId = member?.id ?? null
  const [prevMemberId, setPrevMemberId] = React.useState(memberId)
  if (memberId !== prevMemberId) {
    setPrevMemberId(memberId)
    setDetailDebt(null)
    setSettleDebt(null)
  }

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

  // Dialog mở từ bên ngoài nên onOpenChange CHỈ được gọi khi đóng (Escape /
  // bấm nền). Việc reset màn con đã làm ở khối reset-theo-member phía trên,
  // nên ở đây chỉ cần báo lên cha.
  const handleOpenChange = (open: boolean) => {
    onOpenChange(open)
  }

  const backToList = () => {
    withViewTransition(() => {
      setDetailDebt(null)
      setSettleDebt(null)
    })
  }

  return (
    <Dialog open={!!member} onOpenChange={handleOpenChange}>
      {/* Màn chi tiết 1 khoản nợ (DebtDetailView) tự quản vùng cuộn riêng cho
          danh sách khoản chi — tiêu đề "A nợ B" và ô khớp/lệch số nợ phải
          đứng yên — nên tắt cuộn thân dialog ở riêng màn đó. 2 màn còn lại
          (danh sách nợ, xác nhận đã trả) vẫn cuộn cả thân như trước.
          vt-body: đổi màn danh sách <-> chi tiết <-> xác nhận đã trả cross-fade. */}
      {/* hideClose ở màn xác nhận ghi nhận/báo đã trả nợ (đáy đã có "Huỷ");
          màn danh sách nợ và màn CHI TIẾT khoản nợ (chỉ để xem) vẫn giữ X. */}
      <DialogContent scrollBody={!detailDebt} className="vt-body" hideClose={!!settleDebt}>
        {member &&
          (detailDebt ? (
            <DebtDetailView debt={detailDebt} memberName={memberName} onBack={backToList} />
          ) : settleDebt ? (
            <SettleDebtView
              debt={settleDebt}
              fromName={memberName.get(settleDebt.fromId) ?? '?'}
              toName={memberName.get(settleDebt.toId) ?? '?'}
              isAdmin={isAdmin}
              onBack={backToList}
            />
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
                          onOpenDetail={() => withViewTransition(() => setDetailDebt(d))}
                          onRequestSettle={() => withViewTransition(() => setSettleDebt(d))}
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
                          onOpenDetail={() => withViewTransition(() => setDetailDebt(d))}
                          onRequestSettle={() => withViewTransition(() => setSettleDebt(d))}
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
