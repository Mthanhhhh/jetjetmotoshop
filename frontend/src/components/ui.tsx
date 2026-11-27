import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { X, AlertCircle, CheckCircle2 } from "lucide-react";
import { create } from "zustand";
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
}) {
  return <button className={`button ${variant} ${className}`} {...props} />;
}
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="input" {...props} />;
}
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`card ${className}`}>{children}</div>;
}
export function Skeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="product-grid" aria-label="Đang tải sản phẩm" role="status">
      {Array.from({ length: count }, (_, i) => (
        <div className="skeleton-card" key={i}>
          <div className="skeleton image" />
          <div className="skeleton line" />
          <div className="skeleton line short" />
        </div>
      ))}
    </div>
  );
}
export function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  if (pages < 2) return null;
  return (
    <nav className="pagination" aria-label="Phân trang">
      <Button
        variant="secondary"
        disabled={!page}
        onClick={() => onChange(page - 1)}
      >
        Trước
      </Button>
      <span>
        Trang {page + 1} / {pages}
      </span>
      <Button
        variant="secondary"
        disabled={page + 1 >= pages}
        onClick={() => onChange(page + 1)}
      >
        Tiếp
      </Button>
    </nav>
  );
}
export function State({
  title,
  children,
  retry,
}: {
  title: string;
  children?: ReactNode;
  retry?: () => void;
}) {
  return (
    <div className="empty-state">
      <AlertCircle size={32} aria-hidden />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {retry && (
        <Button variant="secondary" onClick={retry}>
          Thử lại
        </Button>
      )}
    </div>
  );
}
export function Modal({
  title,
  open,
  onClose,
  children,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="modal-title"
    >
      <div className="modal-head">
        <h2 id="modal-title">{title}</h2>
        <button className="icon-button" aria-label="Đóng" onClick={onClose}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
interface ToastState {
  message: string | null;
  show: (message: string) => void;
  clear: () => void;
}
export const useToast = create<ToastState>((set) => ({
  message: null,
  show: (message) => set({ message }),
  clear: () => set({ message: null }),
}));
export function Toast() {
  const { message, clear } = useToast();
  useEffect(() => {
    if (message) {
      const id = setTimeout(clear, 5000);
      return () => clearTimeout(id);
    }
  }, [message, clear]);
  return message ? (
    <div className="toast" role="status">
      <CheckCircle2 size={20} />
      {message}
      <button
        className="icon-button"
        onClick={clear}
        aria-label="Đóng thông báo"
      >
        <X size={18} />
      </button>
    </div>
  ) : null;
}
