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

## Ảnh gốc và công cụ lưu riêng

Máy mới hiển thị ảnh bằng URL Cloudinary trong `data/starter/`; không cần tải hoặc xử lý lại ảnh gốc. Upload ảnh mới vẫn dùng SDK tại backend như bình thường.

Bộ ảnh gốc, manifest, script Python tối ưu và báo cáo chuyển ảnh đã được đưa ra ngoài repository. Bản lưu trên máy tác giả nằm dưới `T:/docs`, giữ cấu trúc đường dẫn để có thể phục hồi khi cần. Không cần Python trong quy trình cài đặt dự án.

Chức năng chuyển ảnh cục bộ là công cụ hỗ trợ dữ liệu cũ, không phải bước khởi tạo. Khi cần chạy lại, khôi phục `data/catalog/images.json` cùng `data/catalog/images/` từ bản lưu; ảnh trình bày nằm trong `frontend/public/catalog-presentation/`. Nếu dùng lại bản tối ưu, phải phục hồi cả ảnh gốc, bản tối ưu và chỉ mục tương ứng để kiểm tra checksum. Không chép các bộ ảnh này vào Git.

Các ảnh vượt giới hạn đã được xử lý bằng WebP lossless; ảnh vượt giới hạn điểm ảnh có bản tối đa 3840 px, giữ tỷ lệ và alpha. Bản gốc được lưu riêng. Đây là kết quả xử lý trước đây, không phải thao tác cần chạy mỗi lần khởi động.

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

Báo cáo máy đọc được `cloudinary-verification.json`, `cloudinary-optimization-report.json` và `cloudinary-browser-verification.json` được giữ trong bản lưu ngoài repository. Bản sao dữ liệu trước khi chuyển cũng được giữ riêng, không đưa lên Git.
