# Ảnh trên Cloudinary

## Cấu hình và sử dụng

Điền `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` và tùy chọn `CLOUDINARY_FOLDER` trong `.env` ở thư mục gốc, rồi khởi động lại backend bằng `Start-Backend.ps1` hoặc IntelliJ (JDK 21, profile `local`, working directory `backend`). Không đưa `.env` lên Git; secret chỉ dùng tại backend.

Admin mở `/admin/media` để xem tiến trình, bắt đầu/tiếp tục chuyển ảnh, đồng bộ lại đường dẫn hoặc dừng sau các ảnh đang tải. Tối đa sáu ảnh được tải đồng thời. Ảnh thành công được ghi nhận ngay trong PostgreSQL; khởi động lại không phải tải lại các ảnh có cùng nội dung. Năm lỗi liên tiếp sẽ dừng đợt chuyển để quản trị viên kiểm tra.

Trong trang sửa sản phẩm, chọn ảnh cho thumbnail, thư viện hoặc mã màu rồi lưu sản phẩm. Khách đã mua và hoàn tất đơn có thể tải ảnh cho đánh giá của sản phẩm đó. Mỗi đánh giá tối đa năm ảnh; ảnh mới phải thuộc tài khoản đang viết. Khách chưa đăng nhập không được tải ảnh. Ảnh tải qua giao diện nhận PNG/JPEG, tối đa 8 MiB, ít nhất 100 px mỗi chiều, tối đa 25 triệu điểm ảnh. File được kiểm tra nội dung và khả năng giải mã tại backend.

Upload trả về đường dẫn HTTPS thật. Khi thiếu cấu hình hoặc nhà cung cấp từ chối, ứng dụng báo lỗi; không giả báo thành công hay âm thầm ghi ảnh mới xuống ổ cứng.

## Phân chia dữ liệu

- Cloudinary: nội dung file ảnh sản phẩm, màu xe, ảnh trình bày trang chủ và ảnh đánh giá.
- PostgreSQL `media_asset` (migration V16): public ID, URL, kích thước, checksum, loại ảnh, người tải và ánh xạ đường dẫn cũ. Thumbnail của sản phẩm lưu URL Cloudinary trong bảng `product`.
- MongoDB: `product_details.gallery`, `product_details.colors`, `reviews.images` lưu URL Cloudinary cùng dữ liệu nghiệp vụ sẵn có. Không lưu nhị phân ảnh vào hai database.
- `GET /api/media/urls` cung cấp ánh xạ ảnh cũ sang URL mới cho các ảnh trình bày/banner được tham chiếu từ giao diện. Các ảnh đã tách phông vẫn dùng đúng bản tách phông.

Quá trình chuyển chỉ quét manifest đang dùng, ảnh trình bày, ảnh upload cũ và các ảnh nội bộ được tham chiếu trong database. Không tải toàn bộ ảnh cào thử hoặc sao chép nguồn ảnh bên ngoài tùy ý. Cập nhật database có điều kiện để tránh ghi đè thay đổi đồng thời. Chạy lại hoàn tất các trường hợp xung đột. URL của phiên bản cũ được giữ trong ánh xạ khi file nội bộ thay đổi.

## Bản tối ưu được người dùng chấp thuận

Chạy `python data/catalog/scripts/optimize_cloudinary.py` (cần Pillow hỗ trợ WebP) trước khi chuyển lại bộ ảnh. Công cụ tạo bản WebP lossless cho file vượt 10 MB. Với ảnh vượt 25 triệu điểm ảnh, công cụ tạo thêm bản cạnh dài tối đa 3840 px, giữ tỷ lệ và alpha, rồi mã hóa WebP lossless. Ảnh gốc được giữ nguyên. Khi giảm kích thước, các điểm ảnh được lấy mẫu lại; không thể gọi bản 4K là giữ nguyên toàn bộ điểm ảnh gốc.

Bản tối ưu nằm trong `.runtime/cloudinary-optimized`, chỉ mục nằm trong `.runtime/cloudinary-overrides.json`. Backend kiểm tra checksum cả ảnh gốc lẫn bản tối ưu trước khi dùng, vẫn giữ khóa đường dẫn cũ để cập nhật đúng ảnh. Công cụ kiểm tra lại điểm ảnh giải mã WebP so với ảnh đưa vào bộ mã hóa và ghi báo cáo `.runtime/cloudinary-optimization-report.json`. Không dùng AI vẽ lại ảnh, không sửa logo, màu hoặc phông.

Thư mục `.runtime` không được đưa lên Git. Trên máy mới, chạy lại công cụ để tái tạo bản tối ưu nếu cần chuyển bộ ảnh gốc. Ảnh gốc và các bản phục vụ cục bộ được giữ làm bản dự phòng; xóa file gốc không phải một phần của tác vụ chuyển này.

## API

| API | Quyền | Mục đích |
| --- | --- | --- |
| GET `/api/media/urls` | Công khai | Ánh xạ URL ảnh |
| POST `/api/admin/media` | ADMIN | Upload ảnh danh mục |
| GET `/api/admin/media/cloudinary` | ADMIN | Cấu hình không chứa secret và tiến trình |
| POST `/api/admin/media/cloudinary/migrate` | ADMIN | Bắt đầu/tiếp tục và đồng bộ SQL/MongoDB |
| POST `/api/admin/media/cloudinary/stop` | ADMIN | Dừng xếp thêm file, chờ ảnh đang tải |
| POST `/api/me/media/reviews/{productId}` | CUSTOMER đã mua | Upload ảnh đánh giá |

Upload có chữ ký qua SDK Cloudinary tại backend. API key/secret không trả cho frontend. Không tự xóa asset khi người dùng bỏ ảnh khỏi form: cần tránh xóa ảnh vẫn đang được sử dụng; quản trị viên có thể xử lý ảnh không dùng trong Cloudinary sau khi đối chiếu dữ liệu.

## Kết quả chuyển dữ liệu ngày 30/11/2026

- Đã chuyển đủ 1.737 ảnh đang dùng (1.730 ảnh trong manifest và 7 ảnh trình bày), không còn file lỗi.
- Đã kiểm tra HTTP HEAD của cả 1.737 URL Cloudinary: tất cả trả ảnh thành công. Checksum đầu vào khớp với file được chọn để tải lên; 1.730 ảnh gốc vẫn khớp manifest.
- Đã tải lại 19 ảnh tối ưu/trình bày từ Cloudinary và kiểm tra SHA-256: khớp chính xác với file đã gửi.
- Có 12 ảnh cần tối ưu, tạo 9 file WebP khác nhau do một số ảnh trùng nội dung. Một ảnh giữ nguyên kích thước; 11 ảnh vượt giới hạn điểm ảnh có bản tối đa 4K. Bản gốc không bị thay thế.
- PostgreSQL có đủ 442 thumbnail Cloudinary, không còn thumbnail cục bộ. Giữ nguyên 442 sản phẩm, 1.390 biến thể, 11 đơn hàng; sai lệch tồn tổng bằng 0.
- Đã so sánh các trường ảnh của 442 document MongoDB với bản sao trước khi chuyển: chỉ thay đúng các URL theo ánh xạ, giữ cấu trúc và thông tin màu.
- Upload thật qua giao diện admin và khách đã mua đều thành công; ảnh tự gắn vào biểu mẫu và có bản xem trước. Kiểm tra upload không lưu thay đổi sản phẩm hoặc đăng đánh giá giả.
- Giao diện sau khi chuyển đã kiểm tra tại 1440 px và 390 px: ảnh trang chủ, banner, chi tiết sản phẩm và đổi màu xe dùng URL Cloudinary; không có lỗi JavaScript hoặc tràn ngang. Các ảnh BMW tách phông vẫn được chọn đúng sau khi URL gốc đổi.
- Bộ kiểm thử backend gồm lượt đầy đủ và các lượt bổ sung: 278 kiểm thử đạt, 1 bỏ qua, 0 lỗi; frontend 42 kiểm thử đạt. Build và lint frontend đạt.

Báo cáo máy đọc được: `data/catalog/cloudinary-verification.json`, `data/catalog/cloudinary-optimization-report.json` và `data/catalog/cloudinary-browser-verification.json`. Bản sao trước khi chuyển nằm trong `.runtime/backups/`, không đưa lên Git.

