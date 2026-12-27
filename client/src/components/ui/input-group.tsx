import * as React from 'react'
import { cn } from '@/lib/utils'

interface InputGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  /** default: cao 40px (h-10, khớp Input); sm: 32px (h-8) cho hàng gọn trong danh sách. */
  size?: 'default' | 'sm'
}

// Ô nhập + nút liền kề gộp thành MỘT khối, không phải 2 khung dán cạnh nhau:
// chỉ 1 viền ngoài, 1 nền, 1 bộ bo góc; bên trong KHÔNG có vạch ngăn, không có
// viền/nền/ring riêng của từng phần. Trước đây mỗi ô và mỗi nút là một khung
// riêng cách nhau gap 4–8px, rồi bản sửa sau đó lại kẻ vạch ngăn dọc — vẫn ra
// cảm giác "ghép" chứ không phải một khối.
//
// Ngoại lệ DUY NHẤT hiện tại: nút "Thêm" ở dialog Quản lý (người dùng yêu cầu
// nút có viền giống ô nhập) tự bật lại viền TRÁI bằng !border-l — xem chú thích
// ở nhóm selector nút con bên dưới. Các chỗ khác vẫn giữ nguyên khối liền.
//
// Ô nhập bên trong phải dùng <Input grouped> để bỏ viền/nền/bóng/ring riêng —
// khung này lo hết, gồm cả trạng thái focus (cả khối sáng lên) và lỗi (cả khối
// viền đỏ). Nút bên trong để nguyên variant gốc; bo góc/viền/bóng/ring riêng của
// nó bị ghi đè bằng selector con bên dưới.
const InputGroup = React.forwardRef<HTMLDivElement, InputGroupProps>(
  ({ className, size = 'default', ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        // overflow-hidden: nền hover của nút ở mép phải bị cắt theo bo góc của
        // khối, không tràn ra ngoài thành góc vuông. Không cắt ring của chính
        // khối vì box-shadow của phần tử không bị overflow của nó cắt.
        'flex min-w-0 items-stretch overflow-hidden rounded-md border border-input bg-background shadow-xs transition-[color,box-shadow,border-color]',
        'hover:border-foreground/25',
        // Focus vào ô nào thì CẢ KHỐI sáng viền + ring, thay vì ring riêng từng ô.
        'focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30',
        // Lỗi nằm ở ô nhập con -> cả khối viền đỏ, giống Input đơn lẻ.
        'has-[input[aria-invalid=true]]:border-destructive has-[input[aria-invalid=true]]:ring-2 has-[input[aria-invalid=true]]:ring-destructive/25',
        // Nút con: phẳng trong khối — bỏ bo góc, viền, bóng, ring riêng.
        '[&>button]:rounded-none [&>button]:border-0 [&>button]:shadow-none',
        '[&>button]:focus-visible:ring-0 [&>button]:focus-visible:ring-offset-0',
        // Nút con CÓ viền riêng (nút "Thêm" ở dialog Quản lý tự bật viền trái
        // bằng !border-l): viền đó phải đổi màu theo trạng thái của CẢ KHỐI —
        // hover, focus tím, lỗi đỏ — nếu không sẽ lệch màu với viền ngoài.
        //
        // Phải viết [&:focus-within>button] chứ KHÔNG phải focus-within:[&>button]:
        // biến thể đặt trước & gắn pseudo-class vào phần tử CUỐI của selector,
        // tức là lên chính nút — chỉ đúng khi nút được focus, còn focus vào ô
        // nhập thì không khớp (đã thấy viền nút vẫn xám khi focus ô nhập).
        //
        // Hover phải tự gói @media (hover:hover) and (pointer:fine) y như biến
        // thể hover: của Tailwind (future.hoverOnlyWhenSupported) — selector
        // arbitrary [&:hover>button] không được Tailwind gói hộ, để trần thì máy
        // cảm ứng chạm vào là viền nút đổi màu trong khi viền khối thì không.
        '[@media(hover:hover)_and_(pointer:fine)]:[&:hover>button]:border-foreground/25',
        '[&:focus-within>button]:border-ring',
        '[&:has(input[aria-invalid=true])>button]:border-destructive',
        size === 'sm' ? '[&>input]:h-8 [&>input]:px-2.5 [&>button]:h-8' : '[&>input]:h-10 [&>input]:px-3 [&>button]:h-10',
        className
      )}
      {...props}
    />
  )
)
InputGroup.displayName = 'InputGroup'

export { InputGroup }
