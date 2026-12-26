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
import { useAppState } from '@/context/AppStateContext'
import { AddMemberForm } from '@/features/members/AddMemberForm'
import { MemberList } from '@/features/members/MemberList'
import { DangerZone } from './DangerZone'

// Gom danh sách thành viên (ai cũng xem được) + việc admin làm không thường
// xuyên (thêm/sửa/xoá thành viên, xoá dữ liệu) vào 1 dialog riêng, thay vì
// luôn chiếm chỗ trên trang chính.
function ManageDialog() {
  const { state } = useAppState()
  const [open, setOpen] = React.useState(false)

  if (!state) return null
  const isAdmin = state.isAdmin

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={isAdmin ? 'Quản lý' : 'Thành viên'}>
          {isAdmin ? <Settings /> : <Users />}
          <span className="hidden sm:inline">{isAdmin ? 'Quản lý' : 'Thành viên'}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isAdmin ? 'Quản lý' : 'Thành viên'}</DialogTitle>
          <DialogDescription>
            {isAdmin ? 'Thành viên và các thao tác quản trị khác.' : 'Danh sách thành viên trong nhóm.'}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-3">
            <MemberList members={state.members} isAdmin={isAdmin} />
            {isAdmin && <AddMemberForm />}
          </div>
          {isAdmin && (
            <div className="border-t border-border/60 pt-4">
              <DangerZone />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export { ManageDialog }
