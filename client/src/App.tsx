import { AlertTriangle, HandCoins, Moon, Plus, ReceiptText, Sun, Users } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { FullPageSpinner } from '@/components/ui/spinner'
import { useAppState } from '@/context/AppStateContext'
import { useTheme } from '@/context/ThemeContext'
import { LoginDialog } from '@/features/auth/LoginDialog'
import { LogoutButton } from '@/features/auth/LogoutButton'
import { ManageDialog } from '@/features/dashboard/ManageDialog'
import { SummaryPanel } from '@/features/dashboard/SummaryPanel'
import { ExpenseForm } from '@/features/expenses/ExpenseForm'
import { ExpenseTable } from '@/features/expenses/ExpenseTable'
import { FeedbackDialog } from '@/features/feedback/FeedbackDialog'
import { SettlementTable } from '@/features/settlements/SettlementTable'
import { TrashDialog } from '@/features/trash/TrashDialog'
import type { Settlement } from '@/lib/types'

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  return (
    <Button
      variant="outline"
      size="icon"
      className="h-8 w-8"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
    >
      {theme === 'dark' ? <Sun /> : <Moon />}
    </Button>
  )
}

function SettlementCardHeader({ settlements }: { settlements: Settlement[] }) {
  const mismatched = settlements.filter((s) => s.matches === false).length
  return (
    <CardHeader className="flex-row items-center justify-between space-y-0">
      <CardTitle className="flex items-center gap-2">
        <HandCoins className="size-4 text-primary" aria-hidden="true" />
        Lịch sử thanh toán
      </CardTitle>
      {mismatched > 0 && (
        <Badge variant="warning" className="gap-1" title="Số khoản thanh toán chưa khớp số nợ thực tế — bấm vào dòng để xem chi tiết">
          <AlertTriangle className="size-3" aria-hidden="true" />
          <span className="sm:hidden">{mismatched} lệch</span>
          <span className="hidden sm:inline">{mismatched} khoản lệch số nợ</span>
        </Badge>
      )}
    </CardHeader>
  )
}

function AppShell() {
  const { state, loading, error, refetch } = useAppState()
  const [addExpenseOpen, setAddExpenseOpen] = React.useState(false)

  if (loading && !state) {
    return <FullPageSpinner label="Đang tải dữ liệu chi tiêu chung..." />
  }

  if (error && !state) {
    return (
      <div className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <Alert variant="destructive">
          <AlertTitle>Không tải được dữ liệu</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <Button onClick={() => refetch()}>Thử lại</Button>
      </div>
    )
  }

  if (!state) return null

  const isAdmin = state.isAdmin

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-[1400px] flex-col gap-5 p-4 sm:p-6 lg:gap-6 lg:px-10 lg:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Chi tiêu chung</h1>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ThemeToggle />
          <TrashDialog />
          <ManageDialog />
          <FeedbackDialog />
          {isAdmin ? <LogoutButton /> : <LoginDialog />}
        </div>
      </header>

      {error && (
        <Alert variant="warning">
          <AlertDescription>{error} — dữ liệu hiển thị có thể chưa mới nhất.</AlertDescription>
        </Alert>
      )}

      {/* Thông tin quan trọng nhất — số dư mỗi người — luôn ở trên cùng, không cần cuộn mới thấy.
          Bấm vào 1 người để xem chi tiết ai nợ ai/họ nợ ai (thay cho mục "Ai nợ ai" riêng trước đây). */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="size-4 text-primary" aria-hidden="true" />
            Tổng kết
          </CardTitle>
        </CardHeader>
        <CardContent>
          <SummaryPanel
            summary={state.summary}
            debts={state.debts}
            members={state.members}
            settlements={state.settlements}
            isAdmin={isAdmin}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2">
            <ReceiptText className="size-4 text-primary" aria-hidden="true" />
            Khoản chi
          </CardTitle>
          <Dialog open={addExpenseOpen} onOpenChange={setAddExpenseOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus />
                Thêm khoản chi
              </Button>
            </DialogTrigger>
            <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
              <DialogHeader>
                <DialogTitle>{isAdmin ? 'Thêm khoản chi' : 'Gửi yêu cầu thêm khoản chi'}</DialogTitle>
              </DialogHeader>
              <ExpenseForm
                members={state.members}
                mode={isAdmin ? 'admin' : 'request'}
                onDone={() => setAddExpenseOpen(false)}
              />
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          <ExpenseTable expenses={state.expenses} members={state.members} isAdmin={isAdmin} />
        </CardContent>
      </Card>

      <Card>
        <SettlementCardHeader settlements={state.settlements} />
        <CardContent>
          <SettlementTable settlements={state.settlements} members={state.members} isAdmin={isAdmin} />
        </CardContent>
      </Card>
    </div>
  )
}

export default AppShell
