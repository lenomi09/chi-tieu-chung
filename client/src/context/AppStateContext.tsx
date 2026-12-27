import * as React from 'react'
import { api, ApiError, AUTH_EXPIRED_EVENT } from '@/lib/api'
import type { AppState } from '@/lib/types'

/** Thông báo lỗi 1 lần cho hành động vừa thất bại (banner đầu trang). */
interface Notice {
  tone: 'destructive' | 'warning'
  message: string
}

interface AppStateContextValue {
  state: AppState | null
  loading: boolean
  error: string | null
  /** Thông báo lỗi thao tác gần nhất — App hiện thành banner, bấm X để đóng. */
  notice: Notice | null
  /** Báo 1 lỗi thao tác lên banner đầu trang (thay cho console.error im lặng). */
  notify: (message: string, tone?: Notice['tone']) => void
  dismissNotice: () => void
  refetch: () => Promise<void>
  /** Gọi 1 API mutation và cập nhật state toàn cục với response (đã kèm state mới nhất). */
  mutate: (fn: () => Promise<AppState>) => Promise<AppState>
}

const AppStateContext = React.createContext<AppStateContextValue | null>(null)

function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<AppState | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [notice, setNotice] = React.useState<Notice | null>(null)

  const notify = React.useCallback((message: string, tone: Notice['tone'] = 'destructive') => {
    setNotice({ tone, message })
  }, [])

  const dismissNotice = React.useCallback(() => setNotice(null), [])

  const refetch = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const next = await api.getState()
      setState(next)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không kết nối được tới server')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    refetch()
  }, [refetch])

  // Phiên admin hết hạn (401 từ api.ts): tải lại state để isAdmin về false —
  // giao diện tự chuyển sang chế độ khách thay vì đứng yên ở nút admin bấm
  // mãi không được.
  React.useEffect(() => {
    const onAuthExpired = () => {
      refetch()
    }
    window.addEventListener(AUTH_EXPIRED_EVENT, onAuthExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onAuthExpired)
  }, [refetch])

  const mutate = React.useCallback(async (fn: () => Promise<AppState>) => {
    const next = await fn()
    setState(next)
    // Thao tác thành công thì banner lỗi cũ (nếu có) không còn đúng nữa.
    setNotice(null)
    return next
  }, [])

  const value = React.useMemo(
    () => ({ state, loading, error, notice, notify, dismissNotice, refetch, mutate }),
    [state, loading, error, notice, notify, dismissNotice, refetch, mutate]
  )

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

function useAppState() {
  const ctx = React.useContext(AppStateContext)
  if (!ctx) throw new Error('useAppState phải được dùng bên trong AppStateProvider')
  return ctx
}

export { AppStateProvider, useAppState }
