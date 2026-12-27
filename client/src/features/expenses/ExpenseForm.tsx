import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Plus, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { FormField } from '@/components/ui/form-field'
import { InlineError } from '@/components/ui/inline-error'
import { Input } from '@/components/ui/input'
import { InputGroup } from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAppState } from '@/context/AppStateContext'
import { api, ApiError } from '@/lib/api'
import { formatCurrency, todayIso } from '@/lib/format'
import { avatarLabels } from '@/lib/name'
import type { Expense, ExpensePayload, Member } from '@/lib/types'
import { cn } from '@/lib/utils'
import { BillViewerDialog } from './BillViewerDialog'
import { ReceiptUpload } from './ReceiptUpload'
import { createExpenseFormSchema, type ExpenseFormValues } from './schema'
import { computeItemBasedShares, parseSumExpression, type SplitItem } from './shareUtils'

interface ExpenseFormProps {
  members: Member[]
  expense?: Expense | null
  /** admin: lưu trực tiếp (approved ngay). request: gửi yêu cầu, chờ admin duyệt. */
  mode: 'admin' | 'request'
  onDone?: () => void
  /** Đóng modal mà không lưu (nút "Huỷ"). */
  onCancel?: () => void
}

/** Chip chọn 1 thành viên vào "Chia cho" — avatar chữ cái đầu + tên, bấm để bật/tắt. */
function MemberChip({
  name,
  label,
  checked,
  onToggle,
}: {
  name: string
  /** Nhãn avatar đã phân biệt được (xem avatarLabels). */
  label: string
  checked: boolean
  onToggle: (checked: boolean) => void
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onToggle(!checked)}
      title={name}
      className={cn(
        'flex max-w-full min-w-0 items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40',
        checked
          ? 'border-primary/60 bg-primary/10 text-foreground hover:bg-primary/15'
          : 'border-border bg-card text-muted-foreground hover:bg-accent/60'
      )}
    >
      <span
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold tabular-nums',
          checked ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
        )}
        aria-hidden="true"
      >
        {label}
      </span>
      <span className="min-w-0 truncate">{name}</span>
    </button>
  )
}

/**
 * Nút chọn 1 người dạng avatar tròn, chỉ hiện nhãn — dùng cho danh sách
 * người nhận từng món và người nhận "phần còn lại". Thay lưới checkbox có tên
 * đầy đủ: mỗi món mà lặp lại cả danh sách tên thì form dài gấp mấy lần.
 */
function MemberAvatarToggle({
  name,
  label,
  checked,
  onToggle,
}: {
  name: string
  /** Nhãn avatar đã phân biệt được (xem avatarLabels). */
  label: string
  checked: boolean
  onToggle: (checked: boolean) => void
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onToggle(!checked)}
      title={name}
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40',
        checked
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-card text-muted-foreground hover:bg-accent'
      )}
    >
      <span aria-hidden="true">{label}</span>
      <span className="sr-only">{name}</span>
    </button>
  )
}

/** Thẻ tóm tắt: tổng tiền, số người chia, mỗi người bao nhiêu, người trả. */
function ExpenseSummary({
  amount,
  shareCount,
  payerName,
  itemCount,
  splitUiMode,
}: {
  amount: number
  shareCount: number
  payerName: string
  itemCount: number
  splitUiMode: 'equal' | 'byItem'
}) {
  const perPerson = shareCount > 0 ? Math.round(amount / shareCount) : 0
  return (
    <dl className="flex flex-col gap-2 text-sm">
      {/* Tiêu đề mục dùng đúng class .eyebrow của nhãn field — trước đây để chữ
          thường 12px nên lệch với "CHIA CHO", "CÁCH CHIA" ngay bên cạnh. */}
      <p className="eyebrow">Tóm tắt</p>
      <div className="flex items-baseline justify-between gap-2">
        <dt className="text-xs text-muted-foreground">Tổng</dt>
        <dd className="text-sm font-semibold tabular-nums">{formatCurrency(amount)}</dd>
      </div>
      {shareCount > 0 && (
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-xs text-muted-foreground">
            {splitUiMode === 'equal' ? `${shareCount} người chia` : 'Chia theo món'}
          </dt>
          <dd className="text-sm font-medium tabular-nums text-muted-foreground">
            {splitUiMode === 'equal' ? `~${formatCurrency(perPerson)}` : `${itemCount} món`}
          </dd>
        </div>
      )}
      <div className="flex items-baseline justify-between gap-2">
        <dt className="text-xs text-muted-foreground">Người trả</dt>
        <dd className="min-w-0 truncate text-right text-sm font-medium" title={payerName}>
          {payerName}
        </dd>
      </div>
    </dl>
  )
}

/** Hàng nút Lưu/Huỷ — dùng chung cho cột tóm tắt (desktop) và footer dính (mobile). */
function FormActions({
  label,
  busy,
  disabled,
  onCancel,
}: {
  label: string
  busy: boolean
  disabled: boolean
  onCancel?: () => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <Button type="submit" loading={busy} disabled={disabled} className="w-full">
        {label}
      </Button>
      {onCancel && (
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy} className="w-full">
          Huỷ
        </Button>
      )}
    </div>
  )
}

function buildDefaultValues(members: Member[], expense?: Expense | null): ExpenseFormValues {
  if (expense) {
    return {
      date: expense.date,
      description: expense.description,
      note: expense.note ?? '',
      amount: expense.amount,
      payerId: expense.payerId,
      shareMemberIds: expense.shareMemberIds,
      splitMode: expense.shareAmounts ? 'custom' : 'equal',
      shareAmounts: expense.shareAmounts ?? {},
      // Ảnh bill thật không kèm sẵn trong expense nữa (nặng — xem
      // client/src/lib/types.ts) — tải riêng bên dưới nếu hasReceipt.
      receipt: null,
    }
  }
  return {
    date: todayIso(),
    description: '',
    note: '',
    // Để trống thay vì mặc định 0 — 0 trông giống một số tiền thật đã nhập.
    amount: undefined as unknown as number,
    payerId: members[0]?.id ?? '',
    shareMemberIds: members.map((m) => m.id),
    splitMode: 'equal',
    shareAmounts: {},
    receipt: null,
  }
}

// Header của dialog dính ở đỉnh vùng cuộn (index.css: .dialog-sticky-header) với
// nền bg-card + z-10, nên cột tóm tắt sticky đặt `top: 0` sẽ trượt VÀO DƯỚI
// header và bị che mất phần trên (đo được: header cao 60px, cột tóm tắt dính ở
// top 0 nên mất 60px đầu). Vì vậy phải dính bên dưới header. Đo chiều cao header
// thật thay vì hardcode, vì tiêu đề dài có thể xuống 2 dòng khi màn hẹp.
function useDialogHeaderHeight(ref: React.RefObject<HTMLElement | null>) {
  const [height, setHeight] = useState(0)

  useLayoutEffect(() => {
    const header = ref.current
      ?.closest('[role="dialog"]')
      ?.querySelector<HTMLElement>('[data-slot="dialog-header"]')
    if (!header) return
    // offsetHeight, KHÔNG phải getBoundingClientRect().height: dialog mở bằng
    // animation zoom-in 95%, nên lần đo đầu (giữa animation) ra 57px thay vì
    // 60px thật — transform ảnh hưởng getBoundingClientRect nhưng không ảnh
    // hưởng offsetHeight. ResizeObserver cũng không bắn lại khi transform xong.
    const update = () => setHeight(header.offsetHeight)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(header)
    return () => observer.disconnect()
  }, [ref])

  return height
}

function ExpenseForm({ members, expense, mode, onDone, onCancel }: ExpenseFormProps) {
  const { mutate } = useAppState()
  // Schema phụ thuộc mô tả GỐC (khi sửa): cho phép giữ nguyên mô tả cũ dài hơn
  // 60 ký tự mà không bắt người dùng rút ngắn mới lưu được.
  const schema = useMemo(() => createExpenseFormSchema(expense?.description ?? null), [expense?.description])
  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(schema),
    defaultValues: buildDefaultValues(members, expense),
  })

  // Sửa 1 khoản chi đã có sẵn ảnh bill — ảnh không kèm sẵn trong expense nữa
  // (xem client/src/lib/types.ts), tải riêng ở đây để prefill ReceiptUpload.
  // Chặn submit trong lúc đang tải (receiptLoading) — nếu không, submit "hụt"
  // trước khi tải xong sẽ gửi receipt=null, xoá mất ảnh cũ ngoài ý muốn.
  const [receiptLoading, setReceiptLoading] = useState(!!expense?.hasReceipt)
  // Xem ảnh bill phóng to/zoom được ngay trong form sửa (bấm vào ảnh xem
  // trước) — dùng chung BillViewerDialog với các chỗ khác trong app.
  const [billSrc, setBillSrc] = useState<string | null>(null)
  useEffect(() => {
    if (!expense?.hasReceipt) {
      setReceiptLoading(false)
      return
    }
    let cancelled = false
    setReceiptLoading(true)
    api.getExpenseReceipt(expense.id).then(({ receipt }) => {
      if (cancelled) return
      setValue('receipt', receipt)
      setReceiptLoading(false)
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expense?.id, expense?.hasReceipt])

  const payerId = useWatch({ control, name: 'payerId' })
  const shareMemberIds = useWatch({ control, name: 'shareMemberIds' }) ?? []
  const shareAmounts = useWatch({ control, name: 'shareAmounts' }) ?? {}
  const amount = useWatch({ control, name: 'amount' })
  const date = useWatch({ control, name: 'date' }) ?? ''
  const description = useWatch({ control, name: 'description' }) ?? ''

  // Cột tóm tắt dính BÊN DƯỚI header sticky của dialog (xem useDialogHeaderHeight).
  const formRef = useRef<HTMLFormElement>(null)
  const dialogHeaderHeight = useDialogHeaderHeight(formRef)
  const receipt = useWatch({ control, name: 'receipt' }) ?? null

  // Mô tả gốc khi SỬA: schema cho phép giữ nguyên mô tả cũ dài hơn 60 ký tự,
  // nên bộ đếm không được báo đỏ cho chính mô tả gốc đó.
  const originalDescription = expense?.description ?? null
  const descriptionTooLong = description.length > 60 && description !== originalDescription

  const payerName = members.find((m) => m.id === payerId)?.name ?? ''
  // Nhãn avatar phân biệt được giữa các thành viên ("H" nếu chỉ 1 người, "HI"/
  // "HO" nếu nhiều người cùng chữ cái đầu) — tính 1 lần cho cả form.
  const labels = useMemo(() => avatarLabels(members.map((m) => m.name)), [members])
  const submitLabel = receiptLoading
    ? 'Đang tải ảnh bill...'
    : expense
      ? 'Lưu thay đổi'
      : mode === 'admin'
        ? 'Thêm khoản chi'
        : 'Gửi yêu cầu'

  const customTotal = shareMemberIds.reduce((sum, id) => sum + (Number(shareAmounts[id]) || 0), 0)
  const remaining = Math.round((Number(amount) || 0) - customTotal)

  // "Chia theo món": splitMode vẫn là 'custom' khi submit — không đổi
  // backend/schema. Người dùng khai báo từng món + ai ăn chung, phần còn
  // lại tự chia đều cho nhóm chọn — hệ thống tự tính ra shareAmounts cuối
  // cùng và điền vào form.
  const editingExistingCustom = !!expense?.shareAmounts
  const [splitUiMode, setSplitUiMode] = useState<'equal' | 'byItem'>(editingExistingCustom ? 'byItem' : 'equal')
  const itemIdCounter = useRef(0)
  // Sửa 1 khoản chi đã lưu sẵn danh sách món (từng "Chia theo món" trước đó,
  // xem client/src/lib/types.ts SplitItemsData) — hiện lại đúng danh sách đó
  // thay vì bắt gõ lại từ đầu. Không có (chia riêng tay kiểu cũ, hoặc chia
  // đều) thì để trống như trước.
  const [items, setItems] = useState<SplitItem[]>(() =>
    (expense?.splitItems?.items ?? []).map((it) => {
      itemIdCounter.current += 1
      return { id: `item-${itemIdCounter.current}`, name: it.name, amountText: String(it.amount), memberIds: it.memberIds }
    })
  )
  // Sửa 1 khoản chi đã có sẵn shareAmounts (chia riêng/chia theo món từ
  // trước) — không tự tính lại (sẽ ghi đè mất số cũ) cho tới khi người dùng
  // thật sự thao tác gì đó ở "Chia theo món" (thêm/xoá món, đổi ai nhận
  // phần còn lại,...). Khoản chi mới thì tính ngay từ đầu vì chưa có gì để mất.
  const byItemTouched = useRef(!editingExistingCustom)

  // Ai nhận "phần còn lại" (số tiền không thuộc món nào) — mặc định là tất cả
  // "Chia cho", nhưng có thể thu hẹp lại (vd: có món chia đều cho tất cả,
  // còn phần còn lại chỉ chia cho 1 nhóm nhỏ hơn, không phải ai cũng nhận).
  // Chỉ tự đồng bộ theo "Chia cho" khi người dùng CHƯA tự tay chỉnh danh
  // sách này — tránh xoá mất lựa chọn thu hẹp của họ mỗi khi tick/bỏ tick
  // "Chia cho" ở trên. Sửa 1 khoản chi đã lưu sẵn danh sách này thì coi như
  // đã "chỉnh" rồi (giữ đúng lựa chọn cũ, không để hiệu ứng đồng bộ tự động
  // ghi đè về "tất cả" ngay khi mở form lên).
  const [remainingMemberIds, setRemainingMemberIds] = useState<string[]>(
    () => expense?.splitItems?.remainingMemberIds ?? shareMemberIds
  )
  const remainingTouched = useRef(!!expense?.splitItems)

  useEffect(() => {
    if (remainingTouched.current) {
      setRemainingMemberIds((prev) => prev.filter((id) => shareMemberIds.includes(id)))
    } else {
      setRemainingMemberIds(shareMemberIds)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareMemberIds])

  const toggleRemainingMember = (memberId: string, checked: boolean) => {
    remainingTouched.current = true
    remainingTouched.current = true
    byItemTouched.current = true
    setRemainingMemberIds((prev) => (checked ? [...prev, memberId] : prev.filter((id) => id !== memberId)))
  }

  const addItem = () => {
    byItemTouched.current = true
    itemIdCounter.current += 1
    setItems((prev) => [...prev, { id: `item-${itemIdCounter.current}`, name: '', amountText: '', memberIds: [] }])
  }
  const removeItem = (id: string) => {
    byItemTouched.current = true
    setItems((prev) => prev.filter((it) => it.id !== id))
  }
  const updateItemName = (id: string, name: string) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, name } : it)))
  const updateItemAmount = (id: string, amountText: string) => {
    byItemTouched.current = true
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, amountText } : it)))
  }
  const toggleItemMember = (itemId: string, memberId: string, checked: boolean) => {
    byItemTouched.current = true
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? {
              ...it,
              memberIds: checked ? [...it.memberIds, memberId] : it.memberIds.filter((id) => id !== memberId),
            }
          : it
      )
    )
  }

  const itemsTotal = items.reduce((sum, it) => sum + parseSumExpression(it.amountText), 0)
  const remainingForItems = Math.round((Number(amount) || 0) - itemsTotal)

  // Mỗi khi món/số tiền/danh sách chia thay đổi ở chế độ "Chia theo món", tự
  // tính lại shareAmounts và điền vào form. Bỏ qua nếu đang sửa 1 khoản chi
  // có sẵn số chia riêng mà người dùng chưa thật sự đụng vào "Chia theo
  // món" — tránh ghi đè mất số cũ chỉ vì mở form sửa lên xem.
  useEffect(() => {
    if (splitUiMode !== 'byItem' || !byItemTouched.current) return
    const computed = computeItemBasedShares(items, remainingMemberIds, shareMemberIds, Number(amount) || 0)
    for (const id of shareMemberIds) {
      setValue(`shareAmounts.${id}`, computed[id] ?? 0, { shouldValidate: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitUiMode, items, remainingMemberIds, shareMemberIds, amount])

  const toggleMember = (id: string, checked: boolean) => {
    const next = checked ? [...shareMemberIds, id] : shareMemberIds.filter((m) => m !== id)
    setValue('shareMemberIds', next, { shouldValidate: true })
  }

  const selectAllMembers = () => {
    setValue(
      'shareMemberIds',
      members.map((m) => m.id),
      { shouldValidate: true }
    )
  }

  const deselectAllMembers = () => {
    setValue('shareMemberIds', [], { shouldValidate: true })
  }

  const onSubmit = async (values: ExpenseFormValues) => {
    // Chỉ gửi lại danh sách món MỚI khi người dùng thật sự đụng vào "Chia
    // theo món" lần này (byItemTouched) — mở sửa lên xem rồi lưu luôn (chưa
    // đụng gì) thì giữ nguyên danh sách món đã lưu trước đó, không ghi đè
    // bằng danh sách trống (items=[] lúc chưa đụng không phản ánh đúng
    // shareAmounts thật sự đang được gửi lên, vốn vẫn là số cũ).
    const splitItems: ExpensePayload['splitItems'] =
      values.splitMode !== 'custom'
        ? null
        : byItemTouched.current
          ? {
              items: items.map((it) => ({
                name: it.name,
                amount: parseSumExpression(it.amountText),
                memberIds: it.memberIds,
              })),
              remainingMemberIds,
            }
          : (expense?.splitItems ?? null)

    const payload: ExpensePayload = {
      date: values.date,
      description: values.description.trim(),
      note: (values.note ?? '').trim(),
      amount: Math.round(values.amount),
      payerId: values.payerId,
      shareMemberIds: values.shareMemberIds,
      shareAmounts:
        values.splitMode === 'custom'
          ? Object.fromEntries(
              values.shareMemberIds.map((id) => [id, Math.round(values.shareAmounts?.[id] ?? 0)])
            )
          : null,
      receipt: values.receipt ?? null,
      splitItems,
    }
    try {
      if (expense) {
        await mutate(() => api.updateExpense(expense.id, payload))
      } else if (mode === 'admin') {
        await mutate(() => api.addExpense(payload))
      } else {
        await mutate(() => api.addExpenseRequest(payload))
      }
      reset(buildDefaultValues(members, null))
      setSplitUiMode('equal')
      setItems([])
      byItemTouched.current = true
      remainingTouched.current = false
      setRemainingMemberIds(members.map((m) => m.id))
      onDone?.()
    } catch (err) {
      setError('root', { message: err instanceof ApiError ? err.message : 'Không lưu được khoản chi' })
    }
  }

  return (
    <>
      <form ref={formRef} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      {errors.root?.message && (
        <Alert variant="destructive">
          <AlertDescription>{errors.root.message}</AlertDescription>
        </Alert>
      )}

      {/* 2 cột từ sm trở lên: trái là các field, phải là thẻ tóm tắt + nút Lưu.
          Trước đây 1 cột 512px nên nút Lưu nằm tận cuối vùng cuộn — desktop
          phải cuộn mới lưu được, mobile thì nút bị cắt khỏi màn hình. */}
      <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_260px] sm:items-start sm:gap-5">
      <div className="flex min-w-0 flex-col gap-3.5">
      {/* Ngày + Số tiền cùng 1 hàng khi đủ chỗ (kể cả mobile 390px): 2 ô ngắn,
          xếp dọc thì form dài thêm 1 khối mà không được gì. Màn hẹp hơn (~320px)
          thì auto-fit tự xuống 1 cột — nếu ép 2 cột, ô Ngày chỉ còn ~119px và
          bị cắt mất phần năm ("12/2"). */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
        {/* Ô Ngày dùng DatePicker của app (popover + lịch) thay cho
            <input type="date">: input gốc trên iOS Safari bị chính CSS của app
            (input[type=date] { -webkit-appearance: none }) làm mất khả năng mở
            lịch, bấm vào không chọn được ngày; đồng thời Firefox tự vẽ thêm
            icon lịch riêng nên ô hiện 2 icon chồng nhau. DatePicker chạy giống
            nhau ở mọi trình duyệt và không cần icon lịch trong ô. */}
        <FormField id="expense-date" label="Ngày" required error={errors.date?.message}>
          <DatePicker
            id="expense-date"
            value={date}
            onChange={(v) => setValue('date', v, { shouldValidate: true })}
            placeholder="Chọn ngày"
            aria-label="Ngày chi"
            hideIcon
            clearable={false}
            invalid={!!errors.date}
          />
        </FormField>
        <FormField id="expense-amount" label="Số tiền (đ)" required error={errors.amount?.message}>
          <Input
            id="expense-amount"
            type="number"
            min={0}
            step={1000}
            inputMode="numeric"
            aria-invalid={!!errors.amount}
            {...register('amount', { valueAsNumber: true })}
          />
        </FormField>
      </div>

      <FormField
        id="expense-description"
        label="Mô tả"
        required
        hint={
          <span className={descriptionTooLong ? 'text-destructive' : undefined}>
            {description.length}/60 ký tự
          </span>
        }
        error={errors.description?.message}
      >
        <Input
          id="expense-description"
          placeholder="VD: Ăn trưa, đổ xăng,..."
          aria-invalid={!!errors.description}
          {...register('description')}
        />
      </FormField>

      {/* Ghi chú: phần dài dồn vào đây thay vì nhồi hết vào Mô tả. Không bắt
          buộc. Không đặt maxLength cứng ở ô Mô tả — mô tả cũ dài hơn 60 ký tự
          vẫn phải hiện nguyên khi mở sửa (xem createExpenseFormSchema). */}
      <FormField
        id="expense-note"
        label="Ghi chú"
        hint="Không bắt buộc, tối đa 1000 ký tự"
        error={errors.note?.message}
      >
        <Textarea
          id="expense-note"
          rows={2}
          maxLength={1000}
          placeholder="VD: Ai ăn gì, chia thế nào, ghi chú thêm..."
          aria-invalid={!!errors.note}
          {...register('note')}
        />
      </FormField>

      <FormField id="expense-payer" label="Người đã trả" required error={errors.payerId?.message}>
        <Select value={payerId} onValueChange={(v) => setValue('payerId', v, { shouldValidate: true })}>
          <SelectTrigger id="expense-payer" aria-invalid={!!errors.payerId}>
            <SelectValue placeholder="Chọn người trả" />
          </SelectTrigger>
          <SelectContent>
            {members.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-muted/25 p-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label id="expense-share-label">Chia cho</Label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={selectAllMembers}
                aria-pressed={members.length > 0 && shareMemberIds.length === members.length}
                className="rounded px-1.5 py-0.5 text-xs text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                Tất cả
              </button>
              <span className="text-xs text-muted-foreground/50">·</span>
              <button
                type="button"
                onClick={deselectAllMembers}
                className="rounded px-1.5 py-0.5 text-xs text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                Bỏ chọn
              </button>
            </div>
          </div>
          {/* Chip thay lưới checkbox: tên không còn bị cắt cụt ("Nguyễn...") và
              chỉ cần 1 lần bấm là chọn/bỏ chọn thay vì nhắm vào ô vuông nhỏ. */}
          <div role="group" aria-labelledby="expense-share-label" className="flex flex-wrap gap-1.5">
            {members.map((m) => (
              <MemberChip
                key={m.id}
                name={m.name}
                label={labels.get(m.name) ?? '?'}
                checked={shareMemberIds.includes(m.id)}
                onToggle={(checked) => toggleMember(m.id, checked)}
              />
            ))}
          </div>
          {errors.shareMemberIds?.message && (
            <InlineError>{errors.shareMemberIds.message}</InlineError>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Label id="expense-split-mode-label">Cách chia</Label>
          <div role="group" aria-labelledby="expense-split-mode-label" className="flex gap-1 rounded-lg border border-border/70 bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => {
                setSplitUiMode('equal')
                setValue('splitMode', 'equal')
              }}
              aria-pressed={splitUiMode === 'equal'}
              className={cn(
                'rounded px-2.5 py-1 text-xs transition-colors',
                splitUiMode === 'equal' ? 'bg-card font-medium text-foreground shadow-xs' : 'text-muted-foreground hover:bg-accent'
              )}
            >
              Chia đều
            </button>
            <button
              type="button"
              onClick={() => {
                byItemTouched.current = true
                setSplitUiMode('byItem')
                setValue('splitMode', 'custom')
              }}
              aria-pressed={splitUiMode === 'byItem'}
              className={cn(
                'rounded px-2.5 py-1 text-xs transition-colors',
                splitUiMode === 'byItem' ? 'bg-card font-medium text-foreground shadow-xs' : 'text-muted-foreground hover:bg-accent'
              )}
            >
              Chia theo món
            </button>
          </div>
        </div>

        {splitUiMode === 'byItem' && (
          <div className="flex flex-col gap-2 border-t border-input pt-3">
            {shareMemberIds.length === 0 ? (
              <p className="text-xs text-muted-foreground">Chọn người chia ở trên trước.</p>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  {items.map((item, idx) => (
                    // Mỗi món là MỘT khối NỔI rõ: nền xám nhạt (bg-muted) + viền
                    // + bóng nhẹ, đứng trên nền trắng của dialog — trước đây nền
                    // bg-card trùng màu dialog nên chỉ còn đường viền mảnh, các
                    // món trông như dính liền thành một khối. Ô nhập bên trong
                    // vẫn là InputGroup liền (nền bg-background sáng hơn khối)
                    // nên tách khối mà không phá quy ước "ô + nút là một khối".
                    <div
                      key={item.id}
                      className="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-muted p-2.5 shadow-xs"
                    >
                      <InputGroup size="sm">
                        <Input
                          grouped
                          placeholder={`Món ${idx + 1} (không bắt buộc)`}
                          className="flex-1"
                          aria-label={`Tên món ${idx + 1}`}
                          value={item.name}
                          onChange={(e) => updateItemName(item.id, e.target.value)}
                        />
                        <Input
                          grouped
                          type="text"
                          inputMode="decimal"
                          placeholder="Số tiền"
                          className="w-28 shrink-0"
                          aria-label={`Số tiền món ${idx + 1}`}
                          value={item.amountText}
                          onChange={(e) => updateItemAmount(item.id, e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label={`Xoá món ${idx + 1}`}
                          className="flex w-8 shrink-0 items-center justify-center text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </InputGroup>
                      {/* Avatar tròn thay lưới checkbox có tên: mỗi món lặp lại
                          cả danh sách tên làm form dài gấp mấy lần. */}
                      <div className="flex flex-wrap gap-1.5">
                        {members
                          .filter((m) => shareMemberIds.includes(m.id))
                          .map((m) => (
                            <MemberAvatarToggle
                              key={m.id}
                              name={m.name}
                              label={labels.get(m.name) ?? '?'}
                              checked={item.memberIds.includes(m.id)}
                              onToggle={(checked) => toggleItemMember(item.id, m.id, checked)}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={addItem}
                  className="flex items-center gap-1 self-start rounded px-1.5 py-1 text-xs text-primary outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <Plus className="size-3.5" />
                  Thêm món
                </button>

                {/* Phần tiền không thuộc món nào — mặc định chia đều cho tất
                    cả "Chia cho", nhưng thu hẹp được (vd: 1 món chia đều cho
                    tất cả, còn phần dư chỉ chia cho vài người, không phải
                    ai cũng nhận phần dư). */}
                <div className="flex flex-col gap-1.5 rounded-md border border-dashed border-input bg-background p-2">
                  <p className={cn('text-xs font-medium tabular-nums', remainingForItems < 0 ? 'text-destructive' : 'text-foreground')}>
                    {remainingForItems < 0
                      ? `Tổng các món vượt quá tổng tiền ${formatCurrency(Math.abs(remainingForItems))}`
                      : `Phần còn lại: ${formatCurrency(remainingForItems)} — chia cho`}
                  </p>
                  {remainingForItems >= 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {members
                        .filter((m) => shareMemberIds.includes(m.id))
                        .map((m) => (
                          <MemberAvatarToggle
                            key={m.id}
                            name={m.name}
                            label={labels.get(m.name) ?? '?'}
                            checked={remainingMemberIds.includes(m.id)}
                            onToggle={(checked) => toggleRemainingMember(m.id, checked)}
                          />
                        ))}
                    </div>
                  )}
                  {remainingForItems > 0 && remainingMemberIds.length === 0 && (
                    <p className="text-xs text-destructive">Chọn ít nhất 1 người nhận phần còn lại.</p>
                  )}
                </div>

                {/* Khớp tổng: dùng shareAmounts thật đã điền vào form (customTotal/
                    remaining), không phải remainingForItems — để phản ánh đúng cả
                    trường hợp đang sửa khoản chi cũ mà chưa đụng vào "Chia theo
                    món" (byItemTouched=false, số cũ vẫn giữ nguyên). */}
                <p
                  className={cn(
                    'flex items-center gap-1 text-xs tabular-nums',
                    remaining === 0 ? 'text-success' : 'text-muted-foreground'
                  )}
                >
                  {remaining === 0 && <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />}
                  Đã chia {formatCurrency(customTotal)} / {formatCurrency(Number(amount) || 0)}
                  {remaining !== 0 &&
                    ` — còn ${formatCurrency(Math.abs(remaining))} ${remaining > 0 ? 'chưa chia' : 'vượt quá'}`}
                </p>

                {errors.shareAmounts?.message && (
                  <InlineError>{String(errors.shareAmounts.message)}</InlineError>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <ReceiptUpload
          value={receipt}
          onChange={(v) => setValue('receipt', v)}
          onErrorMessage={(m) => setError('receipt', { message: m })}
          onView={setBillSrc}
          compact
        />
        {errors.receipt?.message && (
          <InlineError>{errors.receipt.message}</InlineError>
        )}
      </div>
      </div>

      {/* Cột phải (desktop): tóm tắt + nút Lưu. sticky để cuộn phần field bên
          trái vẫn thấy nút Lưu — trước đây nút nằm cuối vùng cuộn.
          top = chiều cao header sticky của dialog (đo thật), không phải 0: đặt 0
          thì cột trượt vào dưới header (nền bg-card, z-10) và bị che mất phần
          trên — đã đo được mất 60px đầu khi top-0. */}
      <aside
        style={{ top: dialogHeaderHeight }}
        className="hidden min-w-0 flex-col gap-3 rounded-xl border border-border/70 bg-muted/25 p-3 sm:sticky sm:flex"
      >
        <p className="text-xs font-medium text-muted-foreground">Tóm tắt</p>
        <ExpenseSummary
          amount={Number(amount) || 0}
          shareCount={shareMemberIds.length}
          payerName={payerName}
          itemCount={items.length}
          splitUiMode={splitUiMode}
        />
        <div className="border-t border-border/70 pt-3">
          <FormActions
            label={submitLabel}
            busy={isSubmitting || receiptLoading}
            disabled={receiptLoading}
            onCancel={onCancel}
          />
        </div>
      </aside>
      </div>

      {/* Mobile: tóm tắt + nút dính đáy — form dài bao nhiêu cũng luôn thấy nút
          Lưu (trước đây nút nằm tận cuối, bị cắt khỏi màn hình). Lề âm + padding
          cùng cỡ để nền bg-card phủ kín bề ngang thẻ. */}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-5 border-t border-border/70 bg-card px-5 py-3 sm:hidden">
        <div className="mb-2 flex items-baseline justify-between gap-2 text-sm">
          <span className="text-xs text-muted-foreground">
            Tổng{shareMemberIds.length > 0 ? ` · ${shareMemberIds.length} người` : ''}
          </span>
          <span className="font-semibold tabular-nums">{formatCurrency(Number(amount) || 0)}</span>
        </div>
        <FormActions
          label={submitLabel}
          busy={isSubmitting || receiptLoading}
          disabled={receiptLoading}
          onCancel={onCancel}
        />
      </div>
      </form>
      <BillViewerDialog src={billSrc} onOpenChange={(open) => !open && setBillSrc(null)} />
    </>
  )
}

export { ExpenseForm }
