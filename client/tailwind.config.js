import animate from 'tailwindcss-animate'

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  // Trên thiết bị cảm ứng, trình duyệt giữ trạng thái :hover sau khi chạm cho
  // tới lần chạm kế tiếp ("hover dính") — vuốt xong nhả tay vẫn còn nền hover.
  // Cờ này khiến mọi class hover:* chỉ sinh ra trong
  // @media (hover: hover) and (pointer: fine), tức chỉ máy có chuột thật mới
  // có hover; điện thoại/máy tính bảng chạm không còn nền dính.
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'rgb(var(--background) / <alpha-value>)',
        foreground: 'rgb(var(--foreground) / <alpha-value>)',
        card: {
          DEFAULT: 'rgb(var(--card) / <alpha-value>)',
          foreground: 'rgb(var(--card-foreground) / <alpha-value>)',
        },
        popover: {
          DEFAULT: 'rgb(var(--popover) / <alpha-value>)',
          foreground: 'rgb(var(--popover-foreground) / <alpha-value>)',
        },
        primary: {
          DEFAULT: 'rgb(var(--primary) / <alpha-value>)',
          foreground: 'rgb(var(--primary-foreground) / <alpha-value>)',
          hover: 'rgb(var(--primary-hover) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'rgb(var(--secondary) / <alpha-value>)',
          foreground: 'rgb(var(--secondary-foreground) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'rgb(var(--muted) / <alpha-value>)',
          foreground: 'rgb(var(--muted-foreground) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          foreground: 'rgb(var(--accent-foreground) / <alpha-value>)',
        },
        destructive: {
          DEFAULT: 'rgb(var(--destructive) / <alpha-value>)',
          foreground: 'rgb(var(--destructive-foreground) / <alpha-value>)',
          hover: 'rgb(var(--destructive-hover) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--success) / <alpha-value>)',
          foreground: 'rgb(var(--success-foreground) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--warning) / <alpha-value>)',
          foreground: 'rgb(var(--warning-foreground) / <alpha-value>)',
        },
        border: 'rgb(var(--border) / <alpha-value>)',
        input: 'rgb(var(--input) / <alpha-value>)',
        ring: 'rgb(var(--ring) / <alpha-value>)',
      },
      borderRadius: {
        sm: 'calc(var(--radius) - 4px)',
        md: 'calc(var(--radius) - 2px)',
        lg: 'var(--radius)',
        xl: 'calc(var(--radius) + 4px)',
      },
      boxShadow: {
        xs: 'var(--shadow-xs)',
        sm: 'var(--shadow-sm)',
        DEFAULT: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      // Nhịp chuyển động dùng chung cho cả app. Trước đây mỗi chỗ tự chọn
      // 150ms/200ms và phần lớn không khai báo easing, nên các hiệu ứng lệch
      // nhịp nhau. Giờ chỉ dùng 3 mốc và 1 đường cong chuẩn:
      //   duration-fast (150ms) — phản hồi tức thì: hover, đổi màu, xoay icon
      //   duration-base (200ms) — chuyển trạng thái: mở/đóng panel, view
      //   duration-slow (300ms) — chuyển nội dung lớn: đổi màn trong dialog
      // ease-standard giảm tốc nhẹ (nhanh lúc đầu, chậm dần) — cảm giác phản
      // hồi tức thì mà không bị "trượt" như ease-in-out.
      transitionDuration: {
        fast: '150ms',
        base: '200ms',
        slow: '300ms',
      },
      transitionTimingFunction: {
        standard: 'cubic-bezier(0.2, 0, 0, 1)',
      },
      // tailwindcss-animate đọc khoá animationDuration.DEFAULT cho .animate-in /
      // .animate-out — tức hiệu ứng mở/đóng của MỌI modal, popover, select.
      // Mặc định của plugin là 150ms nên trước đây các modal nhỏ chạy 150ms
      // trong khi panel bộ lọc chạy 200ms, lệch nhịp nhau. Ép về duration-base.
      // (Không sinh ra utility nào trùng với duration-* của transitionDuration.)
      animationDuration: {
        DEFAULT: '200ms',
      },
    },
  },
  plugins: [animate],
}
