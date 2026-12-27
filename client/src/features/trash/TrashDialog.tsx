import { ArrowRight, ReceiptText, RotateCcw, Trash2 } from 'lucide-react'
import * as React from 'react'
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
import { Spinner } from '@/components/ui/spinner'
import { useAppState } from '@/context/AppStateContext'
import { api } from '@/lib/api'
import { formatCurrency } from '@/lib/format'
import type { TrashState } from '@/lib/types'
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

// Mục tiêu đang chờ xác nhận xoá vĩnh viễn — 1 mục (bấm icon trên dòng) hoặc
// nhiều mục (thanh hành động gộp). Khi có giá trị, dialog hiện màn xác nhận
// riêng thay cho danh sách (không mở thêm modal đè lên).
interface PurgeTarget {
  kind: Tab
  ids: string[]
  title: string
  subtitle: string
  amount?: number
  count: number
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
      setSelected(new Set())
      loadTrash()
    }
  }

  if (!state?.isAdmin) return null

  const memberName = new Map(state.members.map((m) => [m.id, m.name]))
  const expenseCount = trash?.expenses.length ?? 0
  const settlementCount = trash?.settlements.length ?? 0

  const currentIds = tab === 'expenses' ? (trash?.expenses.map((e) => e.id) ?? []) : (trash?.settlements.map((s) => s.id) ?? [])
  const allSelected = currentIds.length > 0 && currentIds.every((id) => selected.has(id))

  const switchTab = (next: Tab) => {
    setTab(next)
    setSelected(new Set())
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
    setSelected(checked ? new Set(currentIds) : new Set())
  }

  // Chạy 1 loạt thao tác song song rồi tải lại cả state chính lẫn thùng rác.
  const runBulkIds = async (ids: string[], fn: (id: string) => Promise<unknown>) => {
    if (ids.length === 0) return
    setBusy(true)
    try {
      await Promise.all(ids.map((id) => fn(id)))
      await Promise.all([refetch(), loadTrash()])
      setSelected(new Set())
    } catch (err) {
      console.error(err)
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
      subtitle: `${n} mục đã chọn`,
      count: n,
    })
  }

  // Xoá vĩnh viễn 1 mục từ icon trên dòng — cùng màn xác nhận riêng.
  const openPurgeExpense = (e: TrashState['expenses'][number]) => {
    setPurge({
      kind: 'expenses',
      ids: [e.id],
      title: 'Xoá vĩnh viễn?',
      subtitle: e.description,
      amount: e.amount,
      count: 1,
    })
  }

  const openPurgeSettlement = (s: TrashState['settlements'][number]) => {
    setPurge({
      kind: 'settlements',
      ids: [s.id],
      title: 'Xoá vĩnh viễn?',
      subtitle: `${memberName.get(s.fromId) ?? '?'} trả cho ${memberName.get(s.toId) ?? '?'}`,
      amount: s.amount,
      count: 1,
    })
  }

  const confirmPurge = async () => {
    if (!purge) return
    const { kind, ids } = purge
    await runBulkIds(ids, (id) => (kind === 'expenses' ? api.purgeExpense(id) : api.purgeSettlement(id)))
    setPurge(null)
  }

  const tabButton = (value: Tab, label: string, count: number) => (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      aria-pressed={tab === value}
      onClick={() => switchTab(value)}
      className={
        tab === value
          ? 'bg-card font-medium text-foreground shadow-xs hover:bg-card'
          : 'text-muted-foreground hover:bg-accent'
      }
    >
      {label}
      <span className="rounded-full bg-muted px-1.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
        {count}
      </span>
    </Button>
  )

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
      <DialogContent className="max-w-2xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        {purge ? (
          <PurgeConfirmView
            title={purge.title}
            subtitle={purge.subtitle}
            amount={purge.amount}
            count={purge.count}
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
              <div role="group" aria-label="Loại dữ liệu" className="flex w-fit gap-1 rounded-lg border border-border/70 bg-muted/40 p-0.5">
                {tabButton('expenses', 'Khoản chi', expenseCount)}
                {tabButton('settlements', 'Thanh toán', settlementCount)}
              </div>

          {loading ? (
            <div className="flex h-24 items-center justify-center">
              <Spinner label="Đang tải thùng rác..." />
            </div>
          ) : !trash ? (
            <EmptyState
              icon={Trash2}
              title="Không tải được thùng rác"
              description="Thử đóng rồi mở lại."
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
                    aria-label="Chọn tất cả trong tab này"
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
                  ? trash.expenses.map((e) => (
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
                  : trash.settlements.map((s) => (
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
