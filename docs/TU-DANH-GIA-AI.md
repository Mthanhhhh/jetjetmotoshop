# Dự thảo tự đánh giá sử dụng AI

**Nhóm cần đọc, bổ sung trải nghiệm thực tế và xác nhận trước khi chuyển sang mẫu nộp.** Văn bản này tổng hợp các sự kiện có thể đối chiếu trong quá trình hỗ trợ; không xác nhận thay năng lực hay công việc tự làm của thành viên. Nhóm/lớp, họ tên và MSSV: [điền].

## Phạm vi hỗ trợ

Trong dự án MotoShop, ChatGPT/Codex được sử dụng để hỗ trợ phân tích mô hình bán xe và phụ kiện, xây dựng và chỉnh sửa code, chuẩn bị dữ liệu sản phẩm, xử lý ảnh, viết kiểm thử và tài liệu. Mức hỗ trợ có những phần AI trực tiếp viết hoặc chỉnh sửa code và chạy công cụ. Người dùng đưa yêu cầu, điều chỉnh phạm vi như giới hạn ba nhóm người dùng, thanh toán tiền mặt và lựa chọn cách xử lý ảnh lớn. Việc xác định tỷ lệ tự làm của từng thành viên cần dựa vào hoạt động thực sự, không thể suy ra từ số dòng Java hoặc tỷ lệ ngôn ngữ trên GitHub.

AI hỗ trợ hiệu quả khi công việc có yêu cầu cụ thể và có thể kiểm tra: phân chia API, bổ sung luồng nghiệp vụ, chuẩn bị bộ dữ liệu có nguồn và xử lý một số lượng lớn ảnh. Ví dụ, quá trình chuyển ảnh lên Cloudinary không chỉ tạo code upload mà còn chạy upload thật, lưu ánh xạ URL, đối chiếu dữ liệu trong hai database và kiểm tra giao diện. Giá trị của hỗ trợ này nằm ở kết quả có minh chứng, không chỉ ở độ dài câu trả lời hoặc số lượng chức năng.

## Giới hạn và cách kiểm tra

Quá trình làm cũng cho thấy không thể coi một đề xuất của AI là kết quả đã hoàn tất. Một số ảnh bị dịch vụ từ chối vì vượt giới hạn file hoặc điểm ảnh. Người dùng đã lựa chọn tạo WebP lossless, và cho phép bản tối đa 4K khi vượt giới hạn độ phân giải, đồng thời giữ nguyên bản gốc. AI thực hiện các thay đổi và kiểm tra; báo cáo ghi nhận 1.737 URL và 19 ảnh tối ưu/trình bày tải lại khớp checksum. Việc báo cáo cần phân biệt bản giữ nguyên kích thước với bản đã giảm độ phân giải.

Khi đối chiếu bộ tiêu chí môn học, dự án có nhiều chức năng nhưng vẫn thiếu minh chứng quy trình và hướng dẫn máy mới. Một số API đánh giá còn trả trực tiếp document lưu trữ; phần này được sửa thành DTO có các trường cần cho màn hình. Một lượt kiểm thử có thể bỏ qua các test tích hợp nếu thiếu cấu hình database, nên số test được liệt kê không đồng nghĩa số test đã chạy. Quy trình kiểm tra cần đọc cả kết quả đạt, lỗi và bỏ qua, đồng thời kiểm tra các tình huống dữ liệu sai, thiếu quyền và gửi yêu cầu lặp.

Phần triển khai trên máy mới cũng cần thử thực tế. Hai database Docker mới không tự có dữ liệu của máy tác giả. Flyway tạo cấu trúc SQL, còn initializer Java nạp bộ dữ liệu mẫu vào hai CSDL. Phải kiểm tra lại sau khi khởi động để biết dữ liệu có bị nạp trùng hoặc đặt lại tồn kho hay không. Các lỗi môi trường/script được ghi nhận và sửa trong quá trình thử; chúng không nên bị bỏ khỏi nhật ký chỉ vì lượt cuối đã chạy được.

## Phần sinh viên tự đánh giá

[Nhóm bổ sung một đoạn về việc chính các thành viên đã đọc, chạy thử hoặc sửa: tên người thực hiện, luồng nghiệp vụ, thao tác, kết quả và bằng chứng. Không thay các lượt AI đã chạy bằng lời khẳng định sinh viên tự thực hiện.]

[Mỗi thành viên bổ sung kiến thức thực sự hiểu thêm và có thể tự giải thích: ví dụ transaction SQL không bao phủ MongoDB/Cloudinary, DTO khác entity, khóa chống xác nhận lặp, migration khác dữ liệu khởi tạo. Chọn nội dung đã tự kiểm chứng, không chép toàn bộ danh sách công nghệ.]

Nếu thực hiện lại, cách sử dụng AI phù hợp là chia yêu cầu thành phần có thể kiểm tra, ghi nhật ký ngay khi làm, yêu cầu bằng chứng chạy thực tế, giữ cấu hình riêng và bố trí thời gian đọc code cũng như luyện sửa mã không dùng AI. Lịch sử trao đổi và báo cáo công cụ có thể hỗ trợ đối chiếu nhưng không thay thế trách nhiệm xác nhận của sinh viên. Bản tự đánh giá cuối cần thống nhất với nhật ký, phân công và lịch sử công việc thật của nhóm.
