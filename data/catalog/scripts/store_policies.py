"""Local shop policies matching implemented workflows; not manufacturer source material."""
import json,urllib.request
from pathlib import Path
root=Path(__file__).resolve().parents[3]
c=json.loads((root/'.runtime/credentials.json').read_text(encoding='utf-8'))
def api(method,path,body=None,token=None):
 h={'Content-Type':'application/json'}
 if token:h['Authorization']='Bearer '+token
 req=urllib.request.Request('http://127.0.0.1:8080/api'+path,None if body is None else json.dumps(body,ensure_ascii=False).encode(),h,method=method)
 with urllib.request.urlopen(req,timeout=25)as r:return json.load(r)
t=api('POST','/auth/login',{'username':c['sellerUsername'],'password':c['sellerPassword']})['accessToken']
policies=[
 ('thanh-toan-va-ban-giao','Thanh toán tiền mặt và bàn giao',
  'MotoShop hiện chỉ nhận thanh toán tiền mặt. Sau khi đặt, đơn chờ quản lý xác nhận. Khách kiểm tra đúng sản phẩm, phiên bản, màu, số lượng và số tiền trước khi nhận hàng.\n\nXe máy cần được xác nhận số khung, số máy và thu đủ tiền trước khi hoàn tất bàn giao. Với đơn giao hàng, khách theo dõi tình trạng trong mục Đơn hàng. Nếu giao không thành công hoặc khách chưa thể đến nhận, cửa hàng ghi nhận lý do để sắp xếp xử lý tiếp.\n\nAI chỉ hỗ trợ tư vấn và lập báo giá; không tự xác nhận thay khách hoặc tự ghi nhận khách đã thanh toán. Biên nhận và các khoản thu/hoàn được hiển thị trong lịch sử đơn.'),
 ('doi-tra-va-bao-hanh','Yêu cầu trả hàng và bảo hành',
  'Khách đăng nhập vào tài khoản đã mua hàng, mở đơn đã hoàn tất và chọn đúng dòng sản phẩm để gửi yêu cầu trả trong vòng 7 ngày kể từ thời điểm bàn giao. Cần ghi số lượng, lý do và đúng xe đã nhận nếu là xe máy. Cửa hàng kiểm tra yêu cầu trước khi duyệt; việc gửi yêu cầu chưa có nghĩa đã được chấp nhận.\n\nKhi trả hàng có quà tặng, cửa hàng đối chiếu cả quà đã nhận và số tiền cần hoàn. Hàng trả phải được tiếp nhận và kiểm tra; xe có thể cần sửa chữa trước khi đủ điều kiện bán lại. Khoản hoàn tiền mặt được ghi lại trên đơn.\n\nBảo hành theo thời hạn đã ghi nhận cho sản phẩm/phiên bản khi mua và điều kiện được cửa hàng xác nhận. Có thể theo dõi các bước tiếp nhận, đang sửa, chờ linh kiện, sửa xong và trả khách. Một sản phẩm đang có yêu cầu trả hoặc bảo hành chưa kết thúc cần được xử lý xong trước khi mở yêu cầu xung đột mới. Những phiên bản chưa công bố điều kiện bảo hành cần được xác nhận trước khi mua.'),
 ('dat-hang-qua-tro-chuyen','Đặt hàng qua trò chuyện',
  'Khách có thể hỏi AI về sản phẩm, phiên bản, màu, giá và tồn. Để lập báo giá đặt hàng, cần đăng nhập bằng tài khoản khách hàng và chọn rõ sản phẩm. Báo giá có hiệu lực 15 phút; báo giá chưa giữ hàng.\n\nKhách tự kiểm tra các dòng hàng, tổng tiền, thông tin nhận hàng và các điều kiện hiển thị rồi bấm xác nhận tạo đơn. Nếu giá, ưu đãi, phiên bản hoặc tồn thay đổi, cần lập báo giá mới. Không gửi tiền theo yêu cầu của một câu trả lời trong chat.\n\nĐơn qua chat có xe máy hoặc tổng giá trị từ 20 triệu đồng yêu cầu nhận tại cửa hàng và có lịch nhận. Mỗi đơn chat tối đa một xe. Cửa hàng xác nhận đơn, đối chiếu xe và tiền mặt trước khi bàn giao. Phiên bản chưa có giá công khai cần gửi yêu cầu báo giá cho cửa hàng; không thể đặt miễn phí.'),
]
existing={p['slug']:p for p in api('GET','/admin/articles?size=100',token=t)['content']}
for slug,title,content in policies:
 if slug in existing:continue
 api('POST','/admin/articles',{'slug':slug,'title':title,'content':content,'type':'POLICY','status':'ACTIVE'},t)
 print('CREATED local store policy',slug,flush=True)
(root/'data/catalog/store-policy-provenance.json').write_text(json.dumps({'origin':'Authored from implemented local shop workflows, not scraped manufacturer policies','slugs':[p[0]for p in policies]},ensure_ascii=False,indent=2),encoding='utf-8')
