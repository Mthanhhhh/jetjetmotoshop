# Hai database Docker và dữ liệu lần đầu

## Thành phần

Compose chỉ có `postgres` (PostgreSQL 16 + pgvector) và `mongo` (MongoDB 8.0). Backend/frontend chạy trực tiếp. Không cần Supabase/Atlas để demo. Volume mang tên theo project Compose của checkout; thư mục mới có cấu hình riêng do Setup sinh ra.

| Thành phần | Vai trò |
| --- | --- |
| `compose.yaml` | Mở hai database, giới hạn cổng loopback, cấu hình healthcheck và volume |
| `docker/mongo-init.js` | Tạo tài khoản ứng dụng MongoDB chỉ có quyền readWrite trong `motoshop` |
| `.env` | Cấu hình/mật khẩu riêng trên máy; không đưa vào repo |
| `db/migration` trong backend | Flyway tạo và nâng cấp cấu trúc SQL, có lịch sử phiên bản |
| `StarterDataInitializer` | Java chạy trong profile `starter`, có `STARTER_SEED=true`, để nạp bộ mẫu vào hai CSDL |
| `data/starter/catalog.json` | Danh mục công khai và số lượng tồn **mô phỏng**, không phải tồn kho của hãng |
| `data/starter/articles.json` | Chính sách demo phù hợp luồng hiện có |
| `data/starter/media-urls.json` | URL Cloudinary công khai, không chứa API key/secret |

## Trình tự trên máy mới

1. Setup kiểm tra Java/Node/Docker, tạo `.env`, mật khẩu và thông tin tài khoản riêng. Cấu hình đã có không được tự thay mật khẩu.
2. Compose mở PostgreSQL và MongoDB. Đợi cả hai healthy trước khi backend kết nối.
3. Backend đọc `.env`, Flyway áp dụng các migration thiếu. Chỉ Flyway chưa đủ tạo 442 sản phẩm.
4. Initializer Java kiểm tra marker `setup_state/starter-catalog-v1` trong MongoDB và checksum bộ dữ liệu. Khi chưa có marker, chỉ cho phép bắt đầu nếu SQL chưa có sản phẩm/tài khoản.
5. Initializer tạo admin/khách với BCrypt; gọi các service tạo sản phẩm, biến thể và nhập tồn chạy thử. Xe vật lý có số khung/số máy `LOCALTEST`. Chi tiết/specs/màu/ảnh và liên kết tương thích vào MongoDB.
6. Kiểm tra đủ danh mục rồi ghi marker DONE và `.runtime/starter-ready.json`. Lượt sau không chạy lại seed trên dữ liệu đã hoàn tất.

Khởi tạo không tạo khách hàng thật, đơn hàng thật, chat, tracking hay đánh giá giả. Giảng viên có thể thao tác để tạo dữ liệu nghiệp vụ. Bộ khởi tạo là code trong backend, không phải một dịch vụ Docker thứ ba.

## Chạy lại, gián đoạn và bảo toàn dữ liệu

- Marker RUNNING cho phép tiếp tục phần chưa xong với cùng bộ dữ liệu; ID được đối chiếu bằng SKU và số khung chạy thử. Nếu đã có đơn trong lần khởi tạo chưa hoàn tất thì dừng để tránh đặt lại tồn đang được sử dụng.
- Marker DONE làm initializer bỏ qua seed và chỉ ghi báo cáo sẵn sàng. Chạy lại Setup giữ mật khẩu/configuration; thư viện frontend chỉ cài lại khi cần hoặc dùng `-RefreshDependencies`.
- Nếu bộ catalog đã thay đổi checksum, không tự ghi đè CSDL cũ. Dùng nghiệp vụ import/cập nhật có chủ đích, hoặc một môi trường mới.
- Nếu SQL đã có dữ liệu nhưng không có marker khởi tạo tương ứng, từ chối seed. Không đổi cờ cấu hình để ép ghi đè.
- `docker compose down` dừng/xóa container nhưng giữ named volumes. `docker compose down -v` xóa volumes và dữ liệu; không dùng để xử lý lỗi đăng nhập hay lỗi script thông thường.
- Migration SQL đã chạy không sửa lại tùy tiện; tạo migration phiên bản mới. Flyway không quản lý MongoDB.

## Sự cố thường gặp

| Hiện tượng | Xử lý |
| --- | --- |
| Docker không kết nối | Mở Docker Desktop, chọn Linux containers, đợi engine sẵn sàng rồi chạy lại |
| Cổng bị chiếm | Chọn cổng khác trong lần Setup đầu; đọc README, không dừng chương trình khác |
| Setup báo giữ nguyên `.env` cũ | Dùng thư mục mới cho bản demo; không cần xóa database đang dùng |
| Backend chưa hiện sản phẩm | Đọc `.runtime/starter-ready.json` và log; chờ kết thúc seed, không chỉ dựa vào cổng HTTP đã mở |
| Đổi mật khẩu `.env` rồi database báo sai mật khẩu | Mật khẩu trong volume cũ không tự đổi theo biến môi trường; khôi phục cấu hình đúng hoặc đổi mật khẩu trong database có chủ đích |
| Muốn chạy IntelliJ | JDK 21, working directory `backend`, profile `local,starter`; Docker vẫn phải mở hai database trước |
| Không có Gemini/SMTP/Cloudinary Secret | Nghiệp vụ cơ bản và ảnh công khai chạy; chức năng phụ thuộc dịch vụ yêu cầu cấu hình riêng |

## Hồ sơ và giới hạn kiểm tra

README và script dành cho Windows đã được chuẩn bị theo dự án hiện tại. Máy mới vẫn phải có Docker Desktop/JDK/Node và mạng cho lần tải đầu. Không khẳng định chạy được trên mọi hệ điều hành chỉ vì có Docker; backend/frontend và script vẫn chạy trên host.

`tools/verify-clean-install.mjs` kiểm tra một bản sao sạch từ mã nguồn làm việc, loại `.env`, `.runtime`, `node_modules` và kết quả build. Bản thử chỉ sao chép các file cần chạy, không chứa bộ ảnh gốc hoặc công cụ cào đã lưu ngoài repository. Các file khởi tạo và cấu hình đã có trên GitHub.
