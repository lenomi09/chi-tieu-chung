import { AlertTriangle, Check, ChevronDown, ListChecks, Pencil, SlidersHorizontal, Trash2, X } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDetails } from '@/components/ui/confirm-details'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAppState } from '@/context/AppStateContext'
import { api } from '@/lib/api'
import { dateToIso, formatCurrency, formatDate } from '@/lib/format'
import type { Member, RequestStatus, Settlement } from '@/lib/types'
import { cn } from '@/lib/utils'
import { SettlementDetailDialog } from './SettlementDetailDialog'

const PAGE_SIZE = 10

const statusLabel: Record<RequestStatus, string> = {
  approved: 'Đã duyệt',
  pending: 'Chờ duyệt',
  rejected: 'Từ chối',
}
const statusVariant: Record<RequestStatus, 'success' | 'warning' | 'destructive'> = {
  approved: 'success',
  pending: 'warning',
  rejected: 'destructive',
}

// Chỉ cho sửa NGÀY (xem lý do ở server/routes/settlements.js) — không cho sửa
// người trả/người nhận/số tiền, để giữ đúng nguyên tắc "số tiền luôn tự khớp
// đúng nợ lúc bấm Đã trả" (DebtRow.tsx), tránh mở lại đường gõ tay gây lệch số.
function EditSettlementDateDialog({
  settlement,
  onOpenChange,
}: {
  settlement: Settlement | null
  onOpenChange: (open: boolean) => void
}) {
  const { mutate } = useAppState()
  const [date, setDate] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  // Lỗi hiện ngay trong hộp sửa ngày (banner đầu trang bị lớp phủ modal che).
  const [saveError, setSaveError] = React.useState<string | null>(null)

  React.useEffect(() => {
    setDate(settlement?.date ?? '')
    setSaveError(null)
  }, [settlement])

  const handleSave = async () => {
    if (!settlement || !date) return
    setSaving(true)
    setSaveError(null)
    try {
      await mutate(() => api.updateSettlementDate(settlement.id, date))
      onOpenChange(false)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Không lưu được ngày thanh toán')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!settlement} onOpenChange={onOpenChange}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        {settlement && (
          <>
            <DialogHeader>
              <DialogTitle>Sửa ngày thanh toán</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <DatePicker value={date} onChange={setDate} placeholder="Chọn ngày" aria-label="Ngày thanh toán" />
              {saveError && (
                <Alert variant="destructive" size="sm">
                  <AlertDescription>{saveError}</AlertDescription>
                </Alert>
              )}
              <Button type="button" loading={saving} disabled={!date} onClick={handleSave}>
                Lưu
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

// Nút duyệt/từ chối tách riêng khỏi nhóm thao tác: mobile cần đặt 2 nút này
// BÊN TRÁI badge trạng thái ("Chờ duyệt"), còn sửa/xoá vẫn nằm bên phải. Tách
// component để không phải render trùng và mỗi nhóm tự quản trạng thái bận.
function SettlementApproveActions({ settlement, isAdmin }: { settlement: Settlement; isAdmin: boolean }) {
  const { mutate, notify } = useAppState()
  const [busy, setBusy] = React.useState(false)

  if (!isAdmin || settlement.status !== 'pending') return null

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      // Banner đầu trang — trước đây duyệt/từ chối lỗi chỉ nằm trong console.
      notify(err instanceof Error ? err.message : 'Không thực hiện được thao tác')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-1" onClick={(ev) => ev.stopPropagation()}>
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7 hover:text-success"
        disabled={busy}
        aria-label="Duyệt thanh toán"
        onClick={() => run(() => mutate(() => api.approveSettlementRequest(settlement.id)))}
      >
        <Check className="size-3.5" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7 hover:text-destructive"
        disabled={busy}
        aria-label="Từ chối thanh toán"
        onClick={() => run(() => mutate(() => api.rejectSettlementRequest(settlement.id)))}
      >
        <X className="size-3.5" />
      </Button>
    </div>
  )
}

function SettlementRowActions({
  settlement,
  isAdmin,
  memberName,
}: {
  settlement: Settlement
  isAdmin: boolean
  memberName: Map<string, string>
}) {
  const { mutate, notify } = useAppState()
  const confirm = useConfirm()
  const [busy, setBusy] = React.useState(false)
  const [editing, setEditing] = React.useState(false)

  if (!isAdmin) return null

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không thực hiện được thao tác')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center justify-end gap-1" onClick={(ev) => ev.stopPropagation()}>
      <SettlementApproveActions settlement={settlement} isAdmin={isAdmin} />
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7"
        aria-label="Sửa ngày thanh toán"
        onClick={() => setEditing(true)}
      >
        <Pencil className="size-3.5" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7 hover:text-destructive"
        disabled={busy}
        aria-label="Xoá thanh toán"
        onClick={async () => {
          const ok = await confirm({
            title: 'Xoá thanh toán này?',
            // Thứ tự dòng khớp ĐÚNG thứ tự cột của bảng thanh toán từ trái sang
            // phải (Ngày · Người trả · Người nhận · Số tiền).
            content: (
              <ConfirmDetails
                items={[
                  { label: 'Ngày', value: formatDate(settlement.date) },
                  { label: 'Người trả', value: memberName.get(settlement.fromId) ?? '?' },
                  { label: 'Người nhận', value: memberName.get(settlement.toId) ?? '?' },
                  { label: 'Số tiền', value: formatCurrency(settlement.amount) },
                ]}
              />
            ),
            confirmLabel: 'Xoá',
            destructive: true,
          })
          if (!ok) return
          run(() => mutate(() => api.deleteSettlement(settlement.id)))
        }}
      >
        <Trash2 className="size-3.5" />
      </Button>
      <EditSettlementDateDialog settlement={editing ? settlement : null} onOpenChange={setEditing} />
    </div>
  )
}

interface SettlementTableProps {
  settlements: Settlement[]
  members: Member[]
  isAdmin: boolean
}

function SettlementTable({ settlements, members, isAdmin }: SettlementTableProps) {
  const [fromFilter, setFromFilter] = React.useState('all')
  const [toFilter, setToFilter] = React.useState('all')
  const [statusFilter, setStatusFilter] = React.useState('all')
  const [matchFilter, setMatchFilter] = React.useState('all')
  const [dateFrom, setDateFrom] = React.useState('')
  const [dateTo, setDateTo] = React.useState('')
  // Mobile: bộ lọc mặc định THU GỌN — 6 control xếp dọc chiếm 345px (42% màn
  // hình 814px). Từ sm trở lên luôn mở vì có đủ chỗ (3 cột).
  const [filtersOpen, setFiltersOpen] = React.useState(false)
  const [page, setPage] = React.useState(1)
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set())
  const [bulkDeleting, setBulkDeleting] = React.useState(false)
  const [detailSettlement, setDetailSettlement] = React.useState<Settlement | null>(null)
  const { refetch, notify } = useAppState()
  const confirm = useConfirm()
  const memberName = React.useMemo(() => new Map(members.map((m) => [m.id, m.name])), [members])

  const filtered = React.useMemo(
    () =>
      settlements.filter((s) => {
        if (fromFilter !== 'all' && s.fromId !== fromFilter) return false
        if (toFilter !== 'all' && s.toId !== toFilter) return false
        if (statusFilter !== 'all' && s.status !== statusFilter) return false
        // matches: null = không tìm thấy khoản nợ tương ứng (không xếp vào
        // "khớp" hay "chưa khớp" vì chưa xác định được số nợ thực tế).
        if (matchFilter === 'mismatch' && s.matches !== false) return false
        if (matchFilter === 'match' && s.matches !== true) return false
        if (dateFrom && s.date < dateFrom) return false
        if (dateTo && s.date > dateTo) return false
        return true
      }),
    [settlements, fromFilter, toFilter, statusFilter, matchFilter, dateFrom, dateTo]
  )
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  React.useEffect(() => {
    setPage(1)
    setSelectedIds(new Set())
  }, [fromFilter, toFilter, statusFilter, matchFilter, dateFrom, dateTo])

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const pageIdsAllSelected = pageItems.length > 0 && pageItems.every((s) => selectedIds.has(s.id))
  const toggleSelectAllOnPage = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const s of pageItems) {
        if (checked) next.add(s.id)
        else next.delete(s.id)
      }
      return next
    })
  }

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds)
    const ok = await confirm({
      title: `Xoá ${ids.length} thanh toán đã chọn?`,
      confirmLabel: 'Xoá tất cả',
      destructive: true,
    })
    if (!ok) return
    setBulkDeleting(true)
    try {
      // Xoá song song (mỗi thanh toán là 1 dòng độc lập, không tranh chấp
      // nhau) rồi tải lại state 1 lần — giống hệt cách làm ở ExpenseTable.
      await Promise.all(ids.map((id) => api.deleteSettlement(id)))
      await refetch()
      setSelectedIds(new Set())
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Không xoá được thanh toán đã chọn')
      await refetch()
    } finally {
      setBulkDeleting(false)
    }
  }

  const hasActiveFilter =
    fromFilter !== 'all' ||
    toFilter !== 'all' ||
    statusFilter !== 'all' ||
    matchFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== ''
  const clearFilters = () => {
    setFromFilter('all')
    setToFilter('all')
    setStatusFilter('all')
    setMatchFilter('all')
    setDateFrom('')
    setDateTo('')
  }
  // Số bộ lọc đang bật — hiện thành badge cạnh nhãn "Bộ lọc" để khi thu gọn
  // trên mobile vẫn biết đang lọc mấy điều kiện mà không cần mở ra xem.
  const activeFilterCount = [
    fromFilter !== 'all',
    toFilter !== 'all',
    statusFilter !== 'all',
    matchFilter !== 'all',
    dateFrom !== '',
    dateTo !== '',
  ].filter(Boolean).length

  return (
    <div className="flex flex-col gap-3">
      <div
        className={cn(
          'flex flex-col rounded-xl border border-border/60 bg-muted/25',
          // Padding KHÔNG đổi theo trạng thái: nếu đổi (p-2 <-> p-3) thì chữ
          // "Bộ lọc" bị dịch 4px mỗi lần bấm. Khoảng cách header -> panel dồn
          // vào pt của grid bên trong (bị clip khi thu gọn) nên header đứng yên.
          // Padding NGANG px-3 (12px) phải bằng các box bên dưới để nội dung
          // thẳng hàng dọc theo mép trái; padding DỌC giữ py-2 (8px) để khối
          // thu gọn vẫn thấp.
          'gap-0 px-3 py-2 sm:gap-3 sm:p-3'
        )}
      >
        {/* Bấm vào CẢ thanh "Bộ lọc" để mở/thu gọn, không chỉ nút mũi tên —
            thanh này là vùng chạm cao 40px trên mobile. Nút "Xoá bộ lọc" bên
            trong chặn bong bóng để bấm nó không bị hiểu là bấm thanh.
            Không dùng lề âm: để nội dung header trùng đúng mép padding của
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
              aria-controls="settlement-filter-panel"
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
            nên panel bị ép grid-rows-[1fr].
            Mobile: 2 cột để "Từ ngày"/"Đến ngày" và các select ngắn nằm cạnh
            nhau thay vì mỗi cái 1 hàng 40px. */}
        <div
          id="settlement-filter-panel"
          className={cn(
            'grid transition-[grid-template-rows] duration-base ease-standard',
            filtersOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] sm:grid-rows-[1fr]'
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="grid grid-cols-2 gap-2.5 pt-3 sm:pt-0 lg:grid-cols-3">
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
          <Select value={fromFilter} onValueChange={setFromFilter}>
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
          <Select value={toFilter} onValueChange={setToFilter}>
            <SelectTrigger aria-label="Lọc theo người được trả">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả người được trả</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label="Lọc theo trạng thái">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              <SelectItem value="approved">Đã duyệt</SelectItem>
              <SelectItem value="pending">Chờ duyệt</SelectItem>
              <SelectItem value="rejected">Từ chối</SelectItem>
            </SelectContent>
          </Select>
          <Select value={matchFilter} onValueChange={setMatchFilter}>
            <SelectTrigger aria-label="Lọc theo khớp số nợ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi khoản nợ</SelectItem>
              <SelectItem value="mismatch">Chưa khớp số nợ</SelectItem>
              <SelectItem value="match">Khớp đúng số nợ</SelectItem>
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
        <div className="hidden flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/[0.07] px-3 py-2 shadow-xs sm:flex">
          <span className="flex items-center gap-2 text-sm font-medium">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold tabular-nums text-primary-foreground">
              {selectedIds.size}
            </span>
            <ListChecks className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="hidden min-w-0 truncate sm:inline">thanh toán đã chọn</span>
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
        <EmptyState title="Chưa có thanh toán nào" description="Ghi nhận thanh toán đầu tiên ở bên dưới." />
      ) : (
        <>
          {/* Desktop/tablet: BẢNG giống bảng Khoản chi — cột theo thứ tự
              Ngày · Mô tả · Số tiền · Trạng thái (thêm ô tích và cột Thao tác
              khi là admin). "Mô tả" ở đây là "A trả cho B". Bảng chỉ hiện từ md
              trở lên như bảng khoản chi, vì dưới md 5-6 cột sẽ bị bóp chữ. */}
          <div className="hidden overflow-x-auto rounded-xl border border-border/80 md:block">
            <table className="w-full text-sm">
              <thead className="eyebrow bg-muted/60 text-left">
                <tr>
                  {isAdmin && (
                    <th className="px-3 py-2">
                      <Checkbox
                        checked={pageIdsAllSelected}
                        onCheckedChange={(v) => toggleSelectAllOnPage(v === true)}
                        aria-label="Chọn tất cả thanh toán trong trang này"
                      />
                    </th>
                  )}
                  <th className="px-3 py-2 font-medium">Ngày</th>
                  {/* Thẳng hàng với bảng Khoản chi. Bảng khoản chi chia:
                      Ngày(11%) · Mô tả(28%) · Người trả(14%) · Số tiền(14%) ·
                      Trạng thái(14%). Ở đây hai cột tên chia đúng khoảng 42%
                      đó — Người trả(28%) nằm dưới Mô tả, Người nhận(14%) nằm
                      dưới Người trả — nên Người nhận thẳng hàng dọc với Người
                      trả của bảng khoản chi, và Số tiền / Trạng thái / Thao tác
                      cũng thẳng hàng ở cả hai bảng. */}
                  <th className="w-[28%] px-3 py-2 font-medium">Người trả</th>
                  <th className="w-[14%] px-3 py-2 font-medium">Người nhận</th>
                  <th className="w-[14%] px-3 py-2 text-right font-medium">Số tiền</th>
                  <th className="w-[14%] px-3 py-2 text-right font-medium">Trạng thái</th>
                  {isAdmin && <th className="px-3 py-2 text-right font-medium">Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((s) => (
                  <tr
                    key={s.id}
                    className="cursor-pointer border-t border-border/60 outline-none transition-colors hover:bg-accent/60 focus-visible:bg-accent/60"
                    tabIndex={0}
                    onClick={() => setDetailSettlement(s)}
                    onKeyDown={(ev) => {
                      // Chỉ xử lý khi phím bấm đúng trên chính dòng này (focus
                      // bằng Tab) — không xử lý khi phím nổi lên từ phần tử con
                      // (nút trong ô thao tác), cùng lý do như bảng khoản chi.
                      if (ev.target !== ev.currentTarget) return
                      if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault()
                        setDetailSettlement(s)
                      }
                    }}
                  >
                    {isAdmin && (
                      <td className="px-3 py-2" onClick={(ev) => ev.stopPropagation()}>
                        <Checkbox
                          checked={selectedIds.has(s.id)}
                          onCheckedChange={(v) => toggleSelected(s.id, v === true)}
                          aria-label={`Chọn thanh toán ${memberName.get(s.fromId) ?? '?'} trả ${memberName.get(s.toId) ?? '?'}`}
                        />
                      </td>
                    )}
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{formatDate(s.date)}</td>
                    {/* Icon cảnh báo lệch gắn với NGƯỜI TRẢ — người đã trả số
                        tiền không khớp nợ thực tế lúc đó. */}
                    <td className="w-[28%] px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <div className="max-w-[160px] min-w-0 truncate font-medium">{memberName.get(s.fromId) ?? '?'}</div>
                        {s.matches === false && (
                          <AlertTriangle
                            className="size-3.5 shrink-0 text-warning"
                            aria-label="Chưa khớp số nợ thực tế"
                          />
                        )}
                      </div>
                    </td>
                    <td className="w-[14%] px-3 py-2">
                      <div className="min-w-0 truncate font-medium">{memberName.get(s.toId) ?? '?'}</div>
                    </td>
                    <td className="w-[14%] whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums">
                      {formatCurrency(s.amount)}
                    </td>
                    <td className="w-[14%] whitespace-nowrap px-3 py-2 text-right">
                      <Badge variant={statusVariant[s.status]}>{statusLabel[s.status]}</Badge>
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2" onClick={(ev) => ev.stopPropagation()}>
                        <SettlementRowActions settlement={s} isAdmin={isAdmin} memberName={memberName} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: thanh "chọn tất cả" gọn (label desktop ở trên bị ẩn dưới
              sm). Ô tích = chọn hết trang hiện tại, bỏ tích = bỏ chọn hết. Nhãn
              "Đã chọn N" và 2 nút hành động hiện khi CÓ mục được chọn ở bất kỳ
              trang nào (mobile không dùng thanh đếm số riêng như desktop):
              "Bỏ chọn" để xoá lựa chọn mà không xoá dữ liệu, "Xoá" để xoá hàng
              loạt. Sang trang khác thì nút vẫn hiện, chỉ ô tích là tắt vì trang
              đó chưa được tích hết. */}
          {isAdmin && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 sm:hidden">
              <label className="flex min-w-0 cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
                <Checkbox
                  checked={pageIdsAllSelected}
                  onCheckedChange={(v) => toggleSelectAllOnPage(v === true)}
                  aria-label="Chọn tất cả thanh toán trong trang này"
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

          {/* Mobile: bố cục giống bảng Khoản chi — tên ở trên, NGÀY xuống dưới
              tên, hàng cuối là trạng thái bên trái + toàn bộ thao tác (duyệt /
              từ chối / sửa / xoá) bên phải. Trước đây ngày và trạng thái nằm
              chung hàng cuối, còn nút duyệt/từ chối đứng riêng bên trái badge. */}
          <div className="flex flex-col gap-2 sm:hidden">
            {pageItems.map((s) => (
              <div
                key={s.id}
                className="cursor-pointer rounded-xl border border-border/80 bg-card p-3.5 shadow-xs outline-none transition-colors hover:bg-accent/40 focus-visible:bg-accent/40"
                role="button"
                tabIndex={0}
                onClick={() => setDetailSettlement(s)}
                onKeyDown={(ev) => {
                  if (ev.target !== ev.currentTarget) return
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault()
                    setDetailSettlement(s)
                  }
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    {isAdmin && (
                      <Checkbox
                        className="mt-0.5"
                        checked={selectedIds.has(s.id)}
                        onCheckedChange={(v) => toggleSelected(s.id, v === true)}
                        onClick={(ev) => ev.stopPropagation()}
                        aria-label={`Chọn thanh toán ${memberName.get(s.fromId) ?? '?'} trả ${memberName.get(s.toId) ?? '?'}`}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {/* Icon cảnh báo lệch KHÔNG đặt ở đây trên mobile nữa —
                            nó xuống cạnh badge trạng thái ở hàng dưới (xem
                            bên dưới), để hàng tên không bị ngắt dòng. */}
                        <p className="min-w-0 truncate text-sm">
                          <span className="font-medium">{memberName.get(s.fromId) ?? '?'}</span>{' '}
                          trả cho <span className="font-medium">{memberName.get(s.toId) ?? '?'}</span>
                        </p>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">Ngày thanh toán: {formatDate(s.date)}</p>
                    </div>
                  </div>
                  <span className="shrink-0 font-medium tabular-nums">{formatCurrency(s.amount)}</span>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Badge variant={statusVariant[s.status]}>{statusLabel[s.status]}</Badge>
                    {/* Mobile: icon cảnh báo lệch nằm NGAY BÊN PHẢI badge trạng
                        thái duyệt — trước đây nó chen vào giữa câu "A trả cho B"
                        làm câu tên bị ngắt/cắt cụt trên màn hẹp. */}
                    {s.matches === false && (
                      <AlertTriangle
                        className="size-3.5 shrink-0 text-warning"
                        aria-label="Chưa khớp số nợ thực tế"
                      />
                    )}
                  </div>
                  <SettlementRowActions settlement={s} isAdmin={isAdmin} memberName={memberName} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Pagination page={currentPage} pageCount={pageCount} onPageChange={setPage} />
      <SettlementDetailDialog
        settlement={detailSettlement}
        memberName={memberName}
        isAdmin={isAdmin}
        onOpenChange={(open) => !open && setDetailSettlement(null)}
      />
    </div>
  )
}

export { SettlementTable }
