# Nhật ký sử dụng AI MotoShop

**Bản nháp minh chứng cần nhóm xác nhận, chưa phải bản cam kết để nộp.** Chưa có MSSV, tên, phân công và tỷ lệ tự làm nên các ô đó để trống. Các mục được tổng hợp từ quá trình trao đổi và kiểm tra đã có; không trình bày bản tổng hợp này như nhật ký đã được sinh viên ghi đồng thời từ đầu. Từ thời điểm này, ghi tiếp ngay khi thực hiện công việc đáng kể.

## Thông tin

- Tên đề tài: Hệ thống bán xe máy và phụ kiện MotoShop.
- Nhóm/lớp: [nhóm điền].
- Thành viên, MSSV, phần việc: [nhóm điền đúng thực tế].
- Repository: [nhóm điền sau khi thống nhất nơi nộp].
- Công cụ được sử dụng trong quá trình hỗ trợ này: ChatGPT/Codex. Bổ sung công cụ khác nếu nhóm thực sự dùng.
- Phân biệt AI hỗ trợ viết bài với Gemini tích hợp trong sản phẩm. Hai việc này cần mô tả riêng.

## Các tình huống có thể đối chiếu

| Mục | Ngày/người dùng | Mục đích và yêu cầu chính | Điểm cần kiểm tra/lỗi thực tế | Cách xử lý và bằng chứng |
| --- | --- | --- | --- | --- |
| 1 | [đối chiếu chat] | Hoàn thiện bán xe và phụ kiện, chỉ khách chưa đăng nhập/khách/admin, chỉ tiền mặt | Phải đối chiếu vai trò, enum thanh toán và API với yêu cầu, không giữ quyền thừa | AI chỉnh code theo yêu cầu của người dùng; nhóm cần đọc `ApiAccessPolicy`, `UserRole`, các luồng thu/hoàn và test tương ứng |
| 2 | [đối chiếu chat] | Đặt hàng qua chat, xử lý xe giá trị cao | Không được lấy một câu trả lời model làm xác nhận đơn/thu tiền; giá/tồn có thể thay đổi | Có draft báo giá, hạn dùng, xác nhận và kiểm tra lại trong `ChatOrderService`; nhóm cần tự thử giá thay đổi/hết tồn/xác nhận lặp |
| 3 | [đối chiếu chat] | Chuyển ảnh lên Cloudinary, giữ ảnh gốc và phông | Upload thật gặp ảnh vượt giới hạn file/điểm ảnh; không thể chỉ nói cấu hình xong là đã chuyển | Người dùng chọn WebP lossless và bản tối đa 4K; AI thực hiện tối ưu và code tiếp tục migration. Báo cáo `cloudinary-verification.json` trong bản lưu công cụ/dữ liệu ngoài repository: 1.737 URL, 19 file tải lại khớp checksum |
| 4 | [đối chiếu chat] | Đối chiếu yêu cầu dùng DTO | API quản lý đánh giá trả trực tiếp document `Review` | AI bổ sung `ManagedReviewDto` và kiểm thử quyền/hợp đồng response. Nhóm cần tự đọc diff/file và xác nhận trước khi khai báo đã hiểu |
| 5 | [đối chiếu chat] | Chuẩn bị clone về chạy với Docker chỉ hai database | Máy mới không có `.runtime`, mật khẩu hay dữ liệu của máy tác giả | Chuẩn bị Compose, cấu hình riêng, Flyway và initializer Java; xem báo cáo kiểm tra bản sao sạch sau khi chạy thành công |
| 6 | [đối chiếu chat] | Kiểm thử có trường hợp thất bại | Một lượt test thiếu cấu hình test database nên các test tích hợp được bỏ qua | Cần chạy `Test-Backend.ps1` với database kiểm thử rõ ràng và báo riêng số đạt/bỏ qua; không lấy số test được tìm thấy làm số test đã chạy |
| 7 | [đối chiếu chat] | Kiểm tra ảnh sau khi đổi màu | Ảnh chụp quá sớm có thể thiếu phần đã decode nhưng chưa vẽ xong; đây là vấn đề thời điểm chụp, chưa đủ kết luận ảnh nguồn hỏng | Đợi ảnh và khung hình vẽ xong, kiểm tra lại screenshot; không sửa/vẽ lại ảnh chỉ vì ảnh chụp tạm thời |

Các việc trong bảng được AI hỗ trợ hoặc trực tiếp thực hiện ở mức đáng kể. Không ghi thành “sinh viên tự viết/sửa” nếu sinh viên chỉ yêu cầu, lựa chọn hoặc duyệt kết quả. Thêm file/commit thật sau khi các thành viên tự thực hiện và kiểm tra; hiện chưa điền commit vì người dùng yêu cầu chưa thao tác Git.

## Ghi các lượt tiếp theo

| Ngày | Người dùng/MSSV | Công cụ | Mục đích | Prompt chính | AI sai/chưa phù hợp ở đâu | Ai sửa, sửa gì | Bằng chứng kiểm tra | File/commit thật |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | |

## Tỷ lệ sử dụng AI do nhóm tự khai báo

| Phần việc | Tự làm % | Có AI hỗ trợ % | Căn cứ và vai trò thực tế |
| --- | --- | --- | --- |
| Thiết kế CSDL/entity | | | |
| Repository/Service | | | |
| Controller/REST API | | | |
| Bảo mật | | | |
| Kiểm thử | | | |
| Giao diện/tài liệu | | | |

Không tự chia tỷ lệ để làm đẹp báo cáo. Hai cột phần trăm trên cùng một dòng phải thể hiện cách nhóm đã thống nhất và giải thích được.

## Tự đánh giá 1–2 trang

Phần sau là dàn ý, mỗi thành viên/nhóm cần bổ sung trải nghiệm thật rồi trình bày theo mẫu giảng viên:

1. AI hỗ trợ hiệu quả ở đâu: phân tích luồng, xây code, dữ liệu sản phẩm, xử lý ảnh, kiểm thử. Nêu một việc cụ thể, prompt và kết quả có thể kiểm tra.
2. AI chưa đủ tin cậy ở đâu: giới hạn dịch vụ chỉ lộ ra khi upload thật, thiếu hồ sơ nộp mặc dù sản phẩm có nhiều chức năng, test bị bỏ qua khi thiếu cấu hình. Phân biệt lỗi lập trình, thay đổi yêu cầu và lỗi môi trường.
3. Nhóm đã tự làm gì để kiểm tra: [điền việc thực sự đã đọc/chạy/sửa; ai làm, khi nào, bằng chứng]. Các kiểm tra do AI chạy phải được ghi đúng là AI thực hiện, không thay cho phần tự kiểm tra của sinh viên.
4. Kiến thức thực sự hiểu thêm: [mỗi người nêu điều mình giải thích và thực hiện được, không sao chép danh sách công nghệ].
5. Nếu làm lại: ghi nhật ký ngay từ đầu, kiểm tra từng luồng, quản lý cấu hình riêng, luyện sửa mã không dùng AI và nhận phần việc vừa sức.

Chỉ chuyển sang mẫu cam kết, ghi tên/ký sau khi nhóm xác nhận nội dung đúng thực tế. Trong mẫu Word đã cung cấp, phần tự đánh giá nằm ở mục 5 dù tài liệu tiêu chí có chỗ ghi nhầm mục.
