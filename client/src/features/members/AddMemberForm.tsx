import { zodResolver } from '@hookform/resolvers/zod'
import { UserPlus } from 'lucide-react'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { InputGroup } from '@/components/ui/input-group'
import { useAppState } from '@/context/AppStateContext'
import { api, ApiError } from '@/lib/api'
import { type MemberNameFormValues, memberNameSchema } from './schema'

// So tên theo cách giống server (bỏ khoảng trắng đầu cuối, không phân biệt
// hoa/thường) để người dùng thấy lỗi trùng tên ngay, không phải chờ 1 vòng
// request rồi mới biết.
function normalizeName(name: string): string {
  return name.trim().toLowerCase()
}

/** Thời gian hiện thông báo "Đã thêm ..." rồi tự ẩn. */
const ADDED_NOTICE_MS = 3000

function AddMemberForm() {
  const { state, mutate } = useAppState()
  const existingNames = new Set((state?.members ?? []).map((m) => normalizeName(m.name)))
  // Tên vừa thêm xong — hiện 1 dòng xanh dưới ô nhập rồi tự ẩn. Trước đây thêm
  // thành công không có phản hồi nào ngoài việc tên mới xuất hiện trong danh
  // sách phía trên, nên dễ tưởng nút không chạy (đặc biệt khi danh sách dài,
  // thành viên mới nằm ngoài vùng cuộn).
  const [added, setAdded] = React.useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MemberNameFormValues>({
    resolver: zodResolver(memberNameSchema),
    defaultValues: { name: '' },
  })

  React.useEffect(() => {
    if (!added) return
    const timer = setTimeout(() => setAdded(null), ADDED_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [added])

  const onSubmit = async (values: MemberNameFormValues) => {
    // Bắt đầu lượt thêm mới thì bỏ thông báo của lượt trước — nếu không, dòng
    // xanh của người vừa thêm nằm lại trong lúc đang gõ tên người tiếp theo.
    setAdded(null)
    if (existingNames.has(normalizeName(values.name))) {
      setError('name', { message: `Đã có thành viên tên "${values.name.trim()}" rồi` })
      return
    }
    try {
      const name = values.name.trim()
      await mutate(() => api.addMember(values.name))
      reset()
      setAdded(name)
    } catch (err) {
      setError('name', { message: err instanceof ApiError ? err.message : 'Không thêm được thành viên' })
    }
  }

  const messageShown = !!errors.name || !!added

  return (
    // Hàng ĐẦU TIÊN của khối danh sách thành viên (MembersPanel xếp nó trong
    // khối divide-y) — không còn khung Panel riêng. Chip tròn 28px ở cột trái
    // để thẳng cột avatar của các hàng bên dưới; items-start + mt-0.5 để chip
    // đứng yên khi dòng lỗi/"Đã thêm" xuất hiện làm hàng cao lên.
    <form onSubmit={handleSubmit(onSubmit)} className="flex min-w-0 items-start gap-2 px-2.5 py-1.5" noValidate>
      <span
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
        aria-hidden="true"
      >
        <UserPlus className="size-3.5" />
      </span>
      <FormField
        id="add-member-name"
        // Nhãn thật vẫn gắn với ô nhập (trình đọc màn hình đọc lên) nhưng ẩn
        // khỏi màn hình — hàng này đã tự nói rõ vai trò qua placeholder + chip.
        labelClassName="sr-only"
        label="Thêm thành viên"
        className="min-w-0 flex-1 gap-1"
        error={errors.name?.message}
        success={added ? `Đã thêm "${added}"` : undefined}
      >
        <InputGroup size="sm">
          <Input
            id="add-member-name"
            grouped
            placeholder="Tên thành viên mới"
            aria-invalid={!!errors.name}
            aria-describedby={messageShown ? 'add-member-name-message' : undefined}
            {...register('name')}
          />
          {/* Nút "Thêm" có VIỀN RIÊNG cùng màu viền ô nhập (--input), nhưng chỉ
              vẽ cạnh TRÁI — cạnh này là vạch ngăn giữa ô nhập và nút. Ba cạnh
              còn lại để khung InputGroup lo: vẽ thêm viền trên nút thì mỗi cạnh
              thành 2 lớp 1px chồng nhau (viền nút + viền khối), đường viền dày
              gấp đôi và ở góc bo tròn màu tím của nút tràn vào viền trông như
              "nút đè lên viền".
              `!border-l` (important) là bắt buộc: InputGroup bỏ viền của mọi nút
              con bằng selector cha [&>button]:border-0, selector đó mạnh hơn
              class border-l gắn trên nút nên không có important sẽ bị ghi đè. */}
          <Button
            type="submit"
            loading={isSubmitting}
            className="shrink-0 !border-l border-input"
            aria-label="Thêm thành viên"
          >
            {!isSubmitting && <UserPlus />}
            {/* Mobile: chỉ còn icon — nhãn "Thêm" ẩn đi vì icon dấu cộng + người
                đã đủ rõ, và ô nhập tên cần chỗ trên màn hẹp. Nhãn ở aria-label. */}
            <span className="hidden sm:inline">Thêm</span>
          </Button>
        </InputGroup>
      </FormField>
    </form>
  )
}

export { AddMemberForm }
