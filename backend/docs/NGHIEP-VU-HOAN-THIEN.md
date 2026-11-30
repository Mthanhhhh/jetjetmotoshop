# Các luồng đã hoàn thiện

Ngày đối soát nghiệp vụ: 27/11/2026. Cách triển khai hiện tại: backend chạy trên Windows/IntelliJ, frontend chạy bằng Node.js; PostgreSQL và MongoDB chạy trong Docker. Xem README để thiết lập.

## Quyền sử dụng

- Khách chưa đăng nhập: xem/tìm sản phẩm, giỏ khách, tư vấn, chat; đăng ký và yêu cầu khôi phục tài khoản. Không tạo đơn hoặc đọc dữ liệu riêng của khách khác.
- Khách đã đăng nhập (`ROLE_CUSTOMER`): hồ sơ, đổi mật khẩu, địa chỉ, giỏ/wishlist, checkout, báo giá chat, xác nhận đơn, hủy đơn NEW, đánh giá, trả hàng, bảo hành và lịch sử của chính mình.
- Quản lý (`ROLE_ADMIN`): danh mục/thương hiệu, sản phẩm/biến thể, kho/số khung/số máy, xác nhận và giao đơn, thu/hoàn/điều chỉnh tiền mặt, đổi trả, kiểm tra xe, bảo hành, ưu đãi, tài khoản, khôi phục tài khoản, kiểm duyệt đánh giá, nội dung, tư vấn, báo cáo, outbox và reindex AI. Không dùng tài khoản quản lý để mua hàng.
- `GUEST` là trạng thái chưa đăng nhập, không lưu thành chức vụ trong users. Migration V11 chuyển các tài khoản SELLER hiện có sang ADMIN.

## Đặt hàng bằng tin nhắn

1. AI tìm/đối chiếu sản phẩm và hỏi lại khi chưa rõ phiên bản, màu hoặc kích cỡ.
2. `prepareOrder` chỉ tạo báo giá, dùng quy tắc khuyến mãi chung với checkout; không trừ tồn hoặc thu tiền.
3. Báo giá lưu SQL, gắn đúng khách hàng, hết hạn sau 15 phút. Có thể xem lại trong chat hoặc hồ sơ.
4. Khách kiểm tra dòng hàng, số lượng, tổng tiền, thông tin nhận hàng và tự bấm xác nhận. Model không có công cụ xác nhận đơn.
5. Đơn có xe hoặc từ 20 triệu đồng chỉ nhận tại cửa hàng. Mỗi đơn chat tối đa một xe; cần lịch nhận ở tương lai và xác nhận điều kiện bàn giao.
6. Khi xác nhận, khóa dữ liệu và kiểm tra giá, quà tặng, tồn và quyền sở hữu lần nữa. Nếu giá/quà thay đổi, rollback cả đơn, tồn và outbox, yêu cầu báo giá mới.
7. Chống tạo trùng bằng mã báo giá và khóa giao dịch. Đơn mới ở trạng thái NEW; admin xác nhận, gán số khung/số máy, ghi nhận đủ tiền mặt rồi mới bàn giao/hoàn thành.

## Tài khoản và dữ liệu tra cứu

- Đổi mật khẩu kiểm tra mật khẩu cũ, thu hồi refresh token và làm mất hiệu lực access token cũ bằng dấu phiên bản thông tin đăng nhập.
- Quên mật khẩu: khách nhập email; phản hồi giống nhau dù email tồn tại hay không. Admin xác minh chủ tài khoản rồi cấp liên kết một lần, hiệu lực 15 phút. Khóa token chỉ lưu dạng hash; có ghi người cấp và cách xác minh. Đây là quy trình qua quản lý, không tự gửi email khi chưa cấu hình dịch vụ thư.
- Danh mục/thương hiệu có thêm, sửa, xóa; không xóa dữ liệu đang được sản phẩm sử dụng.
- Khách sửa/xóa đánh giá của chính mình. Admin ẩn/khôi phục kèm lý do; đánh giá bị ẩn không tính vào thống kê công khai. Cập nhật Mongo theo từng trường để tránh ghi đè kết quả kiểm duyệt khi xử lý đồng thời.
- Có giao diện tra cứu lịch sử giá, kiểm kê, biến động tồn, giao nhận, tiền mặt, ưu đãi và bảo hành. Khách chỉ xem lịch sử đơn/bảo hành của mình.
- Chặn bảo hành trùng chưa kết thúc và chặn trả hàng trong lúc đang bảo hành; hoàn tất luồng hiện tại trước khi chuyển sang luồng khác.

## Kiểm chứng

- 232 kiểm thử backend đã chạy và đạt (233 tổng cộng). Một kiểm thử công cụ dọn namespace không chạy vì không chỉ định manifest; các bộ tích hợp nghiệp vụ đã chạy trên PostgreSQL/MongoDB riêng biệt, không dùng database ứng dụng để test phá hủy.
- 38 kiểm thử frontend đạt; build thành công.
- API thực: quyền ba nhóm, danh mục/thương hiệu, mật khẩu/khôi phục, báo giá/xác nhận/chống trùng, xe nhận tại cửa hàng, đánh giá và lịch sử.
- Model Google Gemini thật đã tạo báo giá qua tool; trình duyệt thật đã xác nhận báo giá đó thành đơn, xem lịch sử rồi hủy giao dịch kiểm tra.
- Giao diện đã kiểm tra ở 1440, 768 và 390 px, không tràn ngang ở màn hình hồ sơ; không lỗi JavaScript.
- Các giao dịch kiểm tra có nhãn LOCALTEST; thông tin sản phẩm lấy từ nguồn công khai, còn tồn kho và số khung/số máy là dữ liệu nội bộ chạy thử.

Xem bằng chứng JSON trong data/catalog/completion-*.json và data/catalog/verification/completion-browser-results.json tại thư mục gốc dự án.

## Các nhóm nghiệp vụ và điều kiện hoàn tất

| Nhóm | Khách | Quản lý và điều kiện xử lý |
| --- | --- | --- |
| Sản phẩm | Xem, lọc, tìm, chọn phiên bản/màu/kích cỡ, ảnh theo màu | Quản lý thương hiệu, danh mục, sản phẩm, biến thể; giá danh mục là giá thấp nhất lớn hơn 0 của biến thể đang bán. Giá 0 có nghĩa chưa công bố, phải xin báo giá. |
| Kho | Chỉ đặt số lượng còn bán được | Nhập hàng, nhập xe có số khung/số máy, đối soát tồn tổng/biến thể/xe vật lý, điều chỉnh có lý do và lịch sử. Danh sách gán xe lọc theo biến thể/trạng thái trước khi phân trang. |
| Tài khoản | Đăng ký, đăng nhập/refresh/logout, đổi/khôi phục mật khẩu, sửa hồ sơ, quản lý địa chỉ | Khóa/mở tài khoản, đổi CUSTOMER/ADMIN, bảo vệ admin cuối cùng và cấp liên kết khôi phục sau xác minh. Mỗi khách chỉ có một địa chỉ mặc định. |
| Giỏ và wishlist | Giỏ khách được hợp nhất khi đăng nhập; giỏ/wishlist cá nhân; kiểm tra lại biến thể, giá và tồn khi đặt | Không dùng tài khoản admin để mua. Tác vụ đồng bộ SQL–Mongo chạy qua outbox và có thể thử lại. |
| Đơn hàng | Checkout có chống gửi lặp; đọc lịch sử của mình; hủy khi còn NEW | Xác nhận, gán xe, giao hàng/nhận tại cửa hàng, hoàn tất; lưu tên phiên bản tại lúc mua, giá và chính sách ưu đãi đã áp dụng. |
| Tiền mặt | Xem sổ tiền của đơn mình | Chỉ tiền mặt. Phiếu thu/hoàn chống lặp, không thu/hoàn quá mức cho phép. Sửa sai bằng phiếu đảo/điều chỉnh có lý do/người thực hiện. Không hoàn tất khi chưa thu đủ. |
| Giao thất bại | Theo dõi diễn biến đơn | Ghi lý do giao thất bại/không đến nhận; nhận hàng hoàn, kiểm tra rồi xử lý tồn. Xe chờ kiểm tra không tự trở lại kho bán. |
| Trả hàng | Yêu cầu trên dòng đã mua, trong điều kiện/thời hạn cho phép | Duyệt/từ chối, nhận hàng/quà, hoàn tiền liên kết yêu cầu trả; xe cần kết luận nhập lại kho/chờ sửa/loại khỏi bán. |
| Bảo hành | Tạo yêu cầu đủ điều kiện, xem từng bước của mình | Tiếp nhận → đang sửa/chờ linh kiện → sửa xong → trả khách; có lịch sử. Chặn yêu cầu trùng và xung đột với trả hàng đang xử lý. |
| Đánh giá | Chỉ đánh giá hàng đã mua; sửa/xóa đánh giá của mình | Ẩn/khôi phục kèm lý do; đánh giá ẩn không tính điểm công khai. |
| Tư vấn và nội dung | Gửi tư vấn/báo giá/lái thử; đọc bài viết và chính sách | Tiếp nhận và xử lý yêu cầu; quản lý bài viết, ưu đãi, quà tặng và báo cáo. Phiên bản cần báo giá được đưa vào ghi chú yêu cầu. |
| AI và tracking | Chat/tìm sản phẩm, báo giá có xác nhận; đồng ý/từ chối tracking và xóa dữ liệu tracking của mình | Quản lý reindex, báo cáo hành vi; phân tách chủ sở hữu lịch sử chat. Model không được tự thu tiền hoặc tự xác nhận đơn. |
| Vận hành | Không truy cập dữ liệu vận hành | Lịch sử giá/kho/xe/giao nhận/tiền/bảo hành, sự kiện lỗi, lịch thử lại và xử lý outbox lỗi kéo dài. |

## Dữ liệu sản phẩm và giới hạn thực tế

- Bộ mở rộng gồm 442 sản phẩm: 388 mẫu/phiên bản xe thuộc 19 thương hiệu xe và 54 phụ kiện; 1.390 biến thể, 1.960 ảnh nguyên bản. Danh sách nguồn/giá/thời điểm lấy lưu tại `data/catalog/SOURCES.csv`.
- Cào các trang mẫu xe/phiên bản/màu tìm thấy ở những nguồn đã ghi nhận; không khẳng định bao phủ mọi mẫu lịch sử của mọi hãng trên thế giới. Các phiên bản theo năm được giữ riêng khi nguồn công bố riêng.
- 95 biến thể chưa có giá công khai: hiển thị liên hệ, không đặt đơn giá 0, không tạo tồn chạy thử cho chúng.
- Giữ nguyên ảnh nguồn và kiểm tra SHA-256. Một số trang cũ chỉ cung cấp ảnh gốc 500–552 px; ghi rõ các ngoại lệ trong `expansion-final-report.json`, không phóng giả ảnh.
- Tên xe, màu, thông số và ảnh là dữ liệu nguồn công khai. Tài khoản, tồn, số khung/số máy và giao dịch LOCALTEST là dữ liệu chạy thử; chưa phải kho thương mại có xe thật.
- Khôi phục mật khẩu hiện qua admin xác minh, chưa tự gửi email. Giao hàng được quản lý nội bộ, chưa gọi hãng vận chuyển bên ngoài; không có thanh toán ngân hàng. Hai phần sau phù hợp phạm vi chạy đồ án hiện tại.

## Cập nhật tìm kiếm AI khi gián đoạn

- Chạy Gemini và embedding thực trên cấu hình local. Chỉ mục sản phẩm đọc cả PostgreSQL và chi tiết MongoDB.
- Khi nhà cung cấp tạm giới hạn tần suất hoặc lỗi dịch vụ, tác vụ thử lại có khoảng chờ; không xóa phần chỉ mục đã hoàn tất.
- Trang quản lý AI có nút Bổ sung mục còn thiếu để tiếp tục sản phẩm chưa xử lý. Khi sửa nội dung cũ, dùng cập nhật toàn bộ.
- Ba bài chính sách nội bộ đã được soạn theo luồng của dự án: tiền mặt/bàn giao, trả hàng/bảo hành và đặt qua trò chuyện. Đây là nội dung cửa hàng trong đồ án, không giả làm chính sách của hãng.
