import { CheckCircle2 } from 'lucide-react'
import * as React from 'react'
import { InlineError } from '@/components/ui/inline-error'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface FormFieldProps {
  id: string
  label: React.ReactNode
  error?: string
  /** Gợi ý dưới ô nhập. Nhận cả phần tử (vd bộ đếm ký tự đổi màu khi vượt giới hạn). */
  hint?: React.ReactNode
  valid?: boolean
  /**
   * Thông báo thành công dưới ô nhập (vd "Đã thêm ..."), cùng kiểu xanh với
   * `valid` nhưng chữ tuỳ biến. Chỉ hiện khi không có lỗi.
   */
  success?: React.ReactNode
  required?: boolean
  className?: string
  /** Class cho <Label> — dùng "sr-only" khi nhãn đã có ngữ cảnh khác trên màn. */
  labelClassName?: string
  children: React.ReactNode
}

// Bọc quanh 1 input/select/textarea để hiển thị nhãn + thông báo lỗi/hint dưới
// dạng UI tuỳ chỉnh (không dùng bubble mặc định của trình duyệt). Input con cần
// tự gắn aria-invalid + aria-describedby={fieldId + '-message'} khi có lỗi.
function FormField({ id, label, error, hint, valid, success, required, className, labelClassName, children }: FormFieldProps) {
  const messageId = `${id}-message`
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Label htmlFor={id} className={labelClassName}>
        {label}
        {required && (
          <span className="ml-0.5 text-destructive" aria-hidden="true">
            *
          </span>
        )}
      </Label>
      {children}
      {error ? (
        <InlineError id={messageId}>{error}</InlineError>
      ) : valid || success ? (
        // role="status": thông báo thành công (vd "Đã thêm ...") được trình đọc
        // màn hình đọc lên, không chỉ nhìn thấy.
        <p id={messageId} role="status" className="flex items-start gap-1 text-xs text-success">
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">{success ?? 'Hợp lệ'}</span>
        </p>
      ) : hint ? (
        <p id={messageId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export { FormField }
