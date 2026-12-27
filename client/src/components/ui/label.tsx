import * as LabelPrimitive from '@radix-ui/react-label'
import * as React from 'react'
import { cn } from '@/lib/utils'

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    // Cấp chữ phân cấp thấp nhất — dùng class .eyebrow (xem index.css) để mọi
    // nhãn field / tiêu đề mục / header bảng trong app cùng 1 cỡ 11px, viết
    // hoa, giãn chữ 0.06em.
    className={cn('eyebrow select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70', className)}
    {...props}
  />
))
Label.displayName = LabelPrimitive.Root.displayName

export { Label }
