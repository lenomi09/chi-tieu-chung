# Ý tưởng cải tiến — Chi tiêu chung

> Chỉ ghi nhận. **KHÔNG triển khai** trong đợt redesign giao diện (2026-12).
> Quy ước cột Phạm vi: FE / BE / DB. Ưu tiên: Cao / TB / Thấp.

## A. Báo cáo & phân tích

- Xuất CSV/PDF khoản chi + thanh toán theo tháng (FE+BE, Cao)
- Biểu đồ chi theo tháng / theo thành viên / theo mô tả (FE+BE, TB)
- Lọc & tìm thành viên ngay trong Tổng kết khi nhóm đông (FE, TB)
- Print stylesheet cho báo cáo tháng (FE, Thấp)

## B. Chia tiền & nghiệp vụ

- Chia theo tỷ lệ % hoặc theo trọng số (BE+FE, TB)
- Thuế/phí/giảm giá trong "Chia theo món" (BE+FE, TB)
- Thanh toán một phần (hiện số tiền luôn bằng đúng số nợ) (BE+DB, Cao)
- Tối giản giao dịch nợ A→B→C thành A→C (BE, TB)
- Khoản chi định kỳ / mẫu khoản chi nhanh (BE+DB, Thấp)

## C. Thanh toán & nợ

- Ghi chú cho mỗi lần thanh toán (DB+BE+FE, TB)
- Xác nhận 2 chiều: người nhận xác nhận đã nhận tiền (BE+DB, Cao)
- Nhắc nợ qua email/thông báo; nhắc admin duyệt yêu cầu (BE, TB)
- Gợi ý QR VietQR đúng số nợ (FE, TB)

## D. Trải nghiệm & tiện ích

- Undo sau khi xoá (soft delete / thùng rác) thay vì "Không thể hoàn tác" (DB+BE+FE, Cao)
- Nhiều nhóm/quỹ chung (multi-group) + chuyển nhóm (DB+BE+FE, Cao)
- Nhiều ảnh bill cho 1 khoản chi + OCR đọc số tiền (DB+BE+FE, TB)
- Nhập nhanh "50k", "1tr5" cho mọi ô tiền (FE, TB)
- Đăng nhập thành viên (hiện chỉ admin/khách) + quyền theo người (BE+DB, Cao)
- Chế độ màu "theo hệ thống" (auto) thay vì chỉ light/dark đã lưu (FE, Thấp)
- Keyboard shortcuts / command palette (FE, Thấp)
- Đa ngôn ngữ (hiện hardcode tiếng Việt) (FE, Thấp)

## E. Kỹ thuật, hiệu năng, hạ tầng

- Phân trang + lọc phía server (hiện tải toàn bộ state 1 lần) (BE+FE, TB)
- Optimistic UI cho thao tác duyệt/xoá (FE, TB)
- Audit log: ai sửa/xoá gì, lúc nào (DB+BE, TB)
- PWA + offline cache (FE, Thấp)
- Sao lưu/khôi phục dữ liệu JSON (BE, TB)
- Tự host font thay vì Google Fonts (FE, Thấp)
