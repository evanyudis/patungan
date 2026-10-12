import type { BillItem } from "./split";

export function parseRupiah(text: string): number {
  const body = text.replace(/rp/gi, "").trim().replace(/[^\d.,]/g, "");
  if (!body) return 0;
  const whole = /,\d{1,2}$/.test(body) ? body.replace(/,\d{1,2}$/, "") : body;
  const digits = whole.replace(/\D/g, "");
  if (!digits) return 0;
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : 0;
}

export function formatRupiah(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.trunc(value));
}

export function parseQtyLabel(text: string): { quantity: number; label: string } | null {
  const lead = text.match(/^\s*(\d+)\s*x\s+(.+?)\s*$/i);
  if (lead) {
    const quantity = Number(lead[1]);
    const label = lead[2].trim();
    if (label && Number.isSafeInteger(quantity) && quantity > 0) return { quantity, label };
  }
  const trail = text.match(/^\s*(.+?)\s+x\s*(\d+)\s*$/i);
  if (trail) {
    const quantity = Number(trail[2]);
    const label = trail[1].trim();
    if (label && Number.isSafeInteger(quantity) && quantity > 0) return { quantity, label };
  }
  return null;
}

export function applyRowPatch(items: BillItem[], id: string, patch: Partial<BillItem>, create: () => BillItem): BillItem[] {
  const next = items.map((item) => (item.id === id ? { ...item, ...patch } : item));
  const last = next[next.length - 1];
  if (last && (last.label.trim() || last.amount > 0)) next.push(create());
  return next;
}

export function withoutRow(items: BillItem[], id: string, create: () => BillItem): BillItem[] {
  const next = items.filter((item) => item.id !== id);
  const last = next[next.length - 1];
  if (!next.length || (last && (last.label.trim() || last.amount > 0))) next.push(create());
  return next;
}
