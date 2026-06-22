import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";

interface MpNavBarProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  right?: ReactNode;
}

export default function MpNavBar({
  title,
  subtitle,
  showBack = false,
  onBack,
  right,
}: MpNavBarProps) {
  const navigate = useNavigate();

  return (
    <header className="mp-navbar">
      <div className="relative mp-navbar-inner flex-col gap-0.5 py-2.5">
        {showBack && (
          <button
            type="button"
            className="mp-navbar-back"
            aria-label="返回"
            onClick={onBack ?? (() => navigate(-1))}
          >
            <svg width="12" height="20" viewBox="0 0 12 20" fill="none" aria-hidden>
              <path
                d="M10 2L2 10l8 8"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
        {right && <div className="absolute right-3 top-1/2 -translate-y-1/2">{right}</div>}
        <h1 className="mp-navbar-title">{title}</h1>
        {subtitle && (
          <p className="max-w-full truncate px-2 text-center text-wx-xs text-wx-secondary">
            {subtitle}
          </p>
        )}
      </div>
    </header>
  );
}

export function MpPage({
  children,
  footerBar = false,
}: {
  children: ReactNode;
  footerBar?: boolean | "double" | "dock" | "dock-double";
}) {
  const paddingClass =
    footerBar === "double"
      ? "pb-safe-nav-footer"
      : footerBar === "dock-double"
        ? "pb-safe-nav-footer-dock-double"
        : footerBar === "dock"
          ? "pb-safe-nav-footer-dock"
          : footerBar
            ? "pb-safe-nav-action"
            : "pb-safe-nav";

  return <div className={["mp-page", paddingClass].join(" ")}>{children}</div>;
}

export function MpPanel({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mp-panel ${className}`}>
      {title && <div className="mp-panel-title">{title}</div>}
      {children}
    </section>
  );
}

export function MpCellGroup({ children }: { children: ReactNode }) {
  return <div className="mp-cell-group">{children}</div>;
}

export function MpCell({
  label,
  desc,
  extra,
  arrow = false,
  onClick,
  children,
}: {
  label?: ReactNode;
  desc?: ReactNode;
  extra?: ReactNode;
  arrow?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const Tag = onClick ? "button" : "div";

  return (
    <Tag type={onClick ? "button" : undefined} className="mp-cell w-full text-left" onClick={onClick}>
      {children ?? (
        <>
          <div className="min-w-0 flex-1">
            {label && <div className="mp-cell-label">{label}</div>}
            {desc && <div className="mp-cell-desc mt-0.5">{desc}</div>}
          </div>
          {extra && <div className="ml-2 shrink-0 text-wx-sm text-wx-secondary">{extra}</div>}
          {arrow && (
            <span className="mp-cell-arrow" aria-hidden>
              ›
            </span>
          )}
        </>
      )}
    </Tag>
  );
}

export function MpButton({
  children,
  variant = "primary",
  block = false,
  disabled = false,
  onClick,
  type = "button",
}: {
  children: ReactNode;
  variant?: "primary" | "default";
  block?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={[
        variant === "primary" ? "mp-btn-primary" : "mp-btn-default",
        block ? "mp-btn-block" : "",
        disabled ? "opacity-50" : "",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

export function MpFooterBar({
  children,
  stackOnNav = true,
}: {
  children: ReactNode;
  stackOnNav?: boolean;
}) {
  return (
    <div
      className="fixed left-0 right-0 z-40 border-t border-wx-border bg-white p-3 shadow-[0_-2px_8px_rgba(0,0,0,0.06)]"
      style={{
        bottom: stackOnNav
          ? "calc(3.125rem + env(safe-area-inset-bottom, 0px))"
          : "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <div className="mx-auto max-w-lg space-y-2">{children}</div>
    </div>
  );
}
