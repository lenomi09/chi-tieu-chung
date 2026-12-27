import { CalendarIcon, X } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { dateToIso, formatDate, isoToDate } from '@/lib/format'
import { cn } from '@/lib/utils'

interface DatePickerProps {
  value: string
  onChange: (isoDate: string) => void
  placeholder: string
  'aria-label': string
  disabled?: (date: Date) => boolean
  className?: string
  /** Ẩn icon lịch trong nút — ô Ngày ở form thêm khoản chi chỉ cần chữ. */
  hideIcon?: boolean
  /** Có nút xoá nhanh (mặc định có) — tắt khi ngày là bắt buộc, xoá chỉ gây lỗi. */
  clearable?: boolean
  /** id cho nút để Label/FormField trỏ đúng. */
  id?: string
  /** Đang lỗi (bắt buộc mà bỏ trống) — viền đỏ như Input. */
  invalid?: boolean
}

function DatePicker({
  value,
  onChange,
  placeholder,
  disabled,
  className,
  hideIcon = false,
  clearable = true,
  id,
  invalid = false,
  ...aria
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)
  const selected = value ? isoToDate(value) : undefined

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          id={id}
          aria-label={aria['aria-label']}
          aria-invalid={invalid || undefined}
          className={cn(
            'h-10 w-full min-w-0 justify-start gap-2 px-3 font-normal',
            // Chữ gợi ý nhỏ hơn chữ đã chọn, cùng cỡ với placeholder của Input.
            !value && 'text-[13px] text-muted-foreground sm:text-xs',
            invalid && 'border-destructive ring-2 ring-destructive/25',
            className
          )}
        >
          {!hideIcon && <CalendarIcon className="size-4 shrink-0 opacity-70" />}
          <span className="min-w-0 truncate">{value ? formatDate(value) : placeholder}</span>
          {clearable && value && (
            <span
              role="button"
              tabIndex={0}
              aria-label={`Xoá ${aria['aria-label'].toLowerCase()}`}
              className="ml-auto rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={(ev) => {
                ev.stopPropagation()
                onChange('')
              }}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault()
                  ev.stopPropagation()
                  onChange('')
                }
              }}
            >
              <X className="size-3.5" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          disabled={disabled}
          onSelect={(date) => {
            onChange(date ? dateToIso(date) : '')
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

export { DatePicker }
