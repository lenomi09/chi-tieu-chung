import { flushSync } from 'react-dom'

/** Người dùng đã bật "giảm chuyển động" ở cấp hệ điều hành. */
function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Chạy một cập nhật state bên trong View Transition nếu trình duyệt hỗ trợ.
 *
 * Vì sao cần flushSync: View Transitions API chụp ảnh DOM TRƯỚC, gọi callback,
 * rồi chụp ảnh DOM SAU. React mặc định gom cập nhật state vào batch và render
 * bất đồng bộ, nên nếu không ép flushSync thì ảnh "sau" vẫn là DOM cũ và
 * transition không thấy gì thay đổi. flushSync buộc React render xong ngay
 * trong callback.
 *
 * Trình duyệt cũ (chưa có startViewTransition) hoặc người dùng chọn giảm
 * chuyển động: chạy thẳng cập nhật, không animation — vẫn đúng chức năng.
 *
 * Chỉ phần tử có `view-transition-name` (class .vt-body trong index.css) được
 * cross-fade; phần còn lại của trang đứng yên nên không bị nhấp nháy.
 */
function withViewTransition(update: () => void) {
  if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
    update()
    return
  }
  document.startViewTransition(() => {
    flushSync(update)
  })
}

export { withViewTransition }
