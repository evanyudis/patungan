export type Person = {
  id: string;
  name: string;
};

export type BillItem = {
  id: string;
  label: string;
  amount: number;
  quantity?: number;
  people: string[];
};

export type SplitMode = "even" | "perItem";

export type SplitState = {
  mode: SplitMode;
  total: number;
  taxPct: number;
  servicePct: number;
  payerId: string;
  people: Person[];
  items: BillItem[];
  paid: Record<string, boolean>;
  taxIncluded?: boolean;
  serviceIncluded?: boolean;
  eventName?: string;
  printedAt?: string;
  receiptId?: string;
};

export type ShareLine = { id: string; label: string; quantity: number; divisor: number; amount: number };

export type PersonShare = Person & {
  raw: number;
  rounded: number;
  paid: boolean;
  items: string[];
  lines: ShareLine[];
  subtotal: number;
  service: number;
  tax: number;
};

export type SplitResult = {
  base: number;
  grandTotal: number;
  roundedTotal: number;
  remainder: number;
  payer: Person;
  shares: PersonShare[];
};

export const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export const initialState: SplitState = {
  mode: "perItem",
  total: 0,
  taxPct: 0,
  servicePct: 0,
  payerId: "aku",
  people: [{ id: "aku", name: "Aku" }],
  items: [{ id: "item-1", label: "", amount: 0, quantity: 1, people: ["aku"] }],
  paid: {},
};

export function createId(label: string) {
  const clean = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${clean || "orang"}-${Math.random().toString(36).slice(2, 6)}`;
}

export function calculateSplit(state: SplitState): SplitResult {
  const people = state.people.length ? state.people : [{ id: "payer", name: "Payer" }];
  const mode = state.mode ?? "perItem";
  const base = mode === "perItem" && state.items.length
    ? state.items.reduce((sum, item) => sum + cleanAmount(item.amount) * itemQuantity(item), 0)
    : cleanAmount(state.total);
  const serviceRate = cleanAmount(state.servicePct) / 100;
  const taxRate = cleanAmount(state.taxPct) / 100;
  const includedMultiplier = 1 + (state.serviceIncluded ? serviceRate : 0) + (state.taxIncluded ? taxRate : 0);
  const netBase = base / includedMultiplier;
  const grandTotal = base + (state.serviceIncluded ? 0 : netBase * serviceRate) + (state.taxIncluded ? 0 : netBase * taxRate);
  const weights = new Map(people.map((person) => [person.id, 0]));
  const lines = new Map(people.map((person) => [person.id, [] as ShareLine[]]));

  if (mode === "perItem" && state.items.length) {
    for (const item of state.items) {
      const assigned = [...new Set(item.people.filter((id) => weights.has(id)))];
      const receivers = assigned.length ? assigned : people.map((person) => person.id);
      const amount = cleanAmount(item.amount) * itemQuantity(item) / receivers.length;
      for (const id of receivers) {
        weights.set(id, (weights.get(id) ?? 0) + amount);
        if (amount > 0) lines.get(id)!.push({ id: item.id, label: item.label || "Pesanan", quantity: itemQuantity(item), divisor: receivers.length, amount });
      }
    }
  } else {
    const amount = base / people.length;
    for (const person of people) {
      weights.set(person.id, amount);
      lines.get(person.id)!.push({ id: "even", label: "Bagi rata", quantity: 1, divisor: people.length, amount });
    }
  }

  const payer = people.find((person) => person.id === state.payerId) ?? people[0];
  const roundedTotal = Math.round(grandTotal);
  const shares = people.map((person) => {
    const subtotal = weights.get(person.id) ?? 0;
    const net = subtotal / includedMultiplier;
    const service = net * serviceRate;
    const tax = net * taxRate;
    const raw = subtotal + (state.serviceIncluded ? 0 : service) + (state.taxIncluded ? 0 : tax);
    const personLines = lines.get(person.id)!;
    return {
      ...person, raw, rounded: Math.floor(raw), paid: state.paid[person.id] === true,
      subtotal, service, tax, lines: personLines, items: personLines.map((line) => line.label),
    };
  });
  const floorTotal = shares.reduce((sum, share) => sum + share.rounded, 0);
  const remainder = roundedTotal - floorTotal;
  const payerShare = shares.find((share) => share.id === payer.id);
  if (payerShare) payerShare.rounded += remainder;

  return { base, grandTotal, roundedTotal, remainder, payer, shares };
}

export function encodeState(state: SplitState) {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  return `v3.${btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

export function decodeState(value: string | null): SplitState | null {
  if (!value) return null;
  try {
    const json = value.startsWith("v3.")
      ? new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(value.slice(3).replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0)))
      : decodeURIComponent(value);
    const parsed = JSON.parse(json) as Partial<SplitState>;
    if (!parsed || !Array.isArray(parsed.people)) return null;
    const ids = parsed.people.map((person, index) => String(person?.id || `p${index}`));
    if (new Set(ids).size !== ids.length) return null;
    return {
      ...(typeof parsed.taxIncluded === "boolean" ? { taxIncluded: parsed.taxIncluded } : {}),
      ...(typeof parsed.serviceIncluded === "boolean" ? { serviceIncluded: parsed.serviceIncluded } : {}),
      ...(typeof parsed.eventName === "string" ? { eventName: parsed.eventName } : {}),
      ...(typeof parsed.printedAt === "string" && Number.isFinite(Date.parse(parsed.printedAt)) ? { printedAt: parsed.printedAt } : {}),
      ...(typeof parsed.receiptId === "string" ? { receiptId: parsed.receiptId } : {}),
      mode: parsed.mode === "even" || parsed.mode === "perItem" ? parsed.mode : Array.isArray(parsed.items) && parsed.items.length ? "perItem" : "even",
      total: cleanAmount(parsed.total),
      taxPct: cleanAmount(parsed.taxPct),
      servicePct: cleanAmount(parsed.servicePct),
      payerId: String(parsed.payerId ?? parsed.people[0]?.id ?? ""),
      people: parsed.people.map((person, index) => ({
        id: String(person?.id || `p${index}`),
        name: String(person?.name || `Orang ${index + 1}`),
      })),
      items: Array.isArray(parsed.items)
        ? parsed.items.map((item, index) => ({
            id: String(item?.id || `i${index}`),
            label: String(item?.label ?? `Item ${index + 1}`),
            amount: cleanAmount(item?.amount),
            ...(item?.quantity !== undefined ? { quantity: itemQuantity(item) } : {}),
            people: Array.isArray(item?.people) ? [...new Set(item.people.map(String))] : [],
          }))
        : [],
      paid: parsed.paid && typeof parsed.paid === "object" ? BooleanRecord(parsed.paid) : {},
    };
  } catch {
    return null;
  }
}

function cleanAmount(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function BooleanRecord(value: object) {
  return Object.fromEntries(Object.entries(value).map(([key, flag]) => [key, Boolean(flag)]));
}

export function restorePerson(current: SplitState, previous: SplitState, person: Person): SplitState {
  if (current.people.some((entry) => entry.id === person.id)) return current;
  const people = [...current.people];
  people.splice(previous.people.findIndex((entry) => entry.id === person.id), 0, person);
  return {
    ...current,
    people,
    payerId: previous.payerId === person.id && current.payerId === previous.people.find((entry) => entry.id !== person.id)?.id
      ? person.id : current.payerId || person.id,
    items: current.items.map((item) => previous.items.find((entry) => entry.id === item.id)?.people.includes(person.id)
      ? { ...item, people: [...item.people, person.id] } : item),
    paid: { ...current.paid, [person.id]: previous.paid[person.id] === true },
  };
}

function itemQuantity(item: { quantity?: unknown }) {
  const quantity = Number(item?.quantity ?? 1);
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1;
}
