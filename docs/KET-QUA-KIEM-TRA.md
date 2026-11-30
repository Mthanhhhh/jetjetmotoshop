# Kết quả chuẩn bị nộp bài ngày 30 tháng 11 năm 2026

## Phạm vi hoàn thành

- Docker Compose chỉ chạy PostgreSQL + pgvector và MongoDB; backend/frontend vẫn chạy trực tiếp và mở được trong IntelliJ.
- Setup tạo cấu hình và mật khẩu riêng cho một checkout mới, chờ database sẵn sàng và cài thư viện frontend. Không cần Python để chạy bài.
- Flyway tạo schema SQL. Initializer Java nạp dữ liệu vào cả hai database, có marker/checksum, cơ chế tiếp tục và bảo vệ database đã có dữ liệu không thuộc lần setup.
- API quản lý đánh giá dùng `ManagedReviewDto`; test kiểm tra dữ liệu cần cho màn hình, quyền sở hữu và không trả actor/lịch sử nội bộ.
- Có Postman collection, hướng dẫn kiểm thử, README và hướng dẫn IntelliJ cập nhật.
- Có bản nháp nhật ký AI, tự đánh giá, đánh giá chéo và tài liệu luyện bảo vệ. Không tự điền tên, tỷ lệ, điểm hoặc khẳng định năng lực thay sinh viên.

## Kết quả thực tế

| Kiểm tra | Kết quả |
| --- | --- |
| Bản sao sạch từ mã nguồn làm việc, không lấy `.env`, `.runtime`, `node_modules` hay backend đã build | Đạt; thử bằng bản sao sạch tại máy tác giả |
| Khởi tạo từ PostgreSQL/MongoDB trống | 442 sản phẩm, 1.390 biến thể, 442 hồ sơ chi tiết; sai lệch tồn tổng 0 |
| Không có khóa dịch vụ của tác giả | Danh mục, ảnh Cloudinary công khai, thông tin nguồn và nghiệp vụ cốt lõi hoạt động |
| Đăng nhập tài khoản được tạo riêng | Đạt |
| Chạy Setup và khởi động backend lại | Giữ cấu hình, không tăng/trùng sản phẩm hoặc đặt lại dữ liệu đã hoàn tất |
| Tạo lại hai container, giữ volumes | Sản phẩm, biến thể, tài khoản, đơn thử và document MongoDB giữ nguyên |
| Backend toàn bộ | 284 kiểm thử được báo cáo: **283 đạt, 1 bỏ qua, 0 lỗi** |
| Kiểm thử bỏ qua | `ManifestCleanupTest`: công cụ dọn namespace chỉ chạy khi cung cấp manifest có chủ đích; không phải bỏ qua test nghiệp vụ |
| Frontend | **42 kiểm thử đạt**; lint, TypeScript và build đạt |
| Postman qua HTTP thật | **38 request, 53 assertion đạt**, không request/assertion lỗi |
| Trình duyệt | 10 màn hình ở chế độ dev/production, kích thước 1440/390 px; ảnh, đổi màu xe, đăng nhập admin và màn hình quản trị hoạt động; không lỗi JavaScript/tràn ngang |
| Ảnh trong gói build | Frontend khoảng 1,03 MiB; không kèm lại bộ ảnh catalog cục bộ. JAR khoảng 194,4 MiB, không đóng gói ảnh catalog cục bộ |
| Bản native đang dùng của tác giả | Backend đã nạp lại code DTO; health UP. Giữ nguyên 442 sản phẩm, 1.390 biến thể, 11 đơn và sai lệch tồn 0; không chuyển hoặc ghi đè cấu hình database cũ |

Môi trường thử có đường dẫn chứa dấu cách và được chạy bằng Windows PowerShell. Đây là minh chứng trên máy đang sử dụng, chưa thay thế việc nhóm thử thêm trên một máy vật lý khác hoặc bằng một lượt clone độc lập trên máy khác.

Postman tạo một tài khoản và đơn thử rồi hủy đơn để kiểm tra hoàn tồn. Không coi những bản ghi `LOCALTEST` là giao dịch thật. Chi tiết số lượng, kiểm tra trước/sau tạo lại container và màn hình đã kiểm tra nằm trong `verification.json`; không đưa báo cáo Newman đầy đủ có token vào hồ sơ công khai.

## Các việc nhóm cần tự hoàn thành

1. Xác nhận tên, MSSV, lớp/nhóm, phân công và tỷ lệ sử dụng AI bằng thông tin đúng thực tế.
2. Hoàn thiện nội dung tự đánh giá dựa trên việc các thành viên thực sự đã đọc/chạy/sửa; chuyển sang mẫu Word giảng viên yêu cầu và ký sau khi xác nhận.
3. Mỗi người tự điền phiếu đánh giá chéo và nộp riêng.
4. Luyện giải thích toàn bộ luồng chính và sửa code không dùng AI; ghi kết quả thực hiện trong `BAO-VE.md`.
5. Các thao tác Git, phân công cho thành viên, commit và push do người dùng/nhóm tự thực hiện sau. Không có thao tác Git trong lượt hoàn thiện này.

Sơ đồ, công cụ cào dữ liệu và ảnh gốc được giữ lại theo yêu cầu để dọn/tách sau. Chức năng khôi phục mật khẩu và cấu hình SMTP đã được bỏ trong lần thu gọn sau báo cáo này. Không cam kết điểm số vì tài liệu không nêu tỷ trọng/công thức chấm và phần bảo vệ là đánh giá cá nhân.

## Kiểm tra sau khi dọn project ngày 30/11/2026

- Chuyển bộ ảnh gốc, công cụ cào, JSON trung gian, báo cáo cũ, nguồn dựng sơ đồ và các môi trường thử ra ngoài repository. Giữ bộ sơ đồ cuối, nguồn tham khảo và ba JSON khởi tạo.
- Backend chạy lại toàn bộ: 284 kiểm thử, 283 đạt, 1 bỏ qua có chủ đích, không lỗi. Frontend: 42 kiểm thử đạt, build và lint đạt.
- Bản thử không có `data/catalog`, ảnh gốc, cấu hình riêng của tác giả hoặc backend đã build: nạp 442 sản phẩm, 1.390 biến thể; sai lệch tồn 0. Đăng nhập, ảnh Cloudinary, frontend proxy, chạy Setup lại và khởi động backend lại đều đạt; không trùng dữ liệu.
- Kiểm tra HTTP HEAD của 8 URL ảnh, gồm thumbnail và toàn bộ 7 ảnh banner/xe tách phông: thành công, đúng kiểu nội dung ảnh.
- Lượt tự mở backend bằng PowerShell detached trên Windows thoát trước khi chạy script. Chuyển công cụ kiểm tra sang tiến trình không detached trên Windows, giữ chuyển hướng log và `unref`; lượt kiểm tra đầy đủ sau đó đạt. Backend chạy trực tiếp cũng nạp dữ liệu thành công.
- Không thay đổi migration SQL hoặc nghiệp vụ Java/TypeScript. Giữ database, upload và `.env` đang dùng; không viết lại lịch sử Git. Đây vẫn là thử nghiệm trên máy tác giả, chưa phải xác nhận trên mọi máy khác.
