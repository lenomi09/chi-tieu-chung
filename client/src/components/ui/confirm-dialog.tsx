import * as React from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface ConfirmOptions {
  title: string
  description?: string
  /**
   * Nội dung chi tiết tuỳ biến (vd danh sách Ngày / Người trả / Người nhận).
   * Dùng ConfirmDetails cho đồng bộ typography với phần còn lại của app.
   */
  content?: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

interface ConfirmState extends ConfirmOptions {
  open: boolean
  resolve?: (value: boolean) => void
}

const ConfirmContext = React.createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null)

// Thay cho window.confirm()/showConfirm() cũ: trả về Promise<boolean>, UI tuỳ
// biến (không phải hộp thoại mặc định của trình duyệt).
function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<ConfirmState>({ open: false, title: '' })

  const confirm = React.useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setState({ ...options, open: true, resolve })
    })
  }, [])

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      state.resolve?.(false)
      setState((s) => ({ ...s, open: false }))
    }
  }

  const handleCancel = () => {
    state.resolve?.(false)
    setState((s) => ({ ...s, open: false }))
  }

  const handleConfirm = () => {
    state.resolve?.(true)
    setState((s) => ({ ...s, open: false }))
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={state.open} onOpenChange={handleOpenChange}>
        {/* hideClose: hộp xác nhận đã có nút "Huỷ" ngay cạnh nút hành động —
            thêm nút X nữa là lối thoát thứ hai cùng nghĩa, lại nằm sát nút
            nguy hiểm trên mobile nên dễ bấm nhầm. Esc và bấm nền tối vẫn đóng
            được (DialogPrimitive lo sẵn). */}
        <DialogContent hideClose>
          <DialogHeader>
            <DialogTitle>{state.title}</DialogTitle>
            {state.description && <DialogDescription>{state.description}</DialogDescription>}
          </DialogHeader>
          {state.content}
          <DialogFooter>
            <Button variant="outline" onClick={handleCancel}>
              {state.cancelLabel ?? 'Huỷ'}
            </Button>
            <Button variant={state.destructive ? 'destructive' : 'default'} onClick={handleConfirm}>
              {state.confirmLabel ?? 'Xác nhận'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  )
}

function useConfirm() {
  const ctx = React.useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm phải được dùng bên trong ConfirmProvider')
  return ctx
}

export { ConfirmProvider, useConfirm }
