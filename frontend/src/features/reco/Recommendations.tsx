import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { catalog } from "../../api/catalog";
import { useAuth } from "../../store/auth";
import { anonymousId } from "../tracking/identity";
import { ProductCard } from "../../components/ProductCard";
import { Skeleton, State } from "../../components/ui";
export function Recommendations({ productId }: { productId?: number }) {
  const user = useAuth((s) => s.user);
  const anon = anonymousId();
  const query = useQuery({
    queryKey: ["recommendations", user?.id ?? anon, productId],
    queryFn: () =>
      catalog.recommendations(productId ? "product" : "home", productId, anon),
    retry: 1,
  });
  return (
    <section className="section">
      <div className="section-head">
        <div>
          <span className="eyebrow">
            <Sparkles size={15} /> KHÁM PHÁ THÊM
          </span>
          <h2>Gợi ý cho bạn</h2>
        </div>
        <p>
          {user
            ? "Dành riêng cho hành trình của bạn."
            : "Một vài lựa chọn để bắt đầu hành trình."}
        </p>
      </div>
      {query.isPending ? (
        <Skeleton />
      ) : query.isError ? (
        <State title="Chưa tải được gợi ý" retry={() => void query.refetch()} />
      ) : query.data.length ? (
        <div className="product-grid">
          {query.data.map((item) => (
            <ProductCard
              key={item.product.id}
              product={item.product}
              reason={item.reason}
              source={productId ? "reco:product" : "reco:home"}
              turn={`${productId || "home"}:${query.dataUpdatedAt}`}
            />
          ))}
        </div>
      ) : (
        <State title="Chưa có gợi ý phù hợp">
          Bạn có thể khám phá danh mục xe máy và phụ kiện.
        </State>
      )}
    </section>
  );
}
