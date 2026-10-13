import { readDestinations, type Destination } from "#transfer";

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
  discount?: number;
  confidence?: number;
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
  taxIncluded?: boolean;
  serviceIncluded?: boolean;
  eventName?: string;
  printedAt?: string;
  receiptId?: string;
  discount?: number;
  merchant?: string;
  date?: string;
  taxDetected?: boolean;
  serviceDetected?: boolean;
  taxAmount?: number;
  serviceAmount?: number;
  collectorName?: string;
  destinations?: Destination[];
};

export type ShareLine = { id: string; label: string; quantity: number; divisor: number; amount: number };

export type PersonShare = Person & {
  raw: number;
  rounded: number;
  items: string[];
  lines: ShareLine[];
  subtotal: number;
  service: number;
  tax: number;
  discount: number;
};

export type SplitResult = {
  base: number;
  grandTotal: number;
  roundedTotal: number;
  remainder: number;
  payer: Person | null;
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
  payerId: "",
  people: [],
  items: [],
};

export function createId(label: string) {
  const clean = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${clean || "orang"}-${Math.random().toString(36).slice(2, 6)}`;
}

export function calculateSplit(state: SplitState): SplitResult {
  const people = state.people;
  const mode = state.mode ?? "perItem";
  const base = mode === "perItem" && state.items.length
    ? state.items.reduce((sum, item) => sum + cleanAmount(item.amount) * itemQuantity(item), 0)
    : cleanAmount(state.total);
  const serviceRate = cleanAmount(state.servicePct) / 100;
  const taxRate = cleanAmount(state.taxPct) / 100;
  const includedMultiplier = 1 + (state.serviceIncluded ? serviceRate : 0) + (state.taxIncluded ? taxRate : 0);
  const discountTotal = Math.min(base, billDiscount(state));
  const discountedBase = base - discountTotal;
  const netBase = discountedBase / includedMultiplier;
  const taxFixed = cleanAmount(state.taxAmount);
  const serviceFixed = cleanAmount(state.serviceAmount);
  const grandTotal = discountedBase + (state.serviceIncluded ? 0 : netBase * serviceRate) + (state.taxIncluded ? 0 : netBase * taxRate) + taxFixed + serviceFixed;
  if (!people.length) return { base, grandTotal, roundedTotal: Math.round(grandTotal), remainder: 0, payer: null, shares: [] };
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
  const weightSum = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
  const shares = people.map((person) => {
    const subtotal = weights.get(person.id) ?? 0;
    const discount = weightSum > 0 ? discountTotal * (subtotal / weightSum) : 0;
    const net = Math.max(0, subtotal - discount) / includedMultiplier;
    const fixedShare = weightSum > 0 ? (subtotal / weightSum) : 0;
    const service = net * serviceRate + serviceFixed * fixedShare;
    const tax = net * taxRate + taxFixed * fixedShare;
    const raw = Math.max(0, subtotal - discount) + (state.serviceIncluded ? 0 : net * serviceRate) + (state.taxIncluded ? 0 : net * taxRate) + (taxFixed + serviceFixed) * fixedShare;
    const personLines = lines.get(person.id)!;
    return {
      ...person, raw, rounded: Math.floor(raw),
      subtotal, service, tax, discount, lines: personLines, items: personLines.map((line) => line.label),
    };
  });
  const floorTotal = shares.reduce((sum, share) => sum + share.rounded, 0);
  const remainder = Math.max(0, roundedTotal - floorTotal);
  const payerShare = shares.find((share) => share.id === payer.id);
  if (payerShare) payerShare.rounded += remainder;

  return { base, grandTotal, roundedTotal, remainder, payer, shares };
}

export function encodeState(state: SplitState) {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  return `v6.${btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

export function assignEveryone(state: SplitState): SplitState {
  const ids = state.people.map((person) => person.id);
  return { ...state, items: state.items.map((item) => ({ ...item, people: [...ids] })) };
}

export function decodeState(value: string | null): SplitState | null {
  if (!value) return null;
  try {
    const versioned = value.startsWith("v6.") || value.startsWith("v5.") || value.startsWith("v4.") || value.startsWith("v3.");
    const json = versioned
      ? new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(value.slice(3).replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0)))
      : decodeURIComponent(value);
    const parsed = JSON.parse(json) as Partial<SplitState>;
    if (!parsed || !Array.isArray(parsed.people)) return null;
    const ids = parsed.people.map((person, index) => String(person?.id || `p${index}`));
    if (new Set(ids).size !== ids.length) return null;
    const requestedPayer = String(parsed.payerId ?? "");
    const destinations = readDestinations(parsed.destinations);
    const collectorName = typeof parsed.collectorName === "string" ? parsed.collectorName.trim() : "";
    return {
      ...(typeof parsed.taxIncluded === "boolean" ? { taxIncluded: parsed.taxIncluded } : {}),
      ...(typeof parsed.serviceIncluded === "boolean" ? { serviceIncluded: parsed.serviceIncluded } : {}),
      ...(typeof parsed.eventName === "string" ? { eventName: parsed.eventName } : {}),
      ...(typeof parsed.printedAt === "string" && Number.isFinite(Date.parse(parsed.printedAt)) ? { printedAt: parsed.printedAt } : {}),
      ...(typeof parsed.receiptId === "string" ? { receiptId: parsed.receiptId } : {}),
      ...(cleanAmount(parsed.discount) ? { discount: cleanAmount(parsed.discount) } : {}),
      ...(typeof parsed.merchant === "string" ? { merchant: parsed.merchant } : {}),
      ...(typeof parsed.date === "string" ? { date: parsed.date } : {}),
      ...(typeof parsed.taxDetected === "boolean" ? { taxDetected: parsed.taxDetected } : {}),
      ...(typeof parsed.serviceDetected === "boolean" ? { serviceDetected: parsed.serviceDetected } : {}),
      ...(cleanAmount(parsed.taxAmount) ? { taxAmount: cleanAmount(parsed.taxAmount) } : {}),
      ...(cleanAmount(parsed.serviceAmount) ? { serviceAmount: cleanAmount(parsed.serviceAmount) } : {}),
      ...(collectorName ? { collectorName } : {}),
      ...(destinations ? { destinations } : {}),
      mode: parsed.mode === "even" || parsed.mode === "perItem" ? parsed.mode : Array.isArray(parsed.items) && parsed.items.length ? "perItem" : "even",
      total: cleanAmount(parsed.total),
      taxPct: cleanAmount(parsed.taxPct),
      servicePct: cleanAmount(parsed.servicePct),
      payerId: ids.includes(requestedPayer) ? requestedPayer : ids[0] ?? "",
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
            ...(cleanAmount(item?.discount) ? { discount: cleanAmount(item.discount) } : {}),
            ...(item?.confidence !== undefined && Number.isFinite(Number(item.confidence)) ? { confidence: Number(item.confidence) } : {}),
            people: Array.isArray(item?.people) ? [...new Set(item.people.map(String))] : [],
          }))
        : [],
    };
  } catch {
    return null;
  }
}

function billDiscount(state: SplitState) {
  const perItem = state.items.reduce((sum, item) => sum + cleanAmount(item.discount), 0);
  return cleanAmount(state.discount) + perItem;
}

function cleanAmount(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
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
  };
}

function itemQuantity(item: { quantity?: unknown }) {
  const quantity = Number(item?.quantity ?? 1);
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1;
}
