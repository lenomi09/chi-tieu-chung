import { Settings, Users } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { SegmentedTabs } from '@/components/ui/segmented-tabs'
import { useAppState } from '@/context/AppStateContext'
import { MemberDeleteView } from '@/features/members/MemberDeleteView'
import { MembersPanel } from '@/features/members/MembersPanel'
import { api } from '@/lib/api'
import type { Member } from '@/lib/types'
import { cn } from '@/lib/utils'
import { withViewTransition } from '@/lib/view-transition'
import { DangerZone } from './DangerZone'
import { GroupStats } from './GroupStats'
import { ResetDataView } from './ResetDataView'

type ManageTab = 'members' | 'data'

// Gom danh sách thành viên (ai cũng xem được) + việc admin làm không thường
// xuyên (thêm/sửa/xoá thành viên, xoá dữ liệu) vào 1 dialog riêng, thay vì
// luôn chiếm chỗ trên trang chính.
//
// Admin: 2 tab "Thành viên" (danh sách phẳng + hàng thêm nằm ngay trong danh
// sách) và "Dữ liệu" (Tổng quan nhóm + hàng xoá toàn bộ dữ liệu lặng lẽ) —
// tách thao tác thường ngày khỏi thao tác quản trị hiếm dùng, thay vì dồn hết
// vào 1 cột dọc. Khách (chỉ xem): chỉ danh sách, không tab.
//
// Xác nhận xoá dữ liệu và xoá thành viên hiện NGAY TRONG dialog này
// (ResetDataView / MemberDeleteView, đều có nút "←"), không mở thêm hộp
// confirm đè lên.
function ManageDialog() {
  const { state, mutate } = useAppState()
  const [open, setOpen] = React.useState(false)
  const [tab, setTab] = React.useState<ManageTab>('members')
  const [search, setSearch] = React.useState('')
  const [resetting, setResetting] = React.useState(false)
  const [deletingMember, setDeletingMember] = React.useState<Member | null>(null)

  if (!state) return null
  const isAdmin = state.isAdmin

  const handleOpenChange = (next: boolean) => {
    if (next) {
      // Reset Ở ĐÂY (khi mở), KHÔNG phải khi đóng. Nếu reset lúc đóng, nội dung
      // đổi ngay giữa lúc fade-out: đo được ở 14ms màn xác nhận "Xoá thành
      // viên?" đã bị thay bằng danh sách thành viên, trong khi dialog còn đang
      // đóng tới 221ms — người dùng thấy nháy. Giữ nguyên nội dung cho tới khi
      // animation đóng chạy xong, lần mở sau mới bắt đầu lại từ tab Thành viên.
      setResetting(false)
      setDeletingMember(null)
      setTab('members')
      setSearch('')
    }
    setOpen(next)
  }

  const handleReset = async () => {
    await mutate(() => api.reset())
    withViewTransition(() => setResetting(false))
  }

  const handleDeleteMember = async () => {
    if (!deletingMember) return
    await mutate(() => api.deleteMember(deletingMember.id))
    withViewTransition(() => setDeletingMember(null))
  }

  const switchTab = (next: ManageTab) => withViewTransition(() => setTab(next))

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={isAdmin ? 'Quản lý' : 'Thành viên'}>
          {isAdmin ? <Settings /> : <Users />}
          <span className="hidden sm:inline">{isAdmin ? 'Quản lý' : 'Thành viên'}</span>
        </Button>
      </DialogTrigger>
      {/* vt-body: đổi màn (tab <-> xác nhận xoá dữ liệu <-> xoá thành viên)
          cross-fade phần thân dialog thay vì đổi nội dung giật cục.
          Admin 1 cột nên dùng bề ngang MẶC ĐỊNH (max-w-lg) — TRÙNG đúng bề
          ngang màn con (DialogSubView cũng max-w-lg) nên mở màn xác nhận không
          giật bề ngang. Khách chỉ xem danh sách nên thu về max-w-md. */}
      {/* hideClose ở 2 màn con xác nhận (xoá dữ liệu / xoá thành viên): đáy
          đã có "Huỷ", thêm X nữa là lối thoát thứ hai cùng nghĩa. Màn danh
          sách vẫn giữ X vì đó là modal chỉ để xem/quản lý, không có nút Huỷ. */}
      <DialogContent
        className={cn('vt-body', !isAdmin && 'sm:max-w-md')}
        hideClose={resetting || !!deletingMember}
      >
        {resetting ? (
          <ResetDataView
            expenseCount={state.expenses.length}
            settlementCount={state.settlements.length}
            onBack={() => withViewTransition(() => setResetting(false))}
            onConfirm={handleReset}
          />
        ) : deletingMember ? (
          <MemberDeleteView
            member={deletingMember}
            onBack={() => withViewTransition(() => setDeletingMember(null))}
            onConfirm={handleDeleteMember}
          />
        ) : (
          <>
            <DialogHeader className="min-w-0">
              <DialogTitle>{isAdmin ? 'Quản lý' : 'Thành viên'}</DialogTitle>
              <DialogDescription className="min-w-0">
                {isAdmin ? (
                  'Thành viên và các thao tác quản trị khác.'
                ) : (
                  <>
                    <span className="tabular-nums">{state.members.length}</span> thành viên trong nhóm.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>

            {isAdmin ? (
              <div className="flex min-w-0 flex-col gap-3">
                <SegmentedTabs
                  label="Nội dung quản lý"
                  value={tab}
                  onValueChange={switchTab}
                  items={[
                    { value: 'members', label: 'Thành viên', count: state.members.length },
                    { value: 'data', label: 'Dữ liệu' },
                  ]}
                />
                {tab === 'members' ? (
                  <MembersPanel
                    members={state.members}
                    isAdmin
                    search={search}
                    onSearchChange={setSearch}
                    onRequestDelete={(m) => withViewTransition(() => setDeletingMember(m))}
                  />
                ) : (
                  <div className="flex min-w-0 flex-col gap-3">
                    <GroupStats state={state} />
                    <DangerZone onRequestReset={() => withViewTransition(() => setResetting(true))} />
                  </div>
                )}
              </div>
            ) : (
              <MembersPanel members={state.members} isAdmin={false} search={search} onSearchChange={setSearch} />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export { ManageDialog }
