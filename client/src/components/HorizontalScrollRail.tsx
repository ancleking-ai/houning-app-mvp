import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

interface HorizontalScrollRailProps {
  children: ReactNode;
  className?: string;
  trackClassName?: string;
  ariaLabel?: string;
}

export default function HorizontalScrollRail({
  children,
  className = "",
  trackClassName = "",
  ariaLabel = "横向商品列表",
}: HorizontalScrollRailProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateArrows = useCallback(() => {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const { scrollLeft, scrollWidth, clientWidth } = track;
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6);
  }, []);

  useEffect(() => {
    updateArrows();
    const track = trackRef.current;
    if (!track) {
      return;
    }

    track.addEventListener("scroll", updateArrows, { passive: true });
    const observer = new ResizeObserver(updateArrows);
    observer.observe(track);

    return () => {
      track.removeEventListener("scroll", updateArrows);
      observer.disconnect();
    };
  }, [updateArrows, children]);

  const scrollStep = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const card = track.querySelector<HTMLElement>("[data-scroll-card]");
    const step = card ? card.offsetWidth + 8 : track.clientWidth * 0.85;
    track.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  return (
    <div className={`scroll-rail ${className}`.trim()}>
      {canScrollLeft && (
        <>
          <div className="scroll-rail-fade scroll-rail-fade-left" aria-hidden />
          <button
            type="button"
            className="scroll-rail-arrow scroll-rail-arrow-left"
            aria-label="向左滑动查看更多"
            onClick={() => scrollStep(-1)}
          >
            ‹
          </button>
        </>
      )}

      <div
        ref={trackRef}
        className={`scroll-rail-track ${trackClassName}`.trim()}
        role="region"
        aria-label={ariaLabel}
      >
        {children}
      </div>

      {canScrollRight && (
        <>
          <div className="scroll-rail-fade scroll-rail-fade-right" aria-hidden />
          <button
            type="button"
            className="scroll-rail-arrow scroll-rail-arrow-right"
            aria-label="向右滑动查看更多"
            onClick={() => scrollStep(1)}
          >
            ›
          </button>
        </>
      )}
    </div>
  );
}
