# JetJet MotoShop

Hệ thống bán xe máy và phụ kiện: Spring Boot, React/Vite, PostgreSQL + pgvector và MongoDB. Chạy trực tiếp trên Windows hoặc IntelliJ, không cần Docker.

## Nội dung

- `backend/`: API, phân quyền khách hàng/admin, đơn hàng, kho xe vật lý, thu/hoàn tiền mặt, bảo hành, khuyến mãi, AI và kiểm thử.
- `frontend/`: giao diện khách hàng và quản lý.
- `backend/docs/`: phân tích nghiệp vụ, sơ đồ lớp và database.
- `data/catalog/`: 442 sản phẩm tham khảo nguồn công khai, biến thể, nguồn ảnh, công cụ nhập dữ liệu và báo cáo kiểm tra.
- `data/catalog/images/`: bộ ảnh đang được sử dụng. Các ảnh cào thử không sử dụng không được đưa vào repository.

## Chuẩn bị sau khi clone

1. Cài JDK 21, Node.js 22+, Python với các thư viện theo script nhập dữ liệu, PostgreSQL có pgvector và MongoDB.
2. Chạy `./Sync-CatalogAssets.ps1` ở thư mục dự án để khôi phục ảnh cho frontend/backend từ bộ ảnh gốc duy nhất.
3. Sao chép `.env.example` thành `.env`, điền kết nối database, mật khẩu và JWT secret riêng. AI là tùy chọn; muốn bật cần tự cấu hình khóa Gemini.
4. Chạy `npm ci` trong `frontend/`.
5. Mở `backend/pom.xml` trong IntelliJ, chọn JDK 21 và profile `local`, thư mục làm việc là `backend`. Hoặc dùng Maven Wrapper trong `backend/`.
6. Chạy frontend bằng `Start-Frontend.ps1`; backend mặc định cổng 8080, frontend cổng 5173.

Xem `HUONG-DAN-CHAY-INTELLIJ.txt` và tài liệu trong `backend/docs/` cho cấu hình, công cụ nhập danh mục và các luồng nghiệp vụ. Các script `Start-Database.ps1` và `data/catalog/scripts/` có sử dụng cấu hình công cụ/database cục bộ; khi chạy trên máy mới cần chuẩn bị các công cụ tương ứng.

## Dữ liệu và cấu hình riêng

Repository không chứa `.env`, mật khẩu tài khoản cục bộ, API key, thư mục database `.runtime`, database dump, `node_modules` hay kết quả build. Máy mới cần tự tạo database và tài khoản; danh mục JSON và script nhập dữ liệu được cung cấp, không phải bản sao database đang chạy trên máy tác giả.

Ảnh và thông tin sản phẩm có nguồn tham khảo tại `data/catalog/SOURCES.csv`, `IMAGE_SOURCES.csv`, `images.json` và các báo cáo xử lý ảnh. Nguồn ảnh thuộc các chủ sở hữu tương ứng. Tồn kho, số khung/số máy `LOCALTEST` và giao dịch kiểm thử là dữ liệu mô phỏng phục vụ bài tập.

## Kiểm tra

- Backend: chạy Maven Wrapper và cấu hình database kiểm thử theo tài liệu trong `backend/docs/`.
- Frontend: `npm test`, `npm run build` trong `frontend/`.
- Kiểm tra giao diện và dữ liệu đang chạy: xem `data/catalog/verification/` và các báo cáo trong `data/catalog/`.
