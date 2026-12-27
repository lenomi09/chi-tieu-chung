import { cva, type VariantProps } from 'class-variance-authority'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/utils'

// Khung thông báo dùng chung cho MỌI cảnh báo/lỗi có khung nền: banner đầu
// trang, cảnh báo lệch số nợ, lỗi thao tác trong màn con. 2 cỡ:
//   - default: banner đầu trang / cảnh báo nhiều chữ (p-3.5, text-sm);
//   - sm: lỗi thao tác gọn trong màn con / form (px-3 py-2, text-xs, không
//     bóng đổ) — cùng cỡ với .eyebrow và chữ phụ nên không lấn nội dung.
const alertVariants = cva('relative flex w-full gap-3 rounded-lg border p-3.5 text-sm shadow-xs', {
  variants: {
    variant: {
      default: 'bg-muted/40 border-border/80 text-foreground',
      destructive: 'border-destructive/25 bg-destructive/[0.07] text-destructive',
      success: 'border-success/25 bg-success/[0.08] text-success',
      warning: 'border-warning/30 bg-warning/[0.10] text-warning',
    },
    size: {
      default: '',
      sm: 'gap-2 px-3 py-2 text-xs shadow-none',
    },
  },
  defaultVariants: { variant: 'default', size: 'default' },
})

const icons = {
  default: Info,
  destructive: XCircle,
  success: CheckCircle2,
  warning: AlertTriangle,
} as const

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

function Alert({ className, variant = 'default', size = 'default', children, ...props }: AlertProps) {
  const Icon = icons[variant ?? 'default']
  return (
    <div role="alert" className={cn(alertVariants({ variant, size }), className)} {...props}>
      <Icon className={cn('mt-0.5 shrink-0', size === 'sm' ? 'size-3.5' : 'size-4')} aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

function AlertTitle({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('font-semibold', className)} {...props} />
}

// Cỡ chữ do Alert (size) quyết định — AlertDescription chỉ giữ độ mờ, để banner
// cỡ thường là 14px còn lỗi gọn trong màn con là 12px, không phải truyền
// className="text-xs" ở từng chỗ.
function AlertDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('opacity-90', className)} {...props} />
}

export { Alert, AlertDescription, AlertTitle }
