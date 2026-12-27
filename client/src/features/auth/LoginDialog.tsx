import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, KeyRound } from 'lucide-react'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { InputGroup } from '@/components/ui/input-group'
import { useAppState } from '@/context/AppStateContext'
import { api, ApiError } from '@/lib/api'
import { type LoginFormValues, loginSchema } from './schema'

function LoginDialog() {
  const [open, setOpen] = React.useState(false)
  // Hiện/ẩn mật khẩu bằng icon mắt. Làm cục bộ ở đây vì app chỉ có đúng 1 ô
  // mật khẩu — không đụng vào Input dùng chung cho mọi chỗ khác.
  const [showPassword, setShowPassword] = React.useState(false)
  const { refetch } = useAppState()
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, touchedFields },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { password: '' },
  })

  const onSubmit = async (values: LoginFormValues) => {
    try {
      await api.login(values.password)
      await refetch()
      reset()
      setOpen(false)
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Không đăng nhập được, vui lòng thử lại'
      setError('password', { message })
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          reset()
          setShowPassword(false)
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Đăng nhập admin">
          <KeyRound />
          <span className="hidden sm:inline">Đăng nhập admin</span>
        </Button>
      </DialogTrigger>
      {/* hideClose: form có nút "Huỷ" ở đáy — X là lối thoát thứ hai cùng nghĩa. */}
      <DialogContent hideClose>
        <DialogHeader>
          <DialogTitle>Đăng nhập admin</DialogTitle>
          <DialogDescription>Nhập mật khẩu admin để thêm/sửa/xoá và duyệt yêu cầu.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <FormField id="login-password" label="Mật khẩu" required error={errors.password?.message}>
            {/* Nút hiện/ẩn nằm LIỀN trong cùng khung với ô mật khẩu (InputGroup)
                thay cho nút đặt absolute đè lên ô + pr-10 chừa chỗ. */}
            <InputGroup>
              <Input
                grouped
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                autoFocus
                aria-invalid={!!errors.password}
                aria-describedby="login-password-message"
                data-valid={touchedFields.password && !errors.password ? 'true' : undefined}
                {...register('password')}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground hover:text-foreground"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={showPassword}
                title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </Button>
            </InputGroup>
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Đăng nhập
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export { LoginDialog }
