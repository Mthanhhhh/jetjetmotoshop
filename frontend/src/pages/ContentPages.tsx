import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bike, ShieldCheck, HeartHandshake, Compass } from "lucide-react";
import { catalog } from "../api/catalog";
import { Pagination, Skeleton, State } from "../components/ui";
import { date } from "../utils/format";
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
        MotoShop là dự án học tập môn Lập trình WWW Java. Mọi sản phẩm, giá,
        thông số và nội dung cửa hàng hiện là dữ liệu minh họa hư cấu.
      </div>
    </>
  );
}
export function ArticlesPage({ policies = false }: { policies?: boolean }) {
  useTitle(policies ? "Chính sách" : "Góc đam mê");
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ["articles", policies ? "policies" : "news", page],
    queryFn: () => catalog.articles(page, policies ? "policies" : "news"),
  });
  const rows = query.data?.content.filter((a) =>
    policies ? a.type !== "ARTICLE" : a.type === "ARTICLE",
  );
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <span className="eyebrow">
            {policies ? "AN TÂM ĐỒNG HÀNH" : "HIỂU XE. YÊU HÀNH TRÌNH."}
          </span>
          <h1>{policies ? "Chính sách & câu hỏi thường gặp" : "Góc đam mê"}</h1>
          <p>
            {policies
              ? "Những điều bạn cần biết trước khi lên đường."
              : "Câu chuyện, kinh nghiệm và cảm hứng cho những người yêu xe."}
          </p>
        </div>
      </div>
      <div className="container section">
        {query.isPending ? (
          <Skeleton count={3} />
        ) : query.isError ? (
          <State
            title="Chưa tải được bài viết"
            retry={() => void query.refetch()}
          />
        ) : rows?.length ? (
          <div className="article-grid">
            {rows.map((a, i) => (
              <Link
                className="article-card"
                to={`/bai-viet/${a.slug}`}
                key={a.slug}
              >
                <div className={`article-art art-${i % 3}`}>
                  <Bike size={62} />
                  <span>
                    {a.type === "ARTICLE"
                      ? "CHUYỆN TRÊN ĐƯỜNG"
                      : "MOTOSHOP / ĐỒNG HÀNH"}
                  </span>
                </div>
                <span className="eyebrow">
                  {a.type === "FAQ"
                    ? "CÂU HỎI THƯỜNG GẶP"
                    : a.type === "POLICY"
                      ? "CHÍNH SÁCH"
                      : "GÓC ĐAM MÊ"}{" "}
                  · {date(a.createdAt)}
                </span>
                <h2>{a.title}</h2>
                <p>{a.content.slice(0, 130)}</p>
                <span className="text-link">Đọc bài viết</span>
              </Link>
            ))}
          </div>
        ) : (
          <State title="Nội dung đang được cập nhật" />
        )}
        {query.data && (
          <Pagination
            page={page}
            pages={query.data.totalPages}
            onChange={setPage}
          />
        )}
      </div>
    </>
  );
}
export function ArticlePage() {
  const { slug = "" } = useParams();
  const query = useQuery({
    queryKey: ["article", slug],
    queryFn: () => catalog.article(slug),
    retry: false,
  });
  useTitle(query.data?.title || "Bài viết");
  return (
    <div className="container section article-detail">
      {query.isPending ? (
        <Skeleton count={1} />
      ) : query.isError ? (
        <State
          title="Không tải được bài viết"
          retry={() => void query.refetch()}
        />
      ) : (
        <>
          <Link
            className="text-link"
            to={query.data.type === "ARTICLE" ? "/tin-tuc" : "/chinh-sach"}
          >
            Danh sách bài viết
          </Link>
          <span className="eyebrow">
            MOTOSHOP / {date(query.data.createdAt)}
          </span>
          <h1>{query.data.title}</h1>
          <div className="article-body">{query.data.content}</div>
          <aside className="demo-note">
            Nội dung minh họa cho học tập. Vui lòng liên hệ cửa hàng để xác nhận
            chính sách thực tế.
          </aside>
        </>
      )}
    </div>
  );
}
