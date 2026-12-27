import { Check, ChevronDown, ListChecks, Pencil, SlidersHorizontal, Trash2, X } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDetails } from '@/components/ui/confirm-details'
import { useConfirm } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DatePicker } from '@/components/ui/date-picker'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAppState } from '@/context/AppStateContext'
import { api } from '@/lib/api'
import { dateToIso, formatCurrency, formatDate } from '@/lib/format'
import type { Expense, Member } from '@/lib/types'
import { cn } from '@/lib/utils'
import { BillViewerDialog } from './BillViewerDialog'
import { ExpenseDetailDialog } from './ExpenseDetailDialog'
import { ExpenseForm } from './ExpenseForm'
import { ExpenseStatusBadge } from './ExpenseStatusBadge'

const PAGE_SIZE = 10

function ExpenseRowActions({
  expense,
  isAdmin,
  memberName,
}: {
  expense: Expense
  isAdmin: boolean
  memberName: Map<string, string>
}) {
  const { mutate, notify } = useAppState()
  const confirm = useConfirm()
  const [editing, setEditing] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      // Banner đầu trang (cùng khung với mọi lỗi thao tác khác) — trước đây
      // lỗi duyệt/từ chối/xoá chỉ nằm trong console.
      notify(err instanceof Error ? err.message : 'Không thực hiện được thao tác')
    } finally {
      setBusy(false)
    }
  }

  if (!isAdmin) return null

  return (
    <div className="flex items-center justify-end gap-1" onClick={(ev) => ev.stopPropagation()}>
      {expense.status === 'pending' && (
        <>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 hover:text-success"
            disabled={busy}
            aria-label="Duyệt khoản chi"
            onClick={() => run(() => mutate(() => api.approveExpenseRequest(expense.id)))}
          >
            <Check className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 hover:text-destructive"
            disabled={busy}
            aria-label="Từ chối khoản chi"
            onClick={() => run(() => mutate(() => api.rejectExpenseRequest(expense.id)))}
          >
            <X className="size-3.5" />
          </Button>
        </>
      )}
      <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Sửa khoản chi" onClick={() => setEditing(true)}>
        <Pencil className="size-3.5" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7 hover:text-destructive"
        disabled={busy}
        aria-label="Xoá khoản chi"
        onClick={async () => {
          const ok = await confirm({
            title: 'Xoá khoản chi này?',
            // Thứ tự dòng khớp ĐÚNG thứ tự cột của bảng khoản chi từ trái sang
            // phải (Ngày · Mô tả · Người trả · Số tiền) — nhìn modal rồi nhìn
            // lại bảng không phải đảo mắt tìm thông tin.
            content: (
              <ConfirmDetails
                items={[
                  { label: 'Ngày', value: formatDate(expense.date) },
                  { label: 'Mô tả', value: expense.description },
                  { label: 'Người trả', value: memberName.get(expense.payerId) ?? '?' },
                  { label: 'Số tiền', value: formatCurrency(expense.amount) },
                ]}
              />
            ),
            confirmLabel: 'Xoá',
            destructive: true,
          })
          if (!ok) return
          run(() => mutate(() => api.deleteExpense(expense.id)))
        }}
      >
        <Trash2 className="size-3.5" />
      </Button>

      <Dialog open={editing} onOpenChange={setEditing}>
        {/* hideClose: cùng form với "Thêm khoản chi" — đáy đã có "Huỷ". */}
        <DialogContent className="sm:max-w-3xl" hideClose onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Sửa khoản chi</DialogTitle>
          </DialogHeader>
          <EditExpenseFormBridge expense={expense} onDone={() => setEditing(false)} />
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Tách riêng để lấy danh sách members từ context state thay vì phải truyền qua nhiều lớp props.
function EditExpenseFormBridge({ expense, onDone }: { expense: Expense; onDone: () => void }) {
  const { state } = useAppState()
  return (
    <ExpenseForm
      members={state?.members ?? []}
      expense={expense}
      mode="admin"
      onDone={onDone}
      onCancel={onDone}
    />
  )
}

interface ExpenseTableProps {
  expenses: Expense[]
  members: Member[]
  isAdmin: boolean
}

function ExpenseTable({ expenses, members, isAdmin }: ExpenseTableProps) {
  const [search, setSearch] = React.useState('')
  const [payerFilter, setPayerFilter] = React.useState('all')
  const [shareFilter, setShareFilter] = React.useState('all')
  const [statusFilter, setStatusFilter] = React.useState('all')
  const [dateFrom, setDateFrom] = React.useState('')
  const [dateTo, setDateTo] = React.useState('')
  // Mobile: bộ lọc mặc định THU GỌN — 6 control xếp dọc chiếm 345px (42% màn
  // hình 814px), đẩy danh sách khoản chi xuống dưới gần 1 màn. Từ sm trở lên
  // luôn mở vì có đủ chỗ (3 cột).
  const [filtersOpen, setFiltersOpen] = React.useState(false)
  const [page, setPage] = React.useState(1)
  const [billSrc, setBillSrc] = React.useState<string | null>(null)
  const [detailExpense, setDetailExpense] = React.useState<Expense | null>(null)
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set())
  const [bulkDeleting, setBulkDeleting] = React.useState(false)
  const { refetch, notify } = useAppState()
  const confirm = useConfirm()

  const memberName = React.useMemo(() => new Map(members.map((m) => [m.id, m.name])), [members])

  // Ảnh bill KHÔNG còn nút xem nhanh ngoài danh sách — chỉ xem trong modal chi
  // tiết (ExpenseDetailDialog tự tải bill và gọi onViewReceipt để phóng to).
  // billSrc ở đây chỉ để mở BillViewerDialog khi modal yêu cầu phóng to.

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return expenses.filter((e) => {
      if (q && !e.description.toLowerCase().includes(q)) return false
      if (payerFilter !== 'all' && e.payerId !== payerFilter) return false
      if (shareFilter !== 'all' && !e.shareMemberIds.includes(shareFilter)) return false
      if (statusFilter !== 'all' && e.status !== statusFilter) return false
      if (dateFrom && e.date < dateFrom) return false
      if (dateTo && e.date > dateTo) return false
      return true
    })
  }, [expenses, search, payerFilter, shareFilter, statusFilter, dateFrom, dateTo])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  React.useEffect(() => {
    setPage(1)
    setSelectedIds(new Set())
  }, [search, payerFilter, shareFilter, statusFilter, dateFrom, dateTo])

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const pageIdsAllSelected = pageItems.length > 0 && pageItems.every((e) => selectedIds.has(e.id))
  const toggleSelectAllOnPage = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const e of pageItems) {
        if (checked) next.add(e.id)
        else next.delete(e.id)
      }
      return next
    })
  }

  const hasActiveFilter =
    search.trim() !== '' ||
    payerFilter !== 'all' ||
    shareFilter !== 'all' ||
    statusFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== ''
  const clearFilters = () => {
    setSearch('')
    setPayerFilter('all')
    setShareFilter('all')
    setStatusFilter('all')
    setDateFrom('')
    setDateTo('')
  }
  // Số bộ lọc đang bật — hiện thành badge cạnh nhãn "Bộ lọc" để khi thu gọn
  // trên mobile vẫn biết đang lọc mấy điều kiện mà không cần mở ra xem.
  const activeFilterCount = [
    search.trim() !== '',
    payerFilter !== 'all',
    shareFilter !== 'all',
    statusFilter !== 'all',
    dateFrom !== '',
    dateTo !== '',
  ].filter(Boolean).length

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds)
    const ok = await confirm({
      title: `Xoá ${ids.length} khoản chi đã chọn?`,
      confirmLabel: 'Xoá tất cả',
      destructive: true,
    })
    if (!ok) return
    setBulkDeleting(true)
    try {
      // Xoá song song (mỗi khoản chi là 1 dòng độc lập, không tranh chấp nhau) rồi
      // tải lại state 1 lần — nhanh hơn nhiều so với xoá tuần tự từng cái với DB ở xa.
      await Promise.all(ids.map((id) => api.deleteExpense(id)))
      await refetch()
      setSelectedIds(new Set())
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không xoá được khoản chi đã chọn')
      await refetch()
    } finally {
      setBulkDeleting(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        className={cn(
          'flex flex-col rounded-xl border border-border/60 bg-muted/25',
          // Padding KHÔNG đổi theo trạng thái: nếu đổi (p-2 <-> p-3) thì chữ
          // "Bộ lọc" bị dịch 4px mỗi lần bấm. Khoảng cách header -> panel dồn
          // vào pt của grid bên trong (bị clip khi thu gọn) nên header đứng yên.
          // Padding NGANG px-3 (12px) phải bằng các box bên dưới (thanh chọn
          // nhiều px-3, từng dòng p-3) để nội dung thẳng hàng dọc theo mép trái;
          // trước đây để p-2 (8px) nên lệch 4px. Padding DỌC giữ py-2 (8px) để
          // khối thu gọn vẫn thấp.
          'gap-0 px-3 py-2 sm:gap-3 sm:p-3'
        )}
      >
        {/* Bấm vào CẢ thanh "Bộ lọc" để mở/thu gọn, không chỉ nút mũi tên —
            thanh này là vùng chạm cao 40px trên mobile. Nút "Xoá bộ lọc" bên
            trong chặn bong bóng để bấm nó không bị hiểu là bấm thanh.
            Không dùng lề âm nữa: để nội dung header trùng đúng mép padding của
            khối, thẳng hàng với nội dung các box bên dưới. */}
        <div
          className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg transition-colors hover:bg-accent/40 sm:min-h-0 sm:cursor-default sm:hover:bg-transparent"
          onClick={() => setFiltersOpen((v) => !v)}
        >
          <span className="eyebrow flex items-center gap-1.5">
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            Bộ lọc
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold tabular-nums text-primary-foreground">
                {activeFilterCount}
              </span>
            )}
          </span>
          <div className="flex items-center gap-1">
            {hasActiveFilter && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                onClick={(ev) => {
                  ev.stopPropagation()
                  clearFilters()
                }}
              >
                <X className="size-3.5" aria-hidden="true" />
                Xoá bộ lọc
              </Button>
            )}
            {/* Nút thu gọn/mở rộng — chỉ có ở mobile (từ sm trở lên luôn mở). */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-8 px-0 sm:hidden"
              onClick={(ev) => {
                ev.stopPropagation()
                setFiltersOpen((v) => !v)
              }}
              aria-expanded={filtersOpen}
              aria-controls="expense-filter-panel"
            >
              <ChevronDown
                className={cn('size-4 transition-transform duration-base ease-standard', filtersOpen && 'rotate-180')}
                aria-hidden="true"
              />
              <span className="sr-only">{filtersOpen ? 'Thu gọn bộ lọc' : 'Mở bộ lọc'}</span>
            </Button>
          </div>
        </div>
        {/* Animation mở/thu gọn bằng grid-template-rows 0fr -> 1fr: chiều cao
            nội dung đo tự động nên không cần max-height cứng (tránh hiệu ứng
            "nhảy" khi max-height lớn hơn nội dung thật). Từ sm trở lên luôn mở
            nên không cần animate — panel bị ép grid-rows-[1fr].
            Mobile: 2 cột để "Từ ngày"/"Đến ngày" và các select ngắn nằm cạnh
            nhau thay vì mỗi cái 1 hàng 40px. */}
        <div
          id="expense-filter-panel"
          className={cn(
            'grid transition-[grid-template-rows] duration-base ease-standard',
            filtersOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] sm:grid-rows-[1fr]'
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="grid grid-cols-2 gap-2.5 pt-3 sm:pt-0 lg:grid-cols-3">
              <Input
                className="col-span-2 lg:col-span-1"
                placeholder="Tìm theo mô tả..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Tìm khoản chi theo mô tả"
              />
              <DatePicker
                value={dateFrom}
                onChange={setDateFrom}
                placeholder="Từ ngày"
                aria-label="Từ ngày"
                disabled={dateTo ? (d) => dateToIso(d) > dateTo : undefined}
              />
              <DatePicker
                value={dateTo}
                onChange={setDateTo}
                placeholder="Đến ngày"
                aria-label="Đến ngày"
                disabled={dateFrom ? (d) => dateToIso(d) < dateFrom : undefined}
              />
              <Select value={payerFilter} onValueChange={setPayerFilter}>
                <SelectTrigger aria-label="Lọc theo người trả">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả người trả</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={shareFilter} onValueChange={setShareFilter}>
                <SelectTrigger aria-label="Lọc theo người được chia">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả người được chia</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="col-span-2 lg:col-span-1" aria-label="Lọc theo trạng thái">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả trạng thái</SelectItem>
                  <SelectItem value="approved">Đã duyệt</SelectItem>
                  <SelectItem value="pending">Chờ duyệt</SelectItem>
                  <SelectItem value="rejected">Từ chối</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </div>


      {/* Thanh hành động gắn với TỔNG số đã chọn ở mọi trang: chọn hết trang này
          rồi sang trang khác thì thanh vẫn hiện (vẫn bỏ chọn/xoá được và vẫn
          đếm đúng tổng), chỉ riêng ô tích "chọn tất cả" là tắt vì trang đang
          xem chưa được tích hết. */}
      {isAdmin && selectedIds.size > 0 && (
        <div className="hidden flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/[0.07] px-3 py-2 shadow-xs md:flex">
          <span className="flex items-center gap-2 text-sm font-medium">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold tabular-nums text-primary-foreground">
              {selectedIds.size}
            </span>
            <ListChecks className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="hidden min-w-0 truncate sm:inline">khoản chi đã chọn</span>
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
              aria-label="Bỏ chọn tất cả"
            >
              Bỏ chọn
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              loading={bulkDeleting}
              onClick={handleBulkDelete}
              aria-label="Xoá đã chọn"
            >
              {!bulkDeleting && <Trash2 />}
              <span className="hidden sm:inline">Xoá đã chọn</span>
            </Button>
          </div>
        </div>
      )}

      {pageItems.length === 0 ? (
        <EmptyState title="Không có khoản chi nào" description="Thử đổi bộ lọc hoặc thêm khoản chi mới." />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-border/80 md:block">
            <table className="w-full text-sm">
              <thead className="eyebrow bg-muted/60 text-left">
                <tr>
                  {isAdmin && (
                    <th className="px-3 py-2">
                      <Checkbox
                        checked={pageIdsAllSelected}
                        onCheckedChange={(v) => toggleSelectAllOnPage(v === true)}
                        aria-label="Chọn tất cả khoản chi trong trang này"
                      />
                    </th>
                  )}
                  <th className="px-3 py-2 font-medium">Ngày</th>
                  {/* Dàn đều: Mô tả KHÔNG còn nhận hết phần dư (w-full) — mô tả
                      giờ tối đa 60 ký tự nên không cần 50% bề ngang như trước.
                      Chia theo % để mọi cột có khoảng thở đều nhau; Mô tả vẫn
                      rộng nhất (28%) vì là cột nội dung chính. */}
                  <th className="w-[28%] px-3 py-2 font-medium">Mô tả</th>
                  <th className="w-[14%] px-3 py-2 font-medium">Người trả</th>
                  <th className="w-[14%] px-3 py-2 text-right font-medium">Số tiền</th>
                  <th className="w-[14%] px-3 py-2 text-right font-medium">Trạng thái</th>
                  {/* Cột "Thao tác" chỉ có nghĩa với admin — người xem thường
                      (đã đăng xuất) không có nút nào để bấm, nên bỏ hẳn cột
                      thay vì để 1 cột rộng 127px trống trơn ở mép phải. */}
                  {isAdmin && <th className="px-3 py-2 text-right font-medium">Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((e) => (
                  <tr
                    key={e.id}
                    className="cursor-pointer border-t border-border/60 outline-none transition-colors hover:bg-accent/60 focus-visible:bg-accent/60"
                    tabIndex={0}
                    onClick={() => setDetailExpense(e)}
                    onKeyDown={(ev) => {
                      // Chỉ xử lý khi phím bấm đúng trên chính dòng này (focus bằng Tab) —
                      // không xử lý khi phím bấm nổi lên từ 1 phần tử con (input, nút...),
                      // kể cả từ dialog "Sửa khoản chi" portal ra ngoài: React theo dõi bong
                      // bóng sự kiện theo CÂY REACT chứ không theo cây DOM, nên phím Cách gõ
                      // trong ô nhập tên/số tiền món (bên trong dialog sửa, vốn là con của
                      // dòng này trong cây React) vẫn nổi lên tới đây nếu không chặn — trước
                      // đây làm dòng này tưởng nhầm là người dùng bấm Cách để mở chi tiết.
                      if (ev.target !== ev.currentTarget) return
                      if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault()
                        setDetailExpense(e)
                      }
                    }}
                  >
                    {isAdmin && (
                      <td className="px-3 py-2" onClick={(ev) => ev.stopPropagation()}>
                        <Checkbox
                          checked={selectedIds.has(e.id)}
                          onCheckedChange={(v) => toggleSelected(e.id, v === true)}
                          aria-label={`Chọn khoản chi "${e.description}"`}
                        />
                      </td>
                    )}
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{formatDate(e.date)}</td>
                    <td className="w-[28%] px-3 py-2">
                      <div className="truncate">{e.description}</div>
                    </td>
                    <td className="w-[14%] px-3 py-2"><div className="max-w-[160px] truncate">{memberName.get(e.payerId) ?? '?'}</div></td>
                    <td className="w-[14%] whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums">{formatCurrency(e.amount)}</td>
                    <td className="w-[14%] whitespace-nowrap px-3 py-2 text-right">
                      <ExpenseStatusBadge status={e.status} />
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2" onClick={(ev) => ev.stopPropagation()}>
                        <ExpenseRowActions expense={e} isAdmin={isAdmin} memberName={memberName} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: thanh "chọn tất cả" gọn — bảng desktop đã có ô tích ở
              header bảng (xem thead phía trên), nhưng bảng bị ẩn dưới md nên
              mobile cần thanh riêng. Ô tích = chọn hết trang hiện tại, bỏ tích =
              bỏ chọn hết. Nhãn "Đã chọn N" và 2 nút hành động hiện khi CÓ mục
              được chọn ở bất kỳ trang nào (mobile không dùng thanh đếm số riêng
              như desktop): "Bỏ chọn" để xoá lựa chọn mà không xoá dữ liệu,
              "Xoá" để xoá hàng loạt. Sang trang khác thì nút vẫn hiện, chỉ ô
              tích là tắt vì trang đó chưa được tích hết. */}
          {isAdmin && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 md:hidden">
              <label className="flex min-w-0 cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
                <Checkbox
                  checked={pageIdsAllSelected}
                  onCheckedChange={(v) => toggleSelectAllOnPage(v === true)}
                  aria-label="Chọn tất cả khoản chi trong trang này"
                />
                <span className="truncate">
                  {selectedIds.size > 0 ? `Đã chọn ${selectedIds.size}` : 'Chọn tất cả'}
                </span>
              </label>
              {selectedIds.size > 0 && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedIds(new Set())}
                    aria-label="Bỏ chọn tất cả"
                  >
                    Bỏ chọn
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    loading={bulkDeleting}
                    onClick={handleBulkDelete}
                    aria-label="Xoá đã chọn"
                  >
                    {!bulkDeleting && <Trash2 />}
                    Xoá
                  </Button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2 md:hidden">
            {pageItems.map((e) => (
              <div
                key={e.id}
                className="cursor-pointer rounded-xl border border-border/80 bg-card p-3.5 shadow-xs outline-none transition-colors hover:bg-accent/40 focus-visible:bg-accent/40"
                role="button"
                tabIndex={0}
                onClick={() => setDetailExpense(e)}
                onKeyDown={(ev) => {
                  // Xem giải thích ở bảng desktop phía trên — React bong bóng sự kiện
                  // theo cây React, không theo cây DOM, nên phải chặn theo target.
                  if (ev.target !== ev.currentTarget) return
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault()
                    setDetailExpense(e)
                  }
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    {isAdmin && (
                      <Checkbox
                        className="mt-0.5"
                        checked={selectedIds.has(e.id)}
                        onCheckedChange={(v) => toggleSelected(e.id, v === true)}
                        onClick={(ev) => ev.stopPropagation()}
                        aria-label={`Chọn khoản chi "${e.description}"`}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{e.description}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatDate(e.date)} · {memberName.get(e.payerId) ?? '?'} đã trả
                      </p>
                    </div>
                  </div>
                  <span className={cn('shrink-0 font-medium tabular-nums')}>{formatCurrency(e.amount)}</span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <ExpenseStatusBadge status={e.status} />
                  <ExpenseRowActions expense={e} isAdmin={isAdmin} memberName={memberName} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Pagination page={currentPage} pageCount={pageCount} onPageChange={setPage} />
      <BillViewerDialog src={billSrc} onOpenChange={(open) => !open && setBillSrc(null)} />
      <ExpenseDetailDialog
        expense={detailExpense}
        memberName={memberName}
        onOpenChange={(open) => !open && setDetailExpense(null)}
        onViewReceipt={setBillSrc}
      />
    </div>
  )
}

export { ExpenseTable }
