# Kiểm tra API MotoShop

Import `MotoShop.postman_collection.json` và `MotoShop.postman_environment.json` vào Postman. Đặt `baseUrl` đúng cổng backend và điền mật khẩu admin trong môi trường riêng, không sửa collection để chứa mật khẩu. Setup tạo sẵn môi trường riêng tại `.runtime/postman.local.environment.json`.

Chạy toàn bộ collection theo thứ tự bằng Collection Runner hoặc `./Test-Api.ps1`. Cần backend và hai database đang chạy. Công cụ dòng lệnh dùng Newman 6.2.1 cho định dạng collection v2.1; lần đầu cần mạng để tải qua npx, không cài toàn hệ thống.

Collection có 38 request: truy cập công khai, validation, 401/403/404, đăng ký trùng, đăng nhập, chọn phụ kiện/biến thể có tồn, giỏ hàng, báo giá, tạo đơn, xác nhận lặp, hủy đơn và kiểm tra hoàn tồn, quyền đánh giá, các API quản trị chỉ đọc. Sản phẩm và ID được tìm từ API, không phụ thuộc ID của database trên máy tác giả.

Chỉ chạy trên dữ liệu thử. Mỗi lượt tạo tài khoản `postman_*` và một đơn `LOCALTEST`, sau đó hủy đơn để hoàn tồn. Đơn và tài khoản vẫn được giữ làm minh chứng; collection không xóa sổ lịch sử giao dịch. Nếu mất kết nối giữa lượt, kiểm tra và hủy đơn thử còn NEW trước khi đối soát. Không chạy đồng thời với thao tác thay đổi tồn của cùng biến thể.

Collection không thay thế bộ integration test đầy đủ về giao/nhận xe, tiền mặt, trả hàng, bảo hành và hậu mãi. Những luồng đó được kiểm tra trong backend; xem `docs/BAO-VE.md` và hướng dẫn kiểm thử. Báo cáo Newman đầy đủ có thể chứa token/mật khẩu, chỉ giữ trong `.runtime`, không đưa vào hồ sơ công khai.
