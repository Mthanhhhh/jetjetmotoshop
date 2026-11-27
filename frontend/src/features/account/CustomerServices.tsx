import { AddressEditor } from "./AddressEditor";
import { MyReviews } from "./MyReviews";
import { ChatOrderDrafts } from "../chat/ChatOrderDrafts";
import { HistoryPanel } from "./HistoryPanel";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { useAuth } from "../../store/auth";
import { Button, useToast } from "../../components/ui";

export function CustomerServices() {
  const user = useAuth((s) => s.user),
    show = useToast((s) => s.show),
    [busy, setBusy] = useState(false);
  const enabled = user?.role === "ROLE_CUSTOMER";
  const addresses = useQuery({
    queryKey: ["addresses", user?.id],
    enabled,
    queryFn: async () =>
      (
        await api.get<
          {
            id: number;
            receiverName: string;
            receiverPhone: string;
            fullAddress: string;
            defaultAddress: boolean;
          }[]
        >("/me/addresses")
      ).data,
  });
  const wishlist = useQuery({
    queryKey: ["wishlist", user?.id],
    enabled,
    queryFn: async () =>
      (
        await api.get<
          { id: string; productId: number; variantId: number | null }[]
        >("/me/wishlist")
      ).data,
  });
  const requests = useQuery({
    queryKey: ["after-sales", user?.id],
    enabled,
    queryFn: async () =>
      Promise.all([
        api.get<
          { id: number; orderId: number; reason: string; status: string }[]
        >("/me/returns"),
        api.get<
          {
            id: number;
            orderId: number;
            issue: string;
            status: string;
            resolution: string;
          }[]
        >("/me/warranty"),
      ]),
  });
  if (!enabled) return null;
  async function address(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    try {
      await api.post("/me/addresses", {
        receiverName: data.get("name"),
        receiverPhone: data.get("phone"),
        fullAddress: data.get("address"),
        defaultAddress: data.get("default") === "on",
      });
      form.reset();
      await addresses.refetch();
      show("Đã lưu địa chỉ.");
    } catch (e) {
      show(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="form-stack">
      <ChatOrderDrafts />
      <MyReviews />
      <section className="card form-stack">
        <h2>Sổ địa chỉ</h2>
        {addresses.isError && <p role="alert">Chưa tải được địa chỉ.</p>}
        {addresses.data?.map((a) => (
          <div className="order-line" key={a.id}>
            <p>
              {a.receiverName} · {a.receiverPhone}
              <br />
              {a.fullAddress}
              {a.defaultAddress ? " · Mặc định" : ""}
            </p>
            <AddressEditor address={a} onSaved={() => addresses.refetch()} />
            {!a.defaultAddress && (
              <Button
                variant="ghost"
                onClick={async () => {
                  try {
                    await api.put(`/me/addresses/${a.id}`, {
                      ...a,
                      defaultAddress: true,
                    });
                    await addresses.refetch();
                  } catch (error) {
                    show(errorMessage(error));
                  }
                }}
              >
                Dùng mặc định
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  await api.delete(`/me/addresses/${a.id}`);
                  await addresses.refetch();
                } catch (error) {
                  show(errorMessage(error));
                }
              }}
            >
              Xóa địa chỉ
            </Button>
          </div>
        ))}
        <details>
          <summary>Thêm địa chỉ</summary>
          <form className="form-stack" onSubmit={(e) => void address(e)}>
            <label>
              Người nhận
              <input name="name" required maxLength={150} />
            </label>
            <label>
              Điện thoại
              <input name="phone" required pattern="[+0-9 .()\-]{8,20}" />
            </label>
            <label>
              Địa chỉ
              <textarea name="address" required maxLength={255} />
            </label>
            <label className="checkbox-label">
              <input name="default" type="checkbox" /> Dùng mặc định
            </label>
            <Button disabled={busy}>Lưu địa chỉ</Button>
          </form>
        </details>
      </section>
      <section className="card form-stack">
        <h2>Sản phẩm yêu thích</h2>
        {wishlist.isError && (
          <p role="alert">Chưa tải được danh sách yêu thích.</p>
        )}
        {wishlist.data?.length === 0 && <p>Bạn chưa lưu sản phẩm.</p>}
        {wishlist.data?.map((i) => (
          <div key={i.id}>
            <Link to={`/san-pham/${i.productId}`}>
              Xem sản phẩm #{i.productId}
              {i.variantId ? ` · phiên bản #${i.variantId}` : ""}
            </Link>
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  await api.delete(`/me/wishlist/${encodeURIComponent(i.id)}`);
                  await wishlist.refetch();
                } catch (e) {
                  show(errorMessage(e));
                }
              }}
            >
              Bỏ lưu
            </Button>
          </div>
        ))}
      </section>
      <section className="card form-stack">
        <h2>Yêu cầu đổi trả và bảo hành</h2>
        {requests.isError && <p role="alert">Chưa tải được yêu cầu.</p>}
        {requests.data?.[0].data.map((r) => (
          <p key={"r" + r.id}>
            Trả hàng đơn #{r.orderId} · {r.reason} · {r.status}
          </p>
        ))}
        {requests.data?.[1].data.map((r) => (
          <div key={"w" + r.id}>
            <p>
              Bảo hành đơn #{r.orderId} · {r.issue} · {r.status}
              {r.resolution ? " · " + r.resolution : ""}
            </p>
            <HistoryPanel
              title="Tiến độ bảo hành"
              path={`/me/warranty/${r.id}/history`}
            />
          </div>
        ))}
        {requests.data &&
          !requests.data[0].data.length &&
          !requests.data[1].data.length && <p>Bạn chưa gửi yêu cầu.</p>}
      </section>
    </div>
  );
}
