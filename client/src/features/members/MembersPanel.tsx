import { SearchX, Users } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Panel } from '@/components/ui/panel'
import { avatarLabels } from '@/lib/name'
import type { Member } from '@/lib/types'
import { cn } from '@/lib/utils'
import { AddMemberForm } from './AddMemberForm'
import { MemberList } from './MemberList'

/** Từ chừng này thành viên trở lên mới đáng hiện ô tìm kiếm. */
const SEARCH_MIN_MEMBERS = 8

interface MembersPanelProps {
  members: Member[]
  isAdmin: boolean
  search: string
  onSearchChange: (value: string) => void
  /** Bỏ trống ở chế độ chỉ xem (khách không có nút xoá). */
  onRequestDelete?: (member: Member) => void
}

// Khối danh sách thành viên của dialog "Quản lý": 1 Panel PHẲNG (nền card,
// đường kẻ giữa các hàng) gồm ô tìm kiếm ghim trên cùng, rồi hàng "Thêm thành
// viên" (admin), rồi các hàng thành viên — thay cho 3 khung rời trước đây
// (Panel danh sách + Panel tím thêm + hàng xoá dữ liệu). Nơi DUY NHẤT giữ logic
// lọc tên và tính nhãn avatar.
function MembersPanel({ members, isAdmin, search, onSearchChange, onRequestDelete }: MembersPanelProps) {
  const q = search.trim().toLowerCase()
  const filtered = q ? members.filter((m) => m.name.trim().toLowerCase().includes(q)) : members
  // Nhãn avatar tính trên TOÀN BỘ thành viên, không phải danh sách đã lọc — nếu
  // tính trên bản lọc, gõ tìm kiếm làm "HI"/"HO" co lại thành "H" giữa chừng.
  const labels = React.useMemo(() => avatarLabels(members.map((m) => m.name)), [members])
  const showSearch = members.length >= SEARCH_MIN_MEMBERS

  return (
    // bg-card đè nền xám nhạt mặc định của Panel (twMerge xử lý) để danh sách
    // phẳng trắng + divide-y, giống danh sách Thùng rác.
    <Panel className="min-h-0 min-w-0 gap-0 overflow-hidden bg-card p-0">
      {showSearch && (
        // Ô tìm GHIM ngoài vùng cuộn — cuộn danh sách dài vẫn luôn tìm được.
        <div role="search" className="shrink-0 border-b border-border/60 px-2.5 py-1.5">
          <Input
            className="h-8"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm thành viên..."
            aria-label="Tìm thành viên"
          />
        </div>
      )}

      {/* Hàng "Thêm thành viên" GHIM ngoài vùng cuộn, ngay dưới ô tìm: danh sách
          dài cuộn bên dưới còn ô nhập tên vẫn đứng yên — trước đây nó là hàng
          đầu tiên TRONG vùng cuộn nên cuộn xuống là biến mất. */}
      {isAdmin && (
        <div className="shrink-0 border-b border-border/60">
          <AddMemberForm />
        </div>
      )}

      {/* Danh sách dài thì tự cuộn trong khung này thay vì kéo thẻ modal cao mãi:
          15 thành viên là ~600px, đủ đẩy hàng xoá dữ liệu (tab Dữ liệu) ra khỏi
          vùng nhìn. Khi danh sách RỖNG (chưa có ai / không tìm thấy) thì bỏ trần
          chiều cao — không có gì để cuộn, và giữ trần thì khung rỗng bị cắt cụt
          giữa EmptyState. */}
      <div
        className={cn(
          'min-h-0 overscroll-contain',
          filtered.length > 0 &&
            'max-h-[min(34vh,20rem)] overflow-y-auto [@media(max-height:760px)]:max-h-[min(22vh,13rem)]'
        )}
      >
        <div className="divide-y divide-border/60">
          <MemberList members={filtered} labels={labels} isAdmin={isAdmin} onRequestDelete={onRequestDelete} />
        </div>

        {/* EmptyState nằm NGOÀI khối divide-y để không dính đường kẻ trên. Hai
            nguyên nhân rỗng khác nhau nên thông điệp khác nhau. */}
        {filtered.length === 0 &&
          (members.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Chưa có thành viên nào"
              description="Thêm thành viên đầu tiên để bắt đầu chia tiền."
              className="rounded-none border-0 bg-transparent px-4 py-8"
            />
          ) : (
            <EmptyState
              icon={SearchX}
              title="Không tìm thấy thành viên"
              description={`Không có ai khớp với "${search.trim()}"`}
              action={
                <Button type="button" size="sm" variant="outline" onClick={() => onSearchChange('')}>
                  Xoá tìm kiếm
                </Button>
              }
              className="rounded-none border-0 bg-transparent px-4 py-8"
            />
          ))}
      </div>
    </Panel>
  )
}

export { MembersPanel }
