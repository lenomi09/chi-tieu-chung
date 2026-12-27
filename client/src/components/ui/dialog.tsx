import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/utils'

// Đếm số Dialog đang khoá cuộn cùng lúc (phòng trường hợp 1 Dialog mở đè lên
// Dialog khác, ví dụ hộp xác nhận xoá mở từ trong 1 modal khác) — chỉ thật sự
// khoá lúc đếm từ 0 lên 1, chỉ mở khoá lúc đếm về đúng 0, để đóng Dialog con
// không lỡ tay mở khoá luôn cho Dialog cha vẫn đang mở.
let scrollLockCount = 0;
let savedScrollY = 0;

// react-remove-scroll (Radix dùng sẵn bên trong) chỉ set overflow:hidden lên
// <body> — trên Safari iOS, ngón tay vuốt bên trong modal vẫn có thể kéo trôi
// cả trang phía sau lớp nền tối (đã xác nhận trên máy thật), vì overflow:
// hidden không chặn được cử chỉ vuốt cấp visual viewport của iOS. Khoá thêm
// bằng kỹ thuật position:fixed cho <body> (đưa hẳn body ra khỏi luồng tài
// liệu). 2 điều cần lưu ý (đã dò ra qua kiểm tra thực tế, không chỉ suy luận):
// 1) Chính react-remove-scroll-bar (phụ thuộc của Radix) tự chèn 1 CSS rule
//    `body[data-scroll-locked] { position: relative !important; ... }` — nếu
//    chỉ gán qua `style.position = 'fixed'` (không !important) thì bị rule đó
//    đè ngược lại ngay, ĐỨNG NHÌN THÌ TƯỞNG ĐÃ ÁP DỤNG (style attribute vẫn
//    ghi "fixed") nhưng compute ra vẫn là "relative" — phải setProperty kèm
//    'important' mới thắng được.
// 2) Dự án này <html> có sẵn overflow-y:scroll CỐ ĐỊNH (giữ chỗ thanh cuộn,
//    xem index.css) — khi <html> đã tự khai overflow riêng thì trình duyệt
//    KHÔNG còn "mượn" overflow của <body> cho viewport nữa, nên dù body đã
//    fixed, <html> vẫn tự cuộn được bình thường nếu không khoá thêm.
function useBodyScrollLock(locked: boolean) {
  React.useEffect(() => {
    if (!locked) return;
    if (scrollLockCount === 0) {
      savedScrollY = window.scrollY;
      const bodyStyle = document.body.style;
      bodyStyle.setProperty('position', 'fixed', 'important');
      bodyStyle.setProperty('top', `-${savedScrollY}px`, 'important');
      bodyStyle.setProperty('left', '0', 'important');
      bodyStyle.setProperty('right', '0', 'important');
      document.documentElement.style.setProperty('overflow', 'hidden', 'important');
    }
    scrollLockCount++;
    return () => {
      scrollLockCount--;
      if (scrollLockCount === 0) {
        const bodyStyle = document.body.style;
        bodyStyle.removeProperty('position');
        bodyStyle.removeProperty('top');
        bodyStyle.removeProperty('left');
        bodyStyle.removeProperty('right');
        document.documentElement.style.removeProperty('overflow');
        window.scrollTo(0, savedScrollY);
      }
    };
  }, [locked]);
}

// Bàn phím ảo trên mobile KHÔNG làm layout viewport nhỏ lại (cả Chrome lẫn
// Safari iOS): dialog đang căn giữa theo layout viewport, nên khi bấm vào ô
// nhập, nửa dưới của thẻ — đúng chỗ ô nhập và nút Gửi — bị bàn phím che.
// VisualViewport mới là vùng thật sự nhìn thấy được: đo phần bàn phím chiếm ở
// đáy (layout viewport trừ đi vùng nhìn thấy) rồi thu khung định vị của dialog
// về đúng vùng đó, để dialog vẫn căn giữa nhưng nằm trọn phía trên bàn phím.
// Ngưỡng 100px để bỏ qua thay đổi nhỏ do thanh địa chỉ của trình duyệt mobile
// ẩn/hiện (khoảng 50-60px), tránh dialog nhấp nháy dịch lên xuống.
function useKeyboardViewport(): { top: number; height: number } | null {
  const [box, setBox] = React.useState<{ top: number; height: number } | null>(null);
  React.useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const covered = window.innerHeight - (vv.height + vv.offsetTop);
      setBox(covered > 100 ? { top: Math.round(vv.offsetTop), height: Math.round(vv.height) } : null);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
  return box;
}

function Dialog({ open, ...props }: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Root>) {
  useBodyScrollLock(!!open);
  return <DialogPrimitive.Root open={open} {...props} />;
}
const DialogTrigger = DialogPrimitive.Trigger
const DialogPortal = DialogPrimitive.Portal
const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-black/45 backdrop-blur-[3px] dark:bg-black/60',
      'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { hideClose?: boolean; scrollBody?: boolean }
>(({ className, children, hideClose, scrollBody = true, style, ...props }, ref) => {
  const keyboard = useKeyboardViewport();
  return (
  <DialogPortal>
    <DialogOverlay />
    {/* Content chỉ lo việc định vị (fixed, phủ kín màn hình, căn giữa bằng
        flex) — KHÔNG tự cuộn.
        Khối thẻ (viền/bóng đổ, div "card" bên dưới) cũng KHÔNG tự cuộn —
        chỉ overflow-hidden để cắt góc bo tròn. Vùng cuộn thật sự nằm ở 1 div
        con riêng (div "scroll") bên trong card.
        Lý do tách 3 lớp: nếu để chính khối thẻ (có viền/bóng đổ nhìn thấy
        được) vừa là fixed/căn giữa vừa tự cuộn overflow-y-auto, hiệu ứng
        "nảy" (rubber-band overscroll) của Safari iOS khi ngón tay kéo chạm
        biên vùng cuộn sẽ làm chính khối thẻ đó trông như bị kéo trôi theo
        (đã xác nhận trên máy thật: viền thẻ trôi, nền tối phía sau đứng yên).
        Cô lập vùng cuộn vào 1 div con bị "card" cha overflow-hidden che lại
        thì khi nảy, phần vượt ra ngoài bị cắt mất — viền/bóng đổ của card
        không còn hiển thị bị trôi nữa. */}
    <DialogPrimitive.Content
      ref={ref}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
      // Khi bàn phím ảo đang hiện: thu khung định vị về đúng vùng nhìn thấy
      // được (phía trên bàn phím) thay vì phủ kín layout viewport. Dialog vẫn
      // căn giữa nhờ flex, nên chỉ "dịch lên" vừa đủ, không bị che.
      style={keyboard ? { top: keyboard.top, bottom: 'auto', height: keyboard.height, ...style } : style}
      {...props}
    >
      <DialogPrimitive.Close
        className="absolute inset-0"
        tabIndex={-1}
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 flex w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border/80 bg-card text-card-foreground shadow-xl',
          // Bàn phím mở: thẻ cao tối đa bằng khung còn lại phía trên bàn phím
          // (max-h-full), thay vì 85% layout viewport vốn cao hơn khung đó và
          // sẽ tràn xuống dưới bàn phím.
          keyboard ? 'max-h-full' : 'max-h-[85vh]',
          className
        )}
      >
        {/* Thanh cuộn phải nằm sát mép ngoài của thẻ (div này), không bị thụt
            vào theo khoảng đệm (padding) của nội dung — nên padding đặt ở div
            con bên trong (div nội dung), còn div cuộn ở đây không có padding
            riêng, chiếm trọn bề ngang của thẻ.

            scrollBody={false}: thân dialog KHÔNG cuộn (dùng cho modal chi tiết
            khoản chi / thanh toán — tiêu đề và phần khớp tiền phải đứng yên).
            Nội dung thành 1 cột flex cao bằng thẻ; chính dialog tự đặt 1 vùng
            cuộn riêng cho danh sách (min-h-0 + flex-1 + overflow-y-auto), nên
            danh sách dài bao nhiêu cũng chỉ cuộn trong khung của nó. */}
        <div
          className={cn('min-h-0 flex-1', scrollBody ? 'overflow-y-auto overscroll-contain' : 'flex flex-col')}
        >
          <div
            className={cn(
              'min-w-0 gap-5 p-5 sm:p-6',
              // Padding TRÊN của khối nội dung do CSS quyết định (xem
              // .dialog-sticky-header trong index.css): có DialogHeader thì bỏ
              // pt (header sticky tự cấp padding trên), màn con không có
              // DialogHeader thì GIỮ pt — nếu không, hàng tiêu đề + nút "←"
              // của màn con dính sát mép thẻ, trông như bị khuyết phần trên.
              scrollBody ? 'dialog-sticky-header grid grid-cols-1' : 'flex min-h-0 flex-1 flex-col',
              className
            )}
          >
            {children}
          </div>
        </div>
        {!hideClose && (
          // z-20: header sticky của thân dialog (z-10, xem .dialog-sticky-header)
          // phủ nền bg-card lên vùng này, nếu nút X không có z-index cao hơn thì
          // bị che và KHÔNG bấm được (đã đo bằng elementFromPoint: điểm giữa nút
          // X trả về chính header thay vì nút). Nút X là con của thẻ, cùng
          // stacking context với vùng cuộn nên chỉ cần z cao hơn là đủ.
          <DialogPrimitive.Close className="absolute right-4 top-4 z-20 flex size-7 items-center justify-center rounded-full text-muted-foreground opacity-80 outline-none transition-[opacity,background-color,color] hover:bg-accent hover:text-foreground hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 disabled:pointer-events-none">
            <X className="size-4" />
            <span className="sr-only">Đóng</span>
          </DialogPrimitive.Close>
        )}
      </div>
    </DialogPrimitive.Content>
  </DialogPortal>
  )
})
DialogContent.displayName = DialogPrimitive.Content.displayName

function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  // data-slot để CSS .dialog-sticky-header (index.css) bám vào mà cho tiêu đề
  // đứng yên khi cuộn thân dialog — xem chú thích ở DialogContent.
  return <div data-slot="dialog-header" className={cn('flex flex-col gap-1.5 text-left', className)} {...props} />
}

function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  )
}

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn('text-lg font-semibold tracking-tight', className)} {...props} />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
