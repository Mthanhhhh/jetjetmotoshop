import { MapPin, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { useTitle } from "../hooks/useTitle";
export default function ContactPage() {
  useTitle("Liên hệ MotoShop");
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <span className="eyebrow">MOTOSHOP</span>
          <h1>Liên hệ cửa hàng</h1>
          <p>
            Trao đổi trực tiếp tại cửa hàng hoặc dùng trợ lý AI để tìm hiểu sản
            phẩm.
          </p>
        </div>
      </div>
      <div className="container section contact-grid">
        <div>
          <h2>Trò chuyện cùng MotoShop</h2>
          <div className="contact-info">
            <MapPin />
            <div>
              <strong>Không gian MotoShop</strong>
              <p>
                Kết nối với MotoShop.
                <br />
                Liên hệ để được hướng dẫn đến cửa hàng.
              </p>
            </div>
          </div>
          <div className="contact-info">
            <MessageCircle />
            <div>
              <strong>Thông tin chính xác trước khi quyết định</strong>
              <p>
                Liên hệ để xác nhận giá, phiên bản, màu sắc và tình trạng sản
                phẩm trước khi đặt hàng.
              </p>
            </div>
          </div>
        </div>
        <div className="card form-stack">
          <h2>Tìm sản phẩm phù hợp</h2>
          <p>
            Mở trợ lý AI ở góc màn hình để so sánh xe, phụ kiện và chuẩn bị đơn
            hàng.
          </p>
          <Link className="button primary" to="/xe-may">
            Xem xe máy
          </Link>
        </div>
      </div>
    </>
  );
}
