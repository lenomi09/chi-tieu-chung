import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Pencil, Trash2, X } from 'lucide-react'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { InlineError } from '@/components/ui/inline-error'
import { Input } from '@/components/ui/input'
import { InputGroup } from '@/components/ui/input-group'
import { useAppState } from '@/context/AppStateContext'
import { api, ApiError } from '@/lib/api'
import { nameInitial } from '@/lib/name'
import type { Member } from '@/lib/types'
import { type MemberNameFormValues, memberNameSchema } from './schema'

// Avatar tròn 28px — dùng cho MỌI hàng (trước đây chỉ chế độ khách mới có).
// Cùng kích thước với chip ở hàng "Thêm thành viên" để cột trái thẳng hàng.
const AVATAR_CLASS =
  'flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary tabular-nums'

function MemberRow({
  member,
  isAdmin,
  avatarLabel,
  onRequestDelete,
}: {
  member: Member
  isAdmin: boolean
  /** Nhãn avatar đã phân biệt được (xem avatarLabels: "H", "HI"/"HO" khi trùng chữ cái đầu). */
  avatarLabel: string
  /** Mở màn xác nhận xoá NGAY TRONG Dialog "Quản lý" (không mở modal thứ 2). */
  onRequestDelete?: (member: Member) => void
}) {
  const { state, mutate } = useAppState()
  const [editing, setEditing] = React.useState(false)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MemberNameFormValues>({
    resolver: zodResolver(memberNameSchema),
    defaultValues: { name: member.name },
  })

  // Tên của NHỮNG NGƯỜI KHÁC (bỏ chính mình) — đổi tên thành tên đã có sẽ bị
  // chặn ngay tại đây, giống cách server kiểm tra (bỏ khoảng trắng, không phân
  // biệt hoa/thường).
  const otherNames = new Set(
    (state?.members ?? [])
      .filter((m) => m.id !== member.id)
      .map((m) => m.name.trim().toLowerCase())
  )

  const onRename = async (values: MemberNameFormValues) => {
    if (values.name === member.name) {
      setEditing(false)
      return
    }
    if (otherNames.has(values.name.trim().toLowerCase())) {
      setError('name', { message: `Đã có thành viên tên "${values.name.trim()}" rồi` })
      return
    }
    try {
      await mutate(() => api.renameMember(member.id, values.name))
      setEditing(false)
    } catch (err) {
      setError('name', { message: err instanceof ApiError ? err.message : 'Không đổi tên được' })
    }
  }

  if (editing) {
    // min-h-11 (44px) = đúng chiều cao hàng thành viên bình thường. Giữ avatar
    // cùng hàng với ô nhập để danh sách phẳng không bị lệch cột trái / nhảy
    // layout khi mở/đóng sửa tên; lỗi thụt pl-9 (= avatar 28px + gap 8px) cho
    // thẳng mép ô nhập.
    return (
      <form
        onSubmit={handleSubmit(onRename)}
        className="flex min-h-11 min-w-0 flex-col justify-center gap-1 px-2.5 py-1"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className={AVATAR_CLASS} aria-hidden="true">
            {avatarLabel}
          </span>
          {/* Không tự tô viền tím nữa: InputGroup đã có focus-within:ring-2, mà ô
              này autoFocus nên luôn ở trạng thái focus — cộng thêm border tím sẽ
              thành viền kép, nặng hơn mọi thứ khác trong dialog. */}
          <InputGroup size="sm" className="min-w-0 flex-1">
            <Input
              grouped
              autoFocus
              aria-label={`Tên mới cho ${member.name}`}
              aria-invalid={!!errors.name}
              {...register('name')}
            />
            {/* Quy ước trong InputGroup: nút XÁC NHẬN nền đặc, nút phụ trong suốt
                — giống nút "Thêm" ở hàng Thêm thành viên. */}
            <Button type="submit" size="icon" className="shrink-0" loading={isSubmitting}>
              {!isSubmitting && <Check />}
              <span className="sr-only">Lưu</span>
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="shrink-0"
              onClick={() => {
                reset()
                setEditing(false)
              }}
            >
              <X />
              <span className="sr-only">Huỷ</span>
            </Button>
          </InputGroup>
        </div>
        {errors.name && <InlineError className="pl-9">{errors.name.message}</InlineError>}
      </form>
    )
  }

  return (
    // member-row / member-row-actions: hook cho CSS ở index.css — máy có chuột
    // thì thao tác sửa/xoá ẩn tới khi rê vào hàng hoặc Tab vào nút; máy cảm ứng
    // luôn hiện (xem chú thích trong index.css).
    <div className="member-row group flex min-h-11 min-w-0 items-center gap-2 px-2.5 py-2 transition-colors hover:bg-accent/40">
      <span className={AVATAR_CLASS} aria-hidden="true">
        {avatarLabel}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm" title={member.name}>
        {member.name}
      </span>
      {isAdmin && (
        <div className="member-row-actions flex shrink-0 items-center gap-1 transition-opacity duration-fast">
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            onClick={() => setEditing(true)}
            aria-label={`Đổi tên ${member.name}`}
          >
            <Pencil className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 hover:text-destructive"
            onClick={() => onRequestDelete?.(member)}
            aria-label={`Xoá ${member.name}`}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  )
}

// Trả FRAGMENT các hàng (không bọc div) để khối divide-y của MembersPanel áp
// đường kẻ lên từng hàng — hàng sửa tên (<form>) và hàng thêm (<form>) cũng là
// con trực tiếp của khối đó.
function MemberList({
  members,
  labels,
  isAdmin,
  onRequestDelete,
}: {
  members: Member[]
  /** Nhãn avatar của TOÀN BỘ thành viên (khoá theo tên đầy đủ), không phải bản đã lọc. */
  labels: Map<string, string>
  isAdmin: boolean
  onRequestDelete?: (member: Member) => void
}) {
  return (
    <>
      {members.map((m) => (
        <MemberRow
          key={m.id}
          member={m}
          isAdmin={isAdmin}
          avatarLabel={labels.get(m.name) ?? nameInitial(m.name)}
          onRequestDelete={onRequestDelete}
        />
      ))}
    </>
  )
}

export { MemberList }
