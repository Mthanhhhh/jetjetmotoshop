import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, MapPin, MessageCircle } from "lucide-react";
import { api, errorMessage } from "../api/client";
import { catalog } from "../api/catalog";
import { Button, useToast } from "../components/ui";
import { useTitle } from "../hooks/useTitle";
const schema = z.object({
  customerName: z
    .string()
    .trim()
    .min(1, "Nhập họ tên")
    .max(150, "Họ tên tối đa 150 ký tự"),
  phone: z
    .string()
    .regex(/^[+0-9 .()-]{8,20}$/, "Số điện thoại từ 8 đến 20 ký tự"),
  productId: z.string().regex(/^[1-9]\d*$/, "Chọn sản phẩm cần tư vấn"),
  requestType: z.enum(["QUOTATION", "TEST_RIDE"]),
  note: z.string().max(1000, "Tối đa 1000 ký tự"),
});
export default function ContactPage() {
  useTitle("Liên hệ & tư vấn");
  const [params] = useSearchParams();
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const show = useToast((s) => s.show);
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      productId: params.get("productId") || "",
      requestType: "QUOTATION",
      note: params.get("variant")
        ? `Xin báo giá phiên bản: ${params.get("variant")}`
        : "",
    },
  });
  const selectedProduct = useQuery({
    queryKey: ["contact-product", params.get("productId")],
    enabled: !!params.get("productId"),
    queryFn: () => catalog.product(params.get("productId")!),
  });
  const products = useQuery({
    queryKey: ["contact-products"],
    queryFn: async () => {
      const first = await catalog.products({ size: 100, sort: "name" });
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) =>
          catalog.products({ size: 100, sort: "name", page: i + 1 }),
        ),
      );
      return {
        ...first,
        content: [...first.content, ...rest.flatMap((p) => p.content)],
      };
    },
  });
  async function submit(values: z.infer<typeof schema>) {
    setError("");
    try {
      await api.post("/consultations", {
        ...values,
        productId: Number(values.productId),
      });
      setDone(true);
      show("Đã gửi yêu cầu tư vấn.");
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  return (
    <>
      <div className="page-banner">
        <div className="container">
          <span className="eyebrow">CHÚNG TÔI Ở ĐÂY ĐỂ LẮNG NGHE</span>
          <h1>Cùng tìm lựa chọn phù hợp.</h1>
          <p>Hỏi thêm về sản phẩm, xin báo giá hoặc đăng ký lái thử.</p>
        </div>
      </div>
      <div className="container section contact-grid">
        <div>
          <h2>Trò chuyện cùng MotoShop</h2>
          <p>
            Chia sẻ nhu cầu và sản phẩm bạn quan tâm. Yêu cầu được gửi trực tiếp
            đến bộ phận tư vấn.
          </p>
          <div className="contact-info">
            <MapPin />
            <div>
              <strong>Không gian MotoShop</strong>
              <p>
                Cửa hàng demo tại TP. Hồ Chí Minh.
                <br />
                Chưa công bố địa chỉ kinh doanh thực tế.
              </p>
            </div>
          </div>
          <div className="contact-info">
            <MessageCircle />
            <div>
              <strong>Thông tin chính xác trước khi quyết định</strong>
              <p>
                Giá và thông số hiện là dữ liệu học tập. Cần xác nhận trực tiếp
                trước mọi giao dịch thực tế.
              </p>
            </div>
          </div>
        </div>
        <div className="card contact-form">
          {done ? (
            <div className="empty-state">
              <CheckCircle2 size={42} />
              <h2>Đã nhận lời nhắn của bạn</h2>
              <p>
                Yêu cầu đã được lưu trong hệ thống. Đây là môi trường demo,
                không có cuộc gọi tư vấn thực tế.
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setDone(false);
                  form.reset();
                }}
              >
                Gửi yêu cầu khác
              </Button>
            </div>
          ) : (
            <form onSubmit={form.handleSubmit(submit)} noValidate>
              <h2>Bạn cần hỗ trợ gì?</h2>
              {(["customerName", "phone"] as const).map((key) => (
                <div className="form-field" key={key}>
                  <label htmlFor={key}>
                    {key === "customerName" ? "Họ và tên" : "Số điện thoại"}
                  </label>
                  <input
                    id={key}
                    type={key === "phone" ? "tel" : "text"}
                    autoComplete={key === "phone" ? "tel" : "name"}
                    {...form.register(key)}
                    aria-invalid={!!form.formState.errors[key]}
                  />
                  {form.formState.errors[key] && (
                    <p className="field-error">
                      {form.formState.errors[key]?.message}
                    </p>
                  )}
                </div>
              ))}
              <label>
                Sản phẩm quan tâm
                <select
                  {...form.register("productId")}
                  aria-invalid={!!form.formState.errors.productId}
                >
                  <option value="">Chọn một sản phẩm</option>
                  {selectedProduct.data &&
                    !products.data?.content.some(
                      (p) => p.id === selectedProduct.data?.id,
                    ) && (
                      <option value={selectedProduct.data.id}>
                        {selectedProduct.data.name}
                      </option>
                    )}
                  {products.data?.content.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {form.formState.errors.productId && (
                <p className="field-error">
                  {form.formState.errors.productId.message}
                </p>
              )}
              {products.isError && (
                <p className="field-error">
                  Chưa tải được sản phẩm.{" "}
                  <button type="button" onClick={() => void products.refetch()}>
                    Thử lại
                  </button>
                </p>
              )}
              <label>
                Nhu cầu
                <select {...form.register("requestType")}>
                  <option value="QUOTATION">Xin báo giá / tư vấn</option>
                  <option value="TEST_RIDE">Đăng ký lái thử xe máy</option>
                </select>
              </label>
              <label>
                Lời nhắn
                <textarea
                  {...form.register("note")}
                  rows={4}
                  maxLength={1000}
                  placeholder="Ngân sách, mục đích sử dụng hoặc thời gian thuận tiện…"
                />
              </label>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <Button
                disabled={form.formState.isSubmitting || products.isPending}
              >
                {form.formState.isSubmitting
                  ? "Đang gửi…"
                  : "Gửi yêu cầu tư vấn"}
              </Button>
              <p className="fine-print">
                Chỉ dùng số điện thoại minh họa khi trải nghiệm bản demo.
              </p>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
