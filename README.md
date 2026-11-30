# JetJet MotoShop

Hệ thống bán xe máy và phụ kiện: Spring Boot, React/Vite, PostgreSQL + pgvector và MongoDB. **Docker chỉ chạy hai database; backend chạy bằng IntelliJ/Maven, frontend chạy bằng Node.js.**

Xem [cấu trúc dự án và dữ liệu được lưu riêng](docs/CAU-TRUC-PROJECT.md). Bộ ảnh gốc và công cụ cào không thuộc quy trình chạy ứng dụng.

## Nội dung

- `backend/`: API, phân quyền khách hàng/admin, đơn hàng, kho xe vật lý, thu/hoàn tiền mặt, bảo hành, khuyến mãi, AI và kiểm thử.
- `frontend/`: giao diện khách hàng và quản lý.
- `backend/docs/`: phân tích nghiệp vụ, sơ đồ lớp và database.
- `data/starter/`: bộ JSON khởi tạo 442 sản phẩm, 1.390 biến thể và ánh xạ ảnh Cloudinary.
- `data/sources/`: thông tin nguồn sản phẩm và ảnh. Bộ ảnh gốc, công cụ cào và dữ liệu trung gian đã tách khỏi repository; không cần để chạy ứng dụng.

## Chuẩn bị sau khi clone

1. Cài **JDK 21, Node.js 22.13+ và Docker Desktop**. Mở Docker Desktop, chọn Linux containers và chờ engine sẵn sàng. Lần thiết lập đầu cần mạng. Quy trình script được chuẩn bị cho Windows PowerShell; không cần Python để chạy ứng dụng.
2. Mở PowerShell ở thư mục repo mới, chạy `powershell -NoProfile -ExecutionPolicy Bypass -File .\Setup-Project.ps1`. **Không cần tự chép `.env.example` thành `.env` trước bước này.** Script tạo cấu hình và mật khẩu riêng, mở hai database, chờ chúng sẵn sàng và cài thư viện frontend.
3. Chạy `./Start-Backend.ps1`. Maven tải thư viện khi cần; Flyway tạo bảng SQL. Trong lần đầu, Java nạp 442 sản phẩm, 1.390 biến thể, tồn kho chạy thử, tài khoản và chi tiết MongoDB. Đợi bộ khởi tạo hoàn tất; kết quả nằm trong `.runtime/starter-ready.json`.
4. Ở PowerShell khác, chạy `./Start-Frontend.ps1`, rồi mở `http://127.0.0.1:5173`.
5. Xem mật khẩu tài khoản admin `seller` và khách `customer` trong `.runtime/TAI-KHOAN-LOCAL.txt`. Đây là tài khoản của riêng máy vừa thiết lập, không phải mật khẩu của tác giả.
6. Nếu dùng IntelliJ: mở `backend/pom.xml`, JDK 21, working directory `backend`, profile `local,starter`; chạy `MotoShopApplication`. Cấu hình `MotoShop local` trong `backend/.run` đã chuẩn bị sẵn. Chỉ chạy một backend trên cùng cổng.

Backend mặc định cổng 8080; PostgreSQL Docker ở 5433, MongoDB Docker ở 27018. Các cổng database chỉ mở trên `127.0.0.1`. Nếu cổng bận, truyền `-PostgresPort`, `-MongoPort`, `-BackendPort`, `-FrontendPort` trong lần chạy Setup đầu. Không đổi tham số trên một môi trường đã có dữ liệu để mong tự chuyển database.

Xem [hướng dẫn database và khởi tạo](docs/CAI-DAT-VA-DU-LIEU.md), `HUONG-DAN-CHAY-INTELLIJ.txt` và tài liệu nghiệp vụ trong `backend/docs/`. Không cần Python, công cụ cào hoặc bộ ảnh gốc để chạy lần đầu.

## Dữ liệu và cấu hình riêng

Ảnh được phục vụ qua URL Cloudinary có sẵn trong bộ khởi tạo. Để upload ảnh mới, cấu hình các biến `CLOUDINARY_*` trong `.env` và dùng biểu mẫu ảnh sản phẩm/đánh giá. Chức năng chuyển ảnh cục bộ tại `/admin/media` chỉ dành cho dữ liệu cũ khi đã khôi phục bộ ảnh từ bản lưu ngoài repository. Xem [hướng dẫn Cloudinary](backend/docs/CLOUDINARY.md) về upload ảnh sản phẩm, ảnh đánh giá, bản tối ưu và cách tiếp tục khi gián đoạn.

Repository không chứa `.env`, mật khẩu tài khoản cục bộ, API key, thư mục `.runtime`, database dump, `node_modules` hay kết quả build. **Hai database mới được tạo trên máy người nhận**, dùng volume Docker riêng. Bộ dữ liệu `data/starter/` là dữ liệu khởi tạo có thể công khai, không phải bản sao tài khoản, giỏ hàng, chat hoặc giao dịch của tác giả.

Lần khởi động sau giữ nguyên dữ liệu. Dừng hai database bằng `./Stop-Database.ps1` hoặc `docker compose down`; không thêm `-v` nếu muốn giữ dữ liệu. Khởi động lại bằng `./Start-Database.ps1`. Không cần đưa thư mục database lên GitHub.

Ảnh công khai có sẵn trên Cloudinary dùng được mà không cần API Secret. Muốn tải ảnh mới phải cấu hình Cloudinary riêng. Gemini là cấu hình tùy chọn; khi chưa có, ứng dụng không giả báo đã gọi model thành công. Chế độ không có model vẫn cho phép chạy nghiệp vụ chính và phản hồi dự phòng của chat.

Nếu `.env` cũ không dùng Docker đã tồn tại, Setup từ chối ghi đè. Bản native cũ trên máy tác giả vẫn có thể dùng các script hiện tại; để thử phương án mới, dùng thư mục riêng và cổng riêng.

Ảnh và thông tin sản phẩm có nguồn tham khảo tại `data/sources/SOURCES.csv`, `data/sources/IMAGE_SOURCES.csv` và trường nguồn trong bộ JSON khởi tạo. Nguồn ảnh thuộc các chủ sở hữu tương ứng. Tồn kho, số khung/số máy `LOCALTEST` và giao dịch kiểm thử là dữ liệu mô phỏng phục vụ bài tập.

## Kiểm tra

- Backend: `./Test-Backend.ps1` trên môi trường Docker đã thiết lập. Script cấp cấu hình kiểm thử tường minh; helper tạo schema/role và database Mongo ngẫu nhiên dành riêng cho test, không dọn dữ liệu ứng dụng. Báo riêng số kiểm thử đạt, lỗi và bỏ qua.
- Frontend: `npm test`, `npm run build` trong `frontend/`.
- API: import collection trong [postman/](postman/README.md) hoặc chạy `./Test-Api.ps1`. Collection dùng dữ liệu thử và kiểm tra cả trường hợp lỗi.
- Swagger/OpenAPI: `http://127.0.0.1:8080/swagger-ui/index.html`, JSON tại `/v3/api-docs` trong profile local; đổi cổng nếu đã cấu hình cổng khác.
- Kiểm tra bản sao sạch: `node tools/verify-clean-install.mjs`. Công cụ tạo thư mục thử riêng trong `.runtime`, dùng các cổng 15433/27028/18080/15173. Không thao tác Git. Xem báo cáo trong `.runtime/clean-install-latest.json`; bản thử được giữ để kiểm tra tiếp.
- Hồ sơ nộp: [nhật ký AI](docs/NHAT-KY-AI.md), [dự thảo tự đánh giá](docs/TU-DANH-GIA-AI.md), [đánh giá chéo](docs/DANH-GIA-CHEO.md), [luyện bảo vệ](docs/BAO-VE.md). Những phần tên, tỷ lệ, điểm và trải nghiệm cá nhân phải được sinh viên tự xác nhận; các bản nháp không thay chữ ký/cam kết thật.
- [Kết quả kiểm tra và giới hạn xác nhận](docs/KET-QUA-KIEM-TRA.md), dữ liệu kiểm tra đã loại thông tin nhạy cảm tại `docs/verification.json`.

## Phạm vi sau thu gọn

Giữ sản phẩm/biến thể, hãng/danh mục, giỏ hàng, wishlist, đánh giá đã mua, địa chỉ,
đặt hàng, thu/hoàn tiền mặt, số khung/số máy, trả hàng, bảo hành,
khuyến mãi và lịch sử giá, AI, tracking và Outbox. Đổi mật khẩu khi đang đăng nhập
và làm mới phiên đăng nhập vẫn giữ. Báo cáo tính lợi nhuận gộp.

Nhập kho trực tiếp theo biến thể, số lượng, giá vốn và số khung/số máy đối với xe.
Gửi lại cùng mã yêu cầu không cộng tồn lần nữa. Không còn nhà cung cấp/phiếu nhập
nháp, biên bản bàn giao riêng, quên/khôi phục mật khẩu, nguồn sản phẩm/ảnh trong
MongoDB, tương thích theo năm/phiên bản hay lịch sử phản hồi đánh giá. Vẫn giữ ảnh
Cloudinary, màu, phản hồi hiện tại và tương thích theo mẫu xe.

Các phần đã bỏ trước đó: bài viết, lịch hẹn/yêu cầu tư vấn, phiếu hỗ trợ,
dịch vụ sửa chữa/bảo dưỡng, thông báo, nhật ký quản trị/lịch sử trạng thái,
thư viện quản lý ảnh nâng cao, phiếu kiểm kê và sửa sai chứng từ tiền mặt.

Flyway V17–V19 nâng cấp database cũ: sao lưu dữ liệu tính năng đã bỏ vào bảng
`retired_feature_data` trước khi bỏ bảng, bảo toàn số thu/hoàn đã điều chỉnh.
MongoDB cũng lưu bản dự phòng trước khi gỡ các trường metadata/lịch sử cũ.
Không sửa/xóa các migration V1–V18 đã áp dụng; không xóa Docker volumes hay
nạp lại bộ khởi tạo vào database đang có đơn hàng.

Sau khi bỏ khôi phục mật khẩu và Payment: **21 JPA entity + 11 MongoDB document**.
Trong phạm vi sơ đồ 70 thành phần trước đây, còn **42** (32 lớp dữ liệu chính,
7 record và 3 enum). Sổ địa chỉ `Address` và `RefreshToken` vẫn giữ.

Thanh toán chỉ dùng tiền mặt. Không còn entity `Payment`, enum `PaymentMethod`
hay bảng `payment`. Tổng tiền đã nhận, người xác nhận và thời điểm xác nhận gần
nhất nằm trên `Order`; API xác nhận nhận tổng lũy kế kèm số tiền trước đó để
chặn cập nhật bằng dữ liệu cũ. Xác nhận lại cùng tổng không cộng tiền lần nữa.
Chỉ hoàn tất đơn khi đã thu đủ; phiếu hoàn `Refund` vẫn được giới hạn bởi tiền
thực nhận. Không lưu từng lần thu thành phiếu riêng. Báo cáo bán hàng tính doanh
thu theo ngày hoàn tất đơn, trừ khoản hoàn theo ngày hoàn tiền.
Flyway V19 chuyển tổng thu còn hiệu lực vào đơn, lưu phiếu thu cũ trong
`retired_feature_data`, rồi bỏ bảng `payment`. Khởi động lại backend để áp dụng;
không cần xóa volume hay nạp lại dữ liệu. API checkout mặc định `CASH` khi bỏ
`paymentMethod`; nếu gửi trường này, chỉ chấp nhận `CASH`.
