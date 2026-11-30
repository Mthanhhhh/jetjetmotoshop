# Phạm vi đang triển khai theo yêu cầu ngày 29/11/2026

Giữ PostgreSQL + MongoDB, CUSTOMER/ADMIN và khách chưa đăng nhập; tiền mặt; chạy native.

## Các hạng mục phải hoàn thành

- [x] Checkout xem trước tổng giá/giảm/quà/phí, xác nhận lại khi giá đổi; chính sách xe thống nhất.
- [x] Báo giá admin cho phiên bản chưa có giá; khách chấp nhận và chuyển đơn.
- [x] Hạn giữ tồn và lịch hẹn tư vấn/lái thử.
- [x] Tracking wishlist, vào checkout, giỏ khách; hàng đợi bền hơn.
- [x] Upload ảnh và đối soát SQL/Mongo/vector.
- [x] AI liên kết hội thoại–báo giá, chuyển admin, bộ đánh giá, dự phòng khi provider lỗi, kiểm chứng gợi ý/cá nhân hóa.
- [x] Nhà cung cấp và mua hàng đơn giản; phiếu nhập, nhận hàng, giá vốn.
- [x] Giá vốn snapshot trên đơn, chi phí và báo cáo lợi nhuận.
- [x] Bán tại quầy bằng admin, khách vãng lai, kiểm tra tồn/xe, tiền mặt.
- [x] Chứng từ bán/thu/hoàn/bàn giao có bản in.
- [x] Thông báo trong ứng dụng, gửi email có cấu hình, thử lại/trạng thái gửi.
- [x] Khôi phục bằng token một lần, chuẩn bị nội dung email mã hóa; không lộ token qua API công khai. Gửi liên kết Gmail thật được hoãn; admin vẫn xác minh và cấp liên kết thủ công.
- [x] Dịch vụ sau bán: lịch bảo dưỡng, số km, hạng mục/linh kiện/tiền công, hoàn tất/thu tiền.
- [x] Hồ sơ bàn giao: checklist, giấy tờ/phụ kiện, người nhận, xác nhận.
- [x] Chăm sóc khách hàng: ticket, trao đổi, trạng thái, liên kết đơn/xe/chat; trả lời đánh giá.
- [x] Nhật ký quản trị chung có actor/action/resource, dữ liệu đã loại bí mật.
- [x] API + giao diện khách/admin, migration giữ dữ liệu, kiểm thử tích hợp và trình duyệt thật.

Gmail và gửi thư thật được hoãn theo yêu cầu người dùng. Thông báo trong ứng dụng và cấu hình nối SMTP vẫn được triển khai; không giả báo thư đã gửi.

## Cách mở các chức năng

- Admin: `/admin/commerce` → bán tại quầy, nhập hàng, nhà cung cấp, báo giá, lịch hẹn, dịch vụ, hỗ trợ, bàn giao, lợi nhuận, thông báo, nhật ký và đối soát.
- Admin: `/admin/ai` → lượt tư vấn, công cụ/nguồn, liên kết hội thoại–báo giá–đơn–phiếu hỗ trợ và cập nhật chỉ mục.
- Khách: `/tai-khoan` → thông báo, báo giá riêng, lịch hẹn, xe đã mua/dịch vụ, hỗ trợ. Xác nhận báo giá trong biểu mẫu đặt hàng phía dưới.
- Đơn hàng: mở chứng từ từ trang chi tiết để in/lưu PDF; quản lý lập hồ sơ bàn giao trước khi hoàn tất đơn có xe.
- Sản phẩm: màn hình sửa sản phẩm có tải ảnh PNG/JPEG; dùng đường dẫn vừa tải cho ảnh đại diện/bộ ảnh.

## Quy tắc nghiệp vụ đã áp dụng

- Xe hoặc đơn từ 20 triệu đồng nhận tại cửa hàng, thanh toán tiền mặt. Báo giá 15 phút chưa giữ tồn; checkout kiểm tra lại giá/phiên bản/quà/phí và rollback toàn bộ nếu thay đổi.
- Đơn online mới chưa được xác nhận, chưa thu tiền có thời hạn giữ tồn mặc định 120 phút. Hết hạn tự hủy và hoàn tồn một lần. Đơn đã thu tiền được giữ để quản lý xử lý.
- Bán tại quầy dùng mã yêu cầu chống tạo trùng và không xóa giỏ online. Có thể lập đơn với tiền đã nhận bằng 0, kiểm tra tổng cuối cùng rồi thu trên sổ tiền của đơn.
- Nhận phiếu nhập một lần; xe bắt buộc có số khung/số máy duy nhất. Giá nhập tạo giá vốn bình quân; xe vật lý giữ giá nhập riêng. Dữ liệu tồn cũ chưa rõ giá vốn không bị gán giá giả.
- Lợi nhuận dùng giá bán/giá vốn đã chốt, trừ hàng trả, tính tiền công/linh kiện dịch vụ và chi phí trong kỳ. Hàng trả chưa phục hồi vào kho vẫn giữ chi phí; thiếu giá vốn thì báo chưa đủ dữ liệu.
- Dịch vụ: yêu cầu → xác nhận lịch/nhận xe → sửa/chờ linh kiện → sẵn sàng → thu đủ tiền mặt → trả khách. Linh kiện chỉ trừ kho một lần; phiếu thu có mã chống ghi trùng và luồng đảo phiếu nhập sai trước khi trả xe.
- Chuyển AI cho quản lý yêu cầu đồng ý chia sẻ, kiểm tra chủ hội thoại, chụp nội dung cần thiết vào ticket. Khách chưa đăng nhập để lại số điện thoại; quản lý tiếp nhận và ghi nội dung liên hệ.
- PostgreSQL lưu tiền, tồn, đơn, giá vốn và nghiệp vụ cần giao dịch. MongoDB giữ nội dung catalog, chat, đánh giá/wishlist và tracking; mỗi sự kiện tracking cần đồng ý và danh tính trình duyệt được xác minh.

## Bằng chứng kiểm tra ngày 30/11/2026

- Backend: 271 bài đã chạy, 270 đạt, 1 bỏ qua; 0 thất bại/lỗi. Bao gồm PostgreSQL, MongoDB, pgvector trong không gian kiểm thử riêng; kiểm tra nhận hàng trùng số khung, chống trùng tiền/đơn, quyền sở hữu, hết hạn giữ tồn, hậu mãi, bàn giao và hàng trả bị hỏng.
- Frontend: 40 bài đạt; build và lint đạt. Kiểm tra Chrome thật ở 1440 px và 390 px: 12 mục quản trị, tài khoản, chứng từ, checkout phụ kiện/xe; không lỗi JavaScript và không tràn ngang trang.
- Tracking chạy thật: Chrome tạo `PRODUCT_VIEW` và `GUEST_ADD_TO_CART`, kiểm tra trực tiếp MongoDB có sự kiện. Sau từ chối: accepted = 0, ignored = 1. Đã dọn đúng danh tính và sự kiện thử vừa tạo, giữ nguyên dữ liệu người dùng. Bằng chứng: `.runtime/commerce-guest-tracking-audit.json`.
- Gợi ý: 36 yêu cầu đồng thời/lặp lại trả HTTP 200 và JSON hợp lệ; kiểm thử tích hợp xác nhận hồ sơ khác nhau tạo thứ tự gợi ý khác nhau và SQL quyết định giá hiện tại.
- AI: 22 tình huống cố định kiểm tra phạm vi/chỉ dẫn/quyền, kiểm thử công cụ/nguồn/dự phòng/chuyển quản lý; provider mô phỏng và pgvector thật. Đây là kiểm tra hành vi hệ thống, chưa phải số đo chất lượng của mọi model thực tế.
- Database chạy thật đã lên migration 15: vẫn 442 sản phẩm, 1.390 biến thể, 11 đơn; lệch tồn tổng = 0. Có bản sao lưu trước cập nhật trong `.runtime/backups/before-commerce-v15.dump`.
- Bằng chứng chạy máy nằm ở `.runtime/commerce-ui-audit.json`, `.runtime/commerce-layout-audit.json`, `.runtime/commerce-migration-audit.json` và các ảnh `.runtime/commerce-ui/`. Thông tin đăng nhập không được đưa vào báo cáo.

Gmail là hạng mục duy nhất được chủ động hoãn theo yêu cầu. Thư chưa cấu hình hiển thị trạng thái chưa kết nối; không báo đã gửi thành công.
