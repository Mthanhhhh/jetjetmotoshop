import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, Sparkles } from "lucide-react";
import { catalog } from "../api/catalog";
import { Button, Input, Pagination, Skeleton, State } from "../components/ui";
import { ProductCard } from "../components/ProductCard";
import { useTitle } from "../hooks/useTitle";
export default function SearchPage() {
  useTitle("Tìm kiếm");
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const mode = params.get("mode") || "keyword";
  const page = Math.max(0, Number(params.get("page")) || 0);
  const type = params.get("type") || "";
  const max = params.get("maxPrice") || "";
  const query = useQuery({
    queryKey: ["search", q, mode, page, type, max],
    enabled: !!q.trim(),
    queryFn: async () => {
      if (mode === "semantic") {
        const hits = await catalog.semantic(
          q,
          type || undefined,
          max || undefined,
        );
        return {
          content: hits.map((h) => h.product),
          totalElements: hits.length,
          totalPages: 1,
          page: 0,
          size: 10,
        };
      }
      return catalog.products({
        keyword: q,
        type: type || undefined,
        maxPrice: max || undefined,
        page,
        size: 12,
      });
    },
    retry: false,
  });
  function change(k: string, v: string) {
    setParams((old) => {
      const n = new URLSearchParams(old);
      if (v) n.set(k, v);
      else n.delete(k);
      n.delete("page");
      return n;
    });
  }
  return (
    <div className="container search-page section">
      <span className="eyebrow">TÌM THEO CÁCH CỦA BẠN</span>
      <h1>Bạn muốn đi đâu tiếp theo?</h1>
      <p>Tìm tên sản phẩm hoặc mô tả nhu cầu bằng ngôn ngữ tự nhiên.</p>
      <form
        className="search-form"
        onSubmit={(e) => {
          e.preventDefault();
          change(
            "q",
            String(new FormData(e.currentTarget).get("query") || "").trim(),
          );
        }}
      >
        <Search size={22} />
        <Input
          aria-label="Nội dung tìm kiếm"
          key={q}
          name="query"
          defaultValue={q}
          maxLength={200}
          placeholder="Ví dụ: xe tiết kiệm xăng cho sinh viên"
          required
        />
        <Button>Tìm kiếm</Button>
      </form>
      <div className="search-options">
        <div className="segmented" role="group" aria-label="Chế độ tìm kiếm">
          <button
            className={mode === "keyword" ? "selected" : ""}
            onClick={() => change("mode", "keyword")}
          >
            Theo từ khóa
          </button>
          <button
            className={mode === "semantic" ? "selected" : ""}
            onClick={() => change("mode", "semantic")}
          >
            <Sparkles size={16} /> Theo ngữ nghĩa
          </button>
        </div>
        <label>
          <span className="sr-only">Loại sản phẩm</span>
          <select value={type} onChange={(e) => change("type", e.target.value)}>
            <option value="">Mọi sản phẩm</option>
            <option value="MOTORBIKE">Xe máy</option>
            <option value="ACCESSORY">Phụ kiện</option>
          </select>
        </label>
        <label>
          <span className="sr-only">Giá tối đa</span>
          <Input
            type="number"
            min="0"
            value={max}
            onChange={(e) => change("maxPrice", e.target.value)}
            placeholder="Giá tối đa (₫)"
          />
        </label>
      </div>
      {mode === "semantic" && (
        <p className="hint">
          Tìm theo ngữ nghĩa hiểu nhu cầu thay vì chỉ khớp tên. Lượt tìm có thể
          cần thêm thời gian.
        </p>
      )}
      {!q ? (
        <State title="Mỗi hành trình bắt đầu từ một ý tưởng">
          Thử “mũ bảo hiểm đi mưa” hoặc “xe đi làm dưới 40 triệu”.
        </State>
      ) : query.isPending ? (
        <Skeleton />
      ) : query.isError ? (
        <State
          title="Chưa thể tìm kiếm lúc này"
          retry={() => void query.refetch()}
        >
          Bạn có thể thử tìm theo từ khóa nếu dịch vụ ngữ nghĩa đang bận.
        </State>
      ) : query.data?.content.length ? (
        <>
          <div className="section-head">
            <h2>Kết quả cho “{q}”</h2>
            <span>{query.data.totalElements} sản phẩm</span>
          </div>
          <div className="product-grid">
            {query.data.content.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
          <Pagination
            page={page}
            pages={query.data.totalPages}
            onChange={(p) =>
              setParams((old) => {
                const n = new URLSearchParams(old);
                n.set("page", String(p));
                return n;
              })
            }
          />
        </>
      ) : (
        <State title="Chưa tìm thấy sản phẩm">
          Thử cách diễn đạt khác hoặc thay đổi bộ lọc.
        </State>
      )}
    </div>
  );
}
