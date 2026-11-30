import { useMediaUrls, mediaUrl } from "../features/catalog/mediaUrls";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ShieldCheck,
  Wrench,
  MapPin,
  Bike,
  HardHat,
  Zap,
  CircleCheck,
} from "lucide-react";
import { catalog } from "../api/catalog";
import { Recommendations } from "../features/reco/Recommendations";
import { ProductCard } from "../components/ProductCard";
import { Skeleton, State } from "../components/ui";
import { useTitle } from "../hooks/useTitle";
export default function HomePage() {
  const urls = useMediaUrls((s) => s.urls);
  useTitle("Chọn xe. Chọn hành trình");
  const query = useQuery({
    queryKey: ["products", "home"],
    queryFn: () =>
      catalog.products({ type: "MOTORBIKE", size: 4, sort: "newest" }),
  });
  const articles = useQuery({
    queryKey: ["articles", "news", 0],
    queryFn: () => catalog.articles(0, "news"),
  });
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow light">
              <span className="small-rule" /> CÙNG BẠN TRÊN MỌI CUNG ĐƯỜNG
            </span>
            <h1>
              CHỌN XE.
              <br />
              CHỌN <em>HÀNH TRÌNH.</em>
            </h1>
            <p>
              Từ những chuyến đi hằng ngày đến cung đường chưa từng khám phá.
              Tìm chiếc xe và phụ kiện dành cho bạn.
            </p>
            <div className="hero-buttons">
              <Link className="button primary" to="/xe-may">
                Khám phá xe máy
              </Link>
              <Link className="button hero-secondary" to="/phu-kien">
                Tìm phụ kiện
              </Link>
            </div>
            <div className="hero-proof">
              <span>
                <CircleCheck size={16} /> Thông tin rõ ràng
              </span>
              <span>
                <CircleCheck size={16} /> Tư vấn tận tâm
              </span>
            </div>
          </div>
          <div className="hero-art hero-cutout-stage">
            <img
              src={mediaUrl(
                "/catalog-presentation/zontes-350vx-banner.png",
                urls,
              )}
              alt="Zontes 350VX màu xám bạc"
              className="hero-motorcycle"
              loading="eager"
              fetchPriority="high"
            />
            <div className="hero-caption">
              <span>ĐƠN GIẢN. LINH HOẠT. ĐẦY CÁ TÍNH.</span>
              <strong>Khởi đầu một hành trình mới.</strong>
            </div>
          </div>
        </div>
      </section>
      <div className="trust-strip container">
        <div>
          <ShieldCheck />
          <span>
            <strong>An tâm lựa chọn</strong>
            <small>Giá và thông tin minh bạch</small>
          </span>
        </div>
        <div>
          <Wrench />
          <span>
            <strong>Hiểu chiếc xe của bạn</strong>
            <small>Thông số & phụ kiện phù hợp</small>
          </span>
        </div>
        <div>
          <MapPin />
          <span>
            <strong>Kết nối cửa hàng</strong>
            <small>Tư vấn trước khi quyết định</small>
          </span>
        </div>
      </div>
      <div className="container">
        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">BẮT ĐẦU TỪ ĐÂU?</span>
              <h2>Hành trình nào dành cho bạn?</h2>
            </div>
            <p>Mỗi nhu cầu, một lựa chọn phù hợp.</p>
          </div>
          <div className="category-grid">
            <Link className="category-tile" to="/xe-may">
              <Bike size={34} />
              <div>
                <h3>Xe máy</h3>
                <p>Đi phố, đi làm, đi muôn nơi</p>
              </div>
              <span>KHÁM PHÁ</span>
            </Link>
            <Link className="category-tile orange" to="/phu-kien">
              <HardHat size={34} />
              <div>
                <h3>Phụ kiện</h3>
                <p>Hoàn thiện từng chuyến đi</p>
              </div>
              <span>KHÁM PHÁ</span>
            </Link>
            <Link
              className="category-tile pale"
              to="/tim-kiem?q=xe%20điện&mode=semantic"
            >
              <Zap size={34} />
              <div>
                <h3>Di chuyển xanh</h3>
                <p>Tìm xe điện theo nhu cầu</p>
              </div>
              <span>KHÁM PHÁ</span>
            </Link>
          </div>
        </section>
        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">MỘT CHÚT CẢM HỨNG</span>
              <h2>Những chiếc xe mới lên kệ</h2>
            </div>
            <Link className="text-link" to="/xe-may">
              Xem tất cả xe máy
            </Link>
          </div>
          {query.isPending ? (
            <Skeleton />
          ) : query.isError ? (
            <State
              title="Chưa tải được sản phẩm"
              retry={() => void query.refetch()}
            />
          ) : query.data.content.length ? (
            <div className="product-grid">
              {query.data.content.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          ) : (
            <State title="Sản phẩm đang được cập nhật" />
          )}
        </section>
        <Recommendations />
        <section className="story-banner">
          <div>
            <span className="eyebrow light">KHÔNG CHỈ LÀ MỘT CHIẾC XE</span>
            <h2>
              Điều tuyệt nhất là
              <br />
              những nơi bạn sẽ đến.
            </h2>
            <p>
              MotoShop đồng hành từ lúc lựa chọn đến khi bạn sẵn sàng lên đường.
            </p>
            <Link className="button secondary" to="/gioi-thieu">
              Câu chuyện MotoShop
            </Link>
          </div>
          <div className="road-art" aria-hidden>
            <span>
              ĐI ĐỂ
              <br />
              KHÁM PHÁ.
            </span>
          </div>
        </section>
        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">HIỂU XE. YÊU HÀNH TRÌNH.</span>
              <h2>Góc đam mê</h2>
            </div>
            <Link className="text-link" to="/tin-tuc">
              Tất cả bài viết
            </Link>
          </div>
          {articles.data && (
            <div className="article-grid">
              {articles.data.content
                .filter((a) => a.type === "ARTICLE")
                .slice(0, 3)
                .map((a, i) => (
                  <Link
                    className="article-card"
                    key={a.slug}
                    to={`/bai-viet/${a.slug}`}
                  >
                    <div className={`article-art art-${i}`}>
                      <Bike size={60} />
                      <span>CHUYỆN TRÊN ĐƯỜNG</span>
                    </div>
                    <span className="eyebrow">GÓC ĐAM MÊ</span>
                    <h3>{a.title}</h3>
                    <p>{a.content.slice(0, 110)}</p>
                    <span className="text-link">Đọc câu chuyện</span>
                  </Link>
                ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
