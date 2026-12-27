import * as React from 'react'

/**
 * Theo dõi trạng thái mạng của trình duyệt (navigator.onLine + sự kiện
 * online/offline). Dùng để hiện banner "mất kết nối" và tự tải lại dữ liệu khi
 * mạng trở lại — trước đây mất mạng chỉ thành lỗi rời rạc từng request.
 */
function useOnline() {
  const [online, setOnline] = React.useState(() => navigator.onLine)

  React.useEffect(() => {
    const goOnline = () => setOnline(true)
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  return online
}

export { useOnline }
