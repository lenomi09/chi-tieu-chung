import * as React from 'react'
import { Button } from '@/components/ui/button'
import { ErrorState } from '@/components/ui/error-state'

interface ErrorBoundaryProps {
  children: React.ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

// Chặn CUỐI CÙNG của giao diện: lỗi render (component ném lỗi, dữ liệu méo
// hình) thì React gỡ cả cây — không có boundary là cả trang trắng trơn, người
// dùng không biết chuyện gì xảy ra và không có lối thoát. Boundary này hiện
// đúng khung fallback chung (ErrorState) + nút tải lại trang.
//
// Phải là class component: React chưa có hook tương đương cho
// getDerivedStateFromError / componentDidCatch.
class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error) {
    // Vẫn ghi log để còn lần ra nguyên nhân; người dùng thấy khung fallback.
    console.error(error)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="mx-auto flex min-h-svh w-full max-w-md flex-col items-center justify-center p-6">
        <ErrorState
          className="w-full"
          title="Có lỗi giao diện"
          // Không hiện message kỹ thuật (tiếng Anh, lộ chi tiết nội bộ) — chỉ
          // ghi ở console; người dùng thấy câu tiếng Việt + nút tải lại.
          description="Trang gặp lỗi không mong muốn. Tải lại trang để tiếp tục — dữ liệu đã lưu vẫn an toàn."
          action={
            <Button type="button" onClick={() => window.location.reload()}>
              Tải lại trang
            </Button>
          }
        />
      </div>
    )
  }
}

export { ErrorBoundary }
