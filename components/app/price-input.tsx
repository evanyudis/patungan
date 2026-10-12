"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps, type Ref } from "react";

const formatPrice = (value: number) => value ? new Intl.NumberFormat("id-ID").format(value) : "";

type PriceInputProps = Omit<ComponentProps<"input">, "value" | "defaultValue" | "onChange"> & {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
};

export function PriceInput({ value, defaultValue = 0, onChange, ref, className = "", ...props }: PriceInputProps) {
  const input = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState(() => formatPrice(value ?? defaultValue));

  useLayoutEffect(() => {
    if (value !== undefined) setDraft(formatPrice(value));
  }, [value]);

  useLayoutEffect(() => {
    if (document.activeElement === input.current) input.current?.setSelectionRange(draft.length, draft.length);
  }, [draft]);

  function attach(element: HTMLInputElement | null) {
    input.current = element;
    if (typeof ref === "function") ref(element);
    else if (ref) (ref as Ref<HTMLInputElement> & { current: HTMLInputElement | null }).current = element;
  }

  return (
    <span className="price-field">
      <span className="price-prefix" aria-hidden="true">Rp</span>
      <input {...props} ref={attach} type="text" inputMode="numeric" autoComplete="off" spellCheck={false}
        className={`font-numeric row-input price-input ${className}`} value={draft}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "");
          const number = Number(digits);
          if (!Number.isFinite(number)) return;
          setDraft(digits ? new Intl.NumberFormat("id-ID").format(number) : "");
          onChange?.(number);
        }} />
    </span>
  );
}
