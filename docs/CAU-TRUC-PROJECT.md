# Cấu trúc sau khi dọn dự án

| Thư mục / file | Mục đích |
| --- | --- |
| `backend/src/main` | Code Java, cấu hình và migration SQL; giữ nguyên các migration đã phát hành |
| `backend/src/test` | Kiểm thử backend |
| `backend/docs` | Tài liệu nghiệp vụ và bộ sơ đồ cuối; mở `XEM-HAI-SO-DO.html` để xem theo nhóm |
| `frontend/src`, `frontend/public` | Code giao diện và tài nguyên còn dùng |
| `data/starter` | Bộ JSON khởi tạo trên máy mới, gồm URL ảnh Cloudinary công khai |
| `data/sources` | Nguồn tham khảo sản phẩm và ảnh |
| `docker`, `compose.yaml` | Chỉ chạy PostgreSQL và MongoDB |
| `tools`, các file `.ps1` | Thiết lập, chạy và kiểm tra dự án |
| `postman`, `docs` | Kiểm tra API, hướng dẫn và hồ sơ bài nộp |

## Những gì đã tách riêng

Các công cụ cào/xử lý ảnh, JSON trung gian, ảnh gốc, bằng chứng kiểm tra cũ, nguồn dựng sơ đồ và sơ đồ phiên bản trước được lưu ngoài repository. Trên máy tác giả, bản lưu nằm tại `T:/docs/jetjetmotoshop-clean-2026-11-30`, giữ cấu trúc đường dẫn cũ. Phần `.runtime` trong bản lưu có thể chứa thông tin riêng; không công khai toàn bộ bản lưu.

Máy mới không cần bản lưu này để chạy. Backend đọc `data/starter` và hiển thị ảnh Cloudinary. Khi cần chạy lại công cụ chuyển ảnh cục bộ cho dữ liệu cũ, phải khôi phục các file nguồn tương ứng; xem `backend/docs/CLOUDINARY.md`.

## File riêng và file có thể sinh lại

`.env`, dữ liệu database, ảnh upload và thông tin tài khoản trên máy đang sử dụng không phải file rác. Không xóa cả `.runtime` hoặc volume để dọn dự án. Cấu hình native cũ vẫn được giữ tương thích; máy mới dùng hai database Docker theo README.

`backend/target`, `frontend/dist`, `frontend/node_modules` là kết quả build hoặc thư viện có thể tạo lại. Chúng không được đưa lên GitHub. Dọn xong rồi chạy build/test sẽ tạo lại một phần các thư mục này; đó là hoạt động bình thường. Cấu hình IDE đang dùng được giữ riêng và cũng không đưa lên Git.

Commit dọn file chỉ làm gọn phiên bản hiện tại. Ảnh và file đã từng commit vẫn nằm trong lịch sử Git; không viết lại lịch sử repository trong lần dọn này.
