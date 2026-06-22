import { useEffect, useRef, useState, type ReactNode } from "react";

interface ProductSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  resultCount?: number;
  placeholder?: string;
}

export default function ProductSearchBar({
  value,
  onChange,
  resultCount,
  placeholder = "搜索商品（中文或拼音）",
}: ProductSearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);
  const [localValue, setLocalValue] = useState(value);

  useEffect(() => {
    if (!isComposingRef.current) {
      setLocalValue(value);
    }
  }, [value]);

  const commitValue = (next: string) => {
    setLocalValue(next);
    onChange(next);
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value;
    setLocalValue(next);
    if (!isComposingRef.current) {
      onChange(next);
    }
  };

  return (
    <div className="mp-search">
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-wx-secondary">
          🔍
        </span>
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={placeholder}
          value={localValue}
          onChange={handleChange}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={(event) => {
            isComposingRef.current = false;
            commitValue(event.currentTarget.value);
          }}
          className="mp-search-input"
        />
        {localValue && (
          <button
            type="button"
            onClick={() => {
              commitValue("");
              inputRef.current?.focus();
            }}
            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-wx-secondary active:bg-gray-200"
            aria-label="清除搜索"
          >
            ×
          </button>
        )}
      </div>
      {value.trim() && resultCount !== undefined && (
        <p className="mt-2 px-1 text-wx-xs text-wx-secondary">
          {resultCount > 0
            ? `找到 ${resultCount} 个商品`
            : "未找到相关商品，请换个关键词"}
        </p>
      )}
    </div>
  );
}

export function highlightMatch(text: string, query: string): ReactNode {
  const trimmed = query.trim();
  if (!trimmed) {
    return text;
  }

  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const index = lowerText.indexOf(lowerQuery);
  if (index !== -1) {
    const before = text.slice(0, index);
    const match = text.slice(index, index + trimmed.length);
    const after = text.slice(index + trimmed.length);

    return (
      <>
        {before}
        <mark className="rounded bg-[#fff3cd] px-0.5 text-inherit">{match}</mark>
        {after}
      </>
    );
  }

  if (/^[a-z0-9\s]+$/i.test(trimmed)) {
    return (
      <mark className="rounded bg-[#fff3cd] px-0.5 text-inherit">{text}</mark>
    );
  }

  return text;
}

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

export function scrollToProduct(productId: string): void {
  const element = document.getElementById(`product-${productId}`);
  element?.scrollIntoView({ behavior: "smooth", block: "center" });
  element?.classList.add("ring-2", "ring-pdd-red");
  window.setTimeout(() => {
    element?.classList.remove("ring-2", "ring-pdd-red");
  }, 1500);
}
