"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps, type Ref } from "react";
import { formatPriceEdit } from "@/lib/price-format";
import { Input } from "@/components/ui/input";

const formatPrice = (value: number) => value ? new Intl.NumberFormat("id-ID").format(value) : "";

type PriceInputProps = Omit<ComponentProps<"input">, "value" | "defaultValue" | "onChange"> & {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
};

export function PriceInput({ value, defaultValue = 0, onChange, ref, className = "", ...props }: PriceInputProps) {
  const input = useRef<HTMLInputElement | null>(null);
  const selection = useRef<number | null>(null);
  const [draft, setDraft] = useState(() => formatPrice(value ?? defaultValue));

  useLayoutEffect(() => {
    if (value !== undefined) setDraft(formatPrice(value));
  }, [value]);

  useLayoutEffect(() => {
    if (selection.current === null || !input.current) return;
    input.current.setSelectionRange(selection.current, selection.current);
    selection.current = null;
  });

  function attach(element: HTMLInputElement | null) {
    input.current = element;
    if (typeof ref === "function") ref(element);
    else if (ref) (ref as Ref<HTMLInputElement> & { current: HTMLInputElement | null }).current = element;
  }

  return (
    <span className="relative min-w-[9ch] flex-1">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px]" aria-hidden="true">Rp</span>
      <Input {...props} ref={attach} type="text" inputMode="numeric" autoComplete="off" spellCheck={false}
        className={`h-11 pl-10 text-right text-[17px] tabular-nums ${className}`} value={draft}
        onChange={(event) => {
          const edit = formatPriceEdit(event.target.value, event.target.selectionStart ?? event.target.value.length);
          if (!Number.isFinite(edit.value)) return;
          selection.current = edit.caret;
          setDraft(edit.formatted);
          onChange?.(edit.value);
        }} />
    </span>
  );
}
