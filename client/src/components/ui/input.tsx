import * as React from 'react'
import { cn } from '@/lib/utils'

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  /** Nằm trong InputGroup: bỏ viền/nền/bóng/ring riêng — khung nhóm lo hết. */
  grouped?: boolean
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, grouped, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        // text-base (16px) trên mobile — iOS Safari tự phóng to trang khi bấm
        // vào input có font-size < 16px, từ sm trở lên trả về text-sm như cũ.
        'flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-1 text-base shadow-xs transition-[color,box-shadow,border-color] outline-none sm:text-sm',
        'placeholder:text-[13px] sm:placeholder:text-xs',
        'placeholder:text-muted-foreground/80',
        'file:border-0 file:bg-transparent file:text-sm file:font-medium',
        'hover:border-foreground/25',
        'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-muted',
        'aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25',
        'data-[valid=true]:border-success',
        // Trong InputGroup: khung ngoài đã có viền/nền/bóng/ring, và trạng thái
        // lỗi do khung ngoài tô (has-[input[aria-invalid=true]]) — nếu để ô tự
        // vẽ ring đỏ thì sẽ thành 2 viền lồng nhau.
        grouped &&
          'rounded-none border-0 bg-transparent shadow-none focus-visible:ring-0 aria-invalid:ring-0',
        className
      )}
      ref={ref}
      {...props}
    />
  )
})
Input.displayName = 'Input'

export { Input }
