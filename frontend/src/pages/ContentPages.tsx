import { Bike, Compass, HeartHandshake, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useTitle } from "../hooks/useTitle";
export function AboutPage() {
  useTitle("Về MotoShop");
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <span className="eyebrow">CÂU CHUYỆN MOTOSHOP</span>
          <h1>Đồng hành từ lựa chọn đầu tiên.</h1>
          <p>Một chiếc xe phù hợp mở ra nhiều hành trình ý nghĩa.</p>
        </div>
      </div>
      <div className="container section about-grid">
        <div>
          <h2>
            Chúng tôi tin vào
            <br />
            những lựa chọn rõ ràng.
          </h2>
          <p>
            MotoShop là không gian khám phá xe máy và phụ kiện: từ thông số kỹ
            thuật, giá bán đến những món đồ tương thích với chiếc xe của bạn.
          </p>
          <p>
            Chúng tôi muốn việc tìm hiểu chiếc xe mới trở nên dễ dàng, để bạn tự
            tin lựa chọn theo nhu cầu và ngân sách.
          </p>
          <Link className="button primary" to="/xe-may">
            Tìm chiếc xe của bạn
          </Link>
        </div>
        <div className="about-art">
          <Bike size={150} strokeWidth={1} />
          <span>
            MỖI CUNG ĐƯỜNG
            <br />
            MỘT CÂU CHUYỆN.
          </span>
        </div>
      </div>
      <div className="container values-grid section">
        {[
          [
            ShieldCheck,
            "Thông tin minh bạch",
            "Thông số, giá và tồn kho được trình bày rõ ràng.",
          ],
          [
            HeartHandshake,
            "Tư vấn tận tâm",
            "Bắt đầu từ nhu cầu thực tế của người sử dụng.",
          ],
          [
            Compass,
            "Lựa chọn phù hợp",
            "Tìm xe và phụ kiện theo cách riêng của bạn.",
          ],
        ].map(([Icon, title, text]) => {
          const I = Icon as typeof Bike;
          return (
            <article className="card" key={String(title)}>
              <I size={30} />
              <h3>{String(title)}</h3>
              <p>{String(text)}</p>
            </article>
          );
        })}
      </div>
      <div className="container demo-note">
        Khám phá các dòng xe và phụ kiện phù hợp với nhu cầu của bạn. MotoShop
        giúp bạn tìm hiểu thông tin và lựa chọn trước khi mua.
      </div>
    </>
  );
}
