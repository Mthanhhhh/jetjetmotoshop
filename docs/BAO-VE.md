# Chuẩn bị bảo vệ MotoShop

Tài liệu luyện tập theo ba biểu mẫu giảng viên cung cấp. Đây không phải xác nhận rằng thành viên đã hiểu code. Mỗi người cần tự thực hiện các bài tập, không dùng AI trong lượt luyện sửa mã.

## Các luồng cần giải thích

| Luồng | Các điểm cần mở trong code | Điều phải giải thích được |
| --- | --- | --- |
| Đăng nhập | `AuthController`, `AuthService`, `JwtService`, `SecurityConfig`, `ApiAccessPolicy` | Xác thực khác phân quyền; access token, refresh cookie; 401 và 403 |
| Danh mục | `ProductController`, `ProductFacade`, `ProductCoreService`, `ProductDetailsService` | DTO, phân trang/sắp xếp, SQL và Mongo, xử lý đồng bộ thất bại |
| Biến thể và xe thật | `ProductVariant`, `VehicleUnit`, `StoreBusinessService` | Mẫu xe khác phiên bản/màu và từng xe có số khung/số máy |
| Giỏ và đặt hàng | `CartService`, `SelectionService`, `ChatOrderService`, `CheckoutService` | Giỏ lưu tham chiếu; giá/tồn đọc lại; báo giá chưa giữ hàng; lúc nào trừ/hoàn tồn |
| Thu/hoàn tiền | `StoreBusinessService`, `LifecycleService`, `CommerceOperationsService` | Hiện chỉ nhận tiền mặt; điều chỉnh giữ lịch sử; tránh thu/hoàn lặp |
| Giao nhận, trả, bảo hành | `OrderService`, `LifecycleService`, `StoreBusinessService` | Chuyển trạng thái hợp lệ, quyền người xử lý, xe trả phải kiểm tra |
| AI | `ChatService`, `OrderTools`, `ChatOrderService`, `ChatOrderDraft` | Model không tự thu tiền; xác nhận từ khách; giá thay đổi/hết hàng; đơn giá trị cao nhận tại quầy |
| Ảnh | `MediaService`, `CloudinarySdkGateway`, `MediaMigrationService` | Nhị phân ở Cloudinary, metadata/URL trong CSDL, ownership ảnh đánh giá, xử lý upload thất bại |
| Tracking | `tracking` và `recommendation` | Sự đồng ý của khách, lưu MongoDB, gộp guest và user, từ chối tracking không cản mua hàng |
| Máy mới | `compose.yaml`, `Setup-Project.ps1`, migration, `StarterDataInitializer` | Docker chỉ mở hai database; Java tạo dữ liệu lần đầu; giữ dữ liệu lần sau |

## Câu hỏi và hướng trả lời

1. **Controller, Service và Repository khác nhau thế nào?** Chỉ đúng một API và đi theo dữ liệu từ request đến database rồi DTO trả về.
2. **Tại sao dùng DTO?** Giới hạn hợp đồng API, không ràng buộc giao diện với persistence model. Mở `ManagedReviewDto` và giải thích vì sao không trả actor kiểm duyệt/lịch sử nội bộ cho màn hình khách.
3. **Khi nào 400/401/403/404/409?** Lần lượt dùng ví dụ dữ liệu sai, chưa đăng nhập, khách truy cập admin, ID không tồn tại và xung đột nghiệp vụ/dữ liệu.
4. **JWT và session khác nhau thế nào?** Tìm cách token được cấp, xác minh và hết hạn trong bài; không nói JWT tự bảo đảm mọi API đều an toàn.
5. **Vì sao dùng hai database?** SQL cho quan hệ và giao dịch tài khoản/đơn/kho/tiền; MongoDB cho document chi tiết, giỏ, wishlist, đánh giá và tracking. Không có khóa ngoại SQL tự kiểm soát ID trong MongoDB.
6. **`@Transactional` bảo vệ được gì?** Xem transaction manager SQL. Không tuyên bố một annotation tự rollback cả PostgreSQL, MongoDB và file đã upload Cloudinary.
7. **LAZY/EAGER và N+1?** Mở entity có quan hệ và `ProductRepository` với `@EntityGraph`; giải thích truy vấn nào được gộp, kiểm tra SQL thay vì khẳng định toàn bài không thể có N+1.
8. **Hai khách mua món cuối cùng?** Chỉ ra transaction/khóa và bước đọc lại tồn trong checkout. Xem integration test đồng thời liên quan.
9. **Tại sao có `ChatOrderDraft`?** Lưu báo giá có thời hạn, lựa chọn cụ thể và khóa xác nhận; khi xác nhận vẫn đối chiếu giá/tồn hiện tại. Không giữ nguyên giá chỉ vì chatbot từng nói vậy.
10. **Gửi xác nhận hai lần?** Chỉ ra khóa idempotency và test trả cùng đơn; không được tạo hai giao dịch vì người dùng bấm hai lần.
11. **Đơn giá trị cao?** Chỉ ra quy tắc trong `ChatOrderService`: xác nhận điều kiện, nhận tại cửa hàng/lịch nhận và các giới hạn đang thực hiện.
12. **Màu, biến thể và xe vật lý có phải một?** Một mẫu có nhiều lựa chọn bán; một biến thể có thể có nhiều xe có số khung khác nhau.
13. **Giá sản phẩm khác giá biến thể?** Đọc hàm/trigger `refresh_variant_catalog_price` và quy tắc loại biến thể ngừng bán/giá chưa công bố.
14. **Đã hủy đơn có sửa thành DONE được không?** Đọc bảng chuyển trạng thái và kiểm tra tồn/tiền; thử request lỗi trong Postman.
15. **Flyway khác seed dữ liệu?** Flyway thực hiện migration SQL có phiên bản; initializer Java nạp bộ dữ liệu ban đầu vào hai database. Docker không tự có 442 sản phẩm.
16. **Khởi động lại có mất dữ liệu?** Volume Docker giữ dữ liệu; initializer có trạng thái/checksum và không đặt lại bộ đã hoàn tất. Không xóa volume khi chỉ muốn dừng database.
17. **Không có Gemini/Cloudinary Secret thì sao?** Danh mục/ảnh công khai và nghiệp vụ cốt lõi chạy; gọi model/tải ảnh mới cần cấu hình. Không giả báo gửi mail/upload thành công.
18. **Một lỗi AI đã gặp?** Dùng tình huống thật trong nhật ký: ảnh vượt giới hạn, DTO trả document, kiểm thử bị bỏ qua do thiếu cấu hình. Nêu rõ ai phát hiện và ai thực hiện sửa.

## Bài tập sửa mã trong 15–20 phút

Mỗi lượt thực hiện trên bản sao thử, không sửa database đang demo. Không dùng AI. Sau khi sửa phải chạy test hoặc gửi request chứng minh cả trường hợp đúng và sai.

| Bài | Việc làm | Điều kiện hoàn thành |
| --- | --- | --- |
| 1 | Bổ sung validation cho một trường request | Dữ liệu sai trả 400 có thông báo; request đúng vẫn chạy |
| 2 | Thêm lựa chọn sắp xếp tên giảm dần cho danh mục | Phân trang ổn định, lựa chọn không hỗ trợ vẫn bị từ chối |
| 3 | Giới hạn một API chỉ ADMIN | Guest 401, khách 403, admin thực hiện được |
| 4 | Viết derived query hoặc `@Query` tìm biến thể | Trả đúng danh sách và trường hợp rỗng |
| 5 | Thêm xử lý một lỗi có chủ đích trong advice | Status/hợp đồng lỗi thống nhất, không lộ stack trace/secret |
| 6 | Thêm trường DTO của đánh giá | Frontend đọc được trường cần dùng, vẫn không lộ actor nội bộ |
| 7 | Thêm cột SQL | Tạo migration mới, cập nhật entity/DTO đúng nhu cầu, không sửa migration cũ đã chạy |

## Ghi nhận luyện tập

| Ngày | Thành viên | Luồng giải thích | Bài sửa mã | Thời gian | Bằng chứng test/request | Điểm chưa hiểu |
| --- | --- | --- | --- | --- | --- | --- |
| Điền sau khi thực hiện | | | | | | |

Mỗi người cần đọc toàn bộ đồ án. Số lượng test và tính năng không thay thế khả năng tự giải thích/sửa mã.
