import { ArrowRight, ReceiptText, RotateCcw, Trash2 } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Pagination } from '@/components/ui/pagination'
import { SegmentedTabs } from '@/components/ui/segmented-tabs'
import { Spinner } from '@/components/ui/spinner'
import { useAppState } from '@/context/AppStateContext'
import { api } from '@/lib/api'
import { formatCurrency, formatDate } from '@/lib/format'
import type { TrashState } from '@/lib/types'
import { cn } from '@/lib/utils'
import { withViewTransition } from '@/lib/view-transition'
import { PurgeConfirmView } from './PurgeConfirmView'

// "2026-12-27T10:15:30.123Z" -> "27/12/2026 17:15" (giờ máy người dùng).
function formatDeletedAt(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

type Tab = 'expenses' | 'settlements'

// Số mục mỗi trang — cùng cỡ với bảng khoản chi/thanh toán (PAGE_SIZE ở
// ExpenseTable/SettlementTable) để thùng rác dài không kéo modal lê thê.
const PAGE_SIZE = 10

// Mục tiêu đang chờ xác nhận xoá vĩnh viễn — 1 mục (bấm icon trên dòng) hoặc
// nhiều mục (thanh hành động gộp). Khi có giá trị, dialog hiện màn xác nhận
// riêng thay cho danh sách (không mở thêm modal đè lên).
interface PurgeTarget {
  kind: Tab
  ids: string[]
  title: string
  /** Chi tiết mục sắp xoá — cùng format với các modal xác nhận khác. */
  items: { label: string; value: React.ReactNode }[]
}

// Thùng rác: khoản chi/thanh toán đã xoá mềm — khôi phục hoặc xoá vĩnh viễn.
// Chỉ admin thấy nút (chỉ admin mới có quyền xoá). Nội dung tải riêng qua
// GET /api/trash mỗi lần mở dialog (không nằm trong AppState để state chính
// không phình thêm dữ liệu hiếm dùng).
//
// Chọn nhiều: mỗi dòng có ô tích, hàng đầu có "chọn tất cả trong tab"; khi có
// mục được chọn thì hiện thanh hành động gộp (khôi phục / xoá vĩnh viễn) —
// gọi song song các endpoint lẻ sẵn có rồi tải lại, không cần API mới.
function TrashDialog() {
  const { state, refetch } = useAppState()
  const [open, setOpen] = React.useState(false)
  const [tab, setTab] = React.useState<Tab>('expenses')
  const [trash, setTrash] = React.useState<TrashState | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [purge, setPurge] = React.useState<PurgeTarget | null>(null)
  const [page, setPage] = React.useState(1)
  // Lỗi thao tác hàng loạt (khôi phục / xoá) hiện trong dialog — banner đầu
  // trang nằm SAU lớp phủ modal nên người dùng không thấy.
  const [bulkError, setBulkError] = React.useState<string | null>(null)

  const loadTrash = React.useCallback(async () => {
    setLoading(true)
    try {
      setTrash(await api.getTrash())
    } catch (err) {
      console.error(err)
      setTrash(null)
    } finally {
      setLoading(false)
    }
  }, [])

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      // Reset khi MỞ (không phải khi đóng — reset lúc đóng làm nội dung đổi
      // giữa lúc fade-out nên thấy nháy, đã đo ở ManageDialog).
      // setPurge(null) là bắt buộc: thiếu nó thì thoát màn "Xoá vĩnh viễn?"
      // bằng Escape rồi mở lại vẫn thấy đúng màn xác nhận đó (đã đo).
      setSelected(new Set())
      setPage(1)
      setPurge(null)
      setBulkError(null)
      loadTrash()
    }
  }

  if (!state?.isAdmin) return null

  const memberName = new Map(state.members.map((m) => [m.id, m.name]))
  const expenseCount = trash?.expenses.length ?? 0
  const settlementCount = trash?.settlements.length ?? 0

  // Phân trang theo tab đang xem. currentPage kẹp lại theo pageCount để sau khi
  // khôi phục/xoá vĩnh viễn hết mục của trang cuối, danh sách không bị trống
  // trơn trong khi vẫn còn mục ở trang trước.
  const tabItems = tab === 'expenses' ? (trash?.expenses ?? []) : (trash?.settlements ?? [])
  const pageCount = Math.max(1, Math.ceil(tabItems.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageStart = (currentPage - 1) * PAGE_SIZE
  const pageExpenses = (trash?.expenses ?? []).slice(pageStart, pageStart + PAGE_SIZE)
  const pageSettlements = (trash?.settlements ?? []).slice(pageStart, pageStart + PAGE_SIZE)

  const currentIds = tabItems.map((item) => item.id)
  const pageIds = currentIds.slice(pageStart, pageStart + PAGE_SIZE)
  // "Chọn tất cả" chỉ tích các mục ĐANG THẤY (trang hiện tại) — xoá vĩnh viễn
  // không hoàn tác được, không nên chọn hộ cả những mục người dùng chưa nhìn
  // thấy ở trang khác. Mục đã chọn ở trang khác vẫn giữ và vẫn hiện ở nhãn
  // "Đã chọn N" để khôi phục/xoá hàng loạt được như trước.
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id))

  const switchTab = (next: Tab) => {
    withViewTransition(() => {
      setTab(next)
      setSelected(new Set())
      setPage(1)
      setBulkError(null)
    })
  }

  const toggleOne = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const toggleAll = (checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of pageIds) {
        if (checked) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }

  // Chạy 1 loạt thao tác song song rồi tải lại cả state chính lẫn thùng rác.
  const runBulkIds = async (ids: string[], fn: (id: string) => Promise<unknown>) => {
    if (ids.length === 0) return
    setBusy(true)
    setBulkError(null)
    try {
      await Promise.all(ids.map((id) => fn(id)))
      await Promise.all([refetch(), loadTrash()])
      setSelected(new Set())
    } catch (err) {
      // Một mục lỗi (vd đã bị xoá ở tab khác) vẫn tải lại để thấy trạng thái
      // thật, kèm thông báo — trước đây lỗi chỉ nằm trong console.
      setBulkError(err instanceof Error ? err.message : 'Không thực hiện được thao tác')
      await Promise.all([refetch(), loadTrash()])
    } finally {
      setBusy(false)
    }
  }

  const runBulk = (fn: (id: string) => Promise<unknown>) => runBulkIds(Array.from(selected), fn)

  const handleBulkRestore = () => {
    if (tab === 'expenses') runBulk((id) => api.restoreExpense(id))
    else runBulk((id) => api.restoreSettlement(id))
  }

  // Xoá vĩnh viễn nhiều mục: mở màn xác nhận riêng trong dialog (không dùng
  // hộp confirm chung nữa) để có nút "←" quay lại danh sách thùng rác.
  const handleBulkPurge = () => {
    const n = selected.size
    if (n === 0) return
    setPurge({
      kind: tab,
      ids: Array.from(selected),
      title: `Xoá vĩnh viễn ${n} mục?`,
      items: [
        { label: 'Loại', value: tab === 'expenses' ? 'Khoản chi' : 'Thanh toán' },
        { label: 'Số mục', value: `${n} mục đã chọn` },
      ],
    })
  }

  // Xoá vĩnh viễn 1 mục từ icon trên dòng — cùng màn xác nhận riêng.
  const openPurgeExpense = (e: TrashState['expenses'][number]) => {
    setPurge({
      kind: 'expenses',
      ids: [e.id],
      title: 'Xoá vĩnh viễn?',
      // Thứ tự khớp cột bảng khoản chi: Ngày · Mô tả · Người trả · Số tiền.
      items: [
        { label: 'Ngày', value: formatDate(e.date) },
        { label: 'Mô tả', value: e.description },
        { label: 'Người trả', value: memberName.get(e.payerId) ?? '?' },
        { label: 'Số tiền', value: formatCurrency(e.amount) },
      ],
    })
  }

  const openPurgeSettlement = (s: TrashState['settlements'][number]) => {
    setPurge({
      kind: 'settlements',
      ids: [s.id],
      title: 'Xoá vĩnh viễn?',
      // Thứ tự khớp cột bảng thanh toán: Ngày · Người trả · Người nhận · Số tiền.
      items: [
        { label: 'Ngày', value: formatDate(s.date) },
        { label: 'Người trả', value: memberName.get(s.fromId) ?? '?' },
        { label: 'Người nhận', value: memberName.get(s.toId) ?? '?' },
        { label: 'Số tiền', value: formatCurrency(s.amount) },
      ],
    })
  }

  const confirmPurge = async () => {
    if (!purge) return
    const { kind, ids } = purge
    await runBulkIds(ids, (id) => (kind === 'expenses' ? api.purgeExpense(id) : api.purgeSettlement(id)))
    setPurge(null)
  }

  // Nút hành động chỉ có icon (bỏ chữ) — nhãn đầy đủ nằm ở aria-label/title.
  const iconAction = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    destructive = false
  ) => (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={onClick}
      className={destructive ? 'size-8 text-destructive hover:bg-destructive/10 hover:text-destructive' : 'size-8'}
    >
      {icon}
    </Button>
  )

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Thùng rác" title="Thùng rác">
          <Trash2 />
        </Button>
      </DialogTrigger>
      {/* vt-body: đổi tab Khoản chi <-> Thanh toán cross-fade thay vì đổi
          nội dung giật cục. Màn xoá vĩnh viễn dùng bề ngang hẹp mặc định
          (max-w-lg) cho GIỐNG các màn con ở dialog khác. */}
      {/* hideClose ở màn xoá vĩnh viễn (đáy đã có "Huỷ"); danh sách thùng rác
          vẫn giữ X vì là modal chỉ để xem/thao tác, không có nút Huỷ. */}
      <DialogContent
        className={cn('vt-body', !purge && 'max-w-2xl')}
        hideClose={!!purge}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        {purge ? (
          <PurgeConfirmView
            title={purge.title}
            items={purge.items}
            onBack={() => setPurge(null)}
            onConfirm={confirmPurge}
          />
        ) : (
          <>
            <DialogHeader className="min-w-0">
              <DialogTitle className="flex items-center gap-2">
                <Trash2 className="size-4 text-muted-foreground" aria-hidden="true" />
                Thùng rác
              </DialogTitle>
              <DialogDescription className="min-w-0 truncate">
                <span className="sm:hidden">Khôi phục hoặc xoá vĩnh viễn.</span>
                <span className="hidden sm:inline">Khoản đã xoá vẫn còn ở đây — khôi phục được hoặc xoá vĩnh viễn.</span>
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-3">
              <SegmentedTabs
                label="Loại dữ liệu"
                value={tab}
                onValueChange={switchTab}
                items={[
                  { value: 'expenses', label: 'Khoản chi', count: expenseCount },
                  { value: 'settlements', label: 'Thanh toán', count: settlementCount },
                ]}
              />

              {bulkError && (
                <Alert variant="destructive" size="sm">
                  <AlertDescription>{bulkError}</AlertDescription>
                </Alert>
              )}

          {loading ? (
            <div className="flex h-24 items-center justify-center">
              <Spinner label="Đang tải thùng rác..." />
            </div>
          ) : !trash ? (
            <ErrorState
              title="Không tải được thùng rác"
              description="Kiểm tra kết nối rồi thử lại."
              action={
                <Button type="button" size="sm" variant="outline" onClick={loadTrash}>
                  Thử lại
                </Button>
              }
            />
          ) : currentIds.length === 0 ? (
            tab === 'expenses' ? (
              <EmptyState icon={ReceiptText} title="Thùng rác trống" description="Chưa có khoản chi nào bị xoá." />
            ) : (
              <EmptyState title="Thùng rác trống" description="Chưa có thanh toán nào bị xoá." />
            )
          ) : (
            <>
              {/* Thanh chọn nhiều: chọn tất cả + hành động gộp */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={(v) => toggleAll(v === true)}
                    aria-label="Chọn tất cả trang này"
                  />
                  {selected.size > 0 ? `Đã chọn ${selected.size}` : 'Chọn tất cả'}
                </label>
                {selected.size > 0 && (
                  <div className="flex items-center gap-1.5">
                    {iconAction('Khôi phục mục đã chọn', <RotateCcw className="size-4" />, handleBulkRestore)}
                    {iconAction(
                      'Xoá vĩnh viễn mục đã chọn',
                      <Trash2 className="size-4" />,
                      handleBulkPurge,
                      true
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col divide-y rounded-lg border border-border/70">
                {tab === 'expenses'
                  ? pageExpenses.map((e) => (
                      <div key={e.id} className="flex items-center gap-2.5 px-3 py-2.5">
                        <Checkbox
                          checked={selected.has(e.id)}
                          onCheckedChange={(v) => toggleOne(e.id, v === true)}
                          aria-label={`Chọn khoản chi ${e.description}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium" title={e.description}>
                            {e.description}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {formatCurrency(e.amount)} · {memberName.get(e.payerId) ?? '?'} đã trả · Xoá lúc{' '}
                            {formatDeletedAt(e.deletedAt)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {iconAction('Khôi phục', <RotateCcw className="size-4" />, () => {
                            runBulkIds([e.id], (id) => api.restoreExpense(id))
                          })}
                          {iconAction('Xoá vĩnh viễn', <Trash2 className="size-4" />, () => openPurgeExpense(e), true)}
                        </div>
                      </div>
                    ))
                  : pageSettlements.map((s) => (
                      <div key={s.id} className="flex items-center gap-2.5 px-3 py-2.5">
                        <Checkbox
                          checked={selected.has(s.id)}
                          onCheckedChange={(v) => toggleOne(s.id, v === true)}
                          aria-label={`Chọn thanh toán ${memberName.get(s.fromId) ?? '?'} trả cho ${memberName.get(s.toId) ?? '?'}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                            <span className="min-w-0 truncate">{memberName.get(s.fromId) ?? '?'}</span>
                            <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span className="min-w-0 truncate">{memberName.get(s.toId) ?? '?'}</span>
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {formatCurrency(s.amount)} · Xoá lúc {formatDeletedAt(s.deletedAt)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {iconAction('Khôi phục', <RotateCcw className="size-4" />, () => {
                            runBulkIds([s.id], (id) => api.restoreSettlement(id))
                          })}
                          {iconAction('Xoá vĩnh viễn', <Trash2 className="size-4" />, () => openPurgeSettlement(s), true)}
                        </div>
                      </div>
                    ))}
              </div>

              <Pagination page={currentPage} pageCount={pageCount} onPageChange={setPage} />
            </>
          )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export { TrashDialog }
