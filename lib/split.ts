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
  /** Whole units per person. Only used when quantity is greater than 1. */
  units?: Record<string, number>;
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
  const discountTotal = Math.min(base, billDiscount(state));
  const discountedBase = base - discountTotal;
  const taxFixed = cleanAmount(state.taxAmount);
  const serviceFixed = cleanAmount(state.serviceAmount);
  // Added fees: service on the menu after discount, then PB1 on that plus service. A printed rupiah amount is used as-is.
  const chargeRates = !state.serviceIncluded && !state.taxIncluded;
  const includedMultiplier = 1 + (state.serviceIncluded ? serviceRate : 0) + (state.taxIncluded ? taxRate : 0);
  const netBase = discountedBase / includedMultiplier;
  const addedService = (food: number, explicitShare: number) => serviceFixed > 0 ? serviceFixed * explicitShare : food * serviceRate;
  const addedTax = (food: number, service: number, explicitShare: number) => taxFixed > 0 ? taxFixed * explicitShare : (food + service) * taxRate;
  const billService = chargeRates ? addedService(discountedBase, 1) : 0;
  const billTax = chargeRates ? addedTax(discountedBase, billService, 1) : 0;
  const grandTotal = chargeRates
    ? discountedBase + billService + billTax
    : discountedBase + (state.serviceIncluded ? 0 : netBase * serviceRate) + (state.taxIncluded ? 0 : netBase * taxRate) + taxFixed + serviceFixed;
  if (!people.length) return { base, grandTotal, roundedTotal: Math.round(grandTotal), remainder: 0, payer: null, shares: [] };
  const weights = new Map(people.map((person) => [person.id, 0]));
  const lines = new Map(people.map((person) => [person.id, [] as ShareLine[]]));

  if (mode === "perItem" && state.items.length) {
    for (const item of state.items) {
      const quantity = itemQuantity(item);
      const unit = cleanAmount(item.amount);
      if (quantity > 1) {
        const shares = unitAssignments(item, weights);
        if (!shares.length) {
          if (item.people.length || item.units) continue;
          const receivers = people.map((person) => person.id);
          const amount = unit * quantity / receivers.length;
          for (const id of receivers) {
            weights.set(id, (weights.get(id) ?? 0) + amount);
            if (amount > 0) lines.get(id)!.push({ id: item.id, label: item.label || "Pesanan", quantity, divisor: receivers.length, amount });
          }
          continue;
        }
        for (const [id, count] of shares) {
          const amount = unit * count;
          weights.set(id, (weights.get(id) ?? 0) + amount);
          if (amount > 0) lines.get(id)!.push({ id: item.id, label: item.label || "Pesanan", quantity: count, divisor: 1, amount });
        }
        continue;
      }
      const assigned = [...new Set(item.people.filter((id) => weights.has(id)))];
      const receivers = assigned.length ? assigned : people.map((person) => person.id);
      const amount = unit * quantity / receivers.length;
      for (const id of receivers) {
        weights.set(id, (weights.get(id) ?? 0) + amount);
        if (amount > 0) lines.get(id)!.push({ id: item.id, label: item.label || "Pesanan", quantity, divisor: receivers.length, amount });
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
    const fixedShare = weightSum > 0 ? (subtotal / weightSum) : 0;
    const food = Math.max(0, subtotal - discount);
    const net = food / includedMultiplier;
    const service = chargeRates ? addedService(food, fixedShare) : net * serviceRate + serviceFixed * fixedShare;
    const tax = chargeRates ? addedTax(food, service, fixedShare) : net * taxRate + taxFixed * fixedShare;
    const raw = chargeRates
      ? food + service + tax
      : food + (state.serviceIncluded ? 0 : net * serviceRate) + (state.taxIncluded ? 0 : net * taxRate) + (taxFixed + serviceFixed) * fixedShare;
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
  return `v7.${btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

/** Whole units split as evenly as possible. Extra units go to the earliest people, one each. */
export function evenUnits(order: string[], quantity: number): Record<string, number> {
  const unique = order.filter((id, index) => id && order.indexOf(id) === index);
  const units: Record<string, number> = {};
  if (!unique.length || !Number.isSafeInteger(quantity) || quantity < 1) return units;
  const base = Math.floor(quantity / unique.length);
  const extra = quantity % unique.length;
  unique.forEach((id, index) => {
    const count = base + (index < extra ? 1 : 0);
    if (count > 0) units[id] = count;
  });
  return units;
}

export function assignItemEveryone(item: BillItem, ids: string[]): BillItem {
  const quantity = itemQuantity(item);
  if (quantity <= 1) return clearUnits(item, [...ids]);
  const units = evenUnits(ids, quantity);
  return { ...item, people: ids.filter((id) => units[id]), units };
}

export function togglePerson(item: BillItem, personId: string): BillItem {
  const quantity = itemQuantity(item);
  if (quantity <= 1) {
    const has = item.people.includes(personId);
    return clearUnits(item, has ? item.people.filter((id) => id !== personId) : [...item.people, personId]);
  }
  const holding = unitCount(item, personId) > 0;
  const order = holding ? item.people.filter((id) => id !== personId) : [...item.people.filter((id) => id !== personId), personId];
  if (!order.length) return clearUnits(item, []);
  const units = evenUnits(order, quantity);
  return { ...item, people: order.filter((id) => units[id]), units };
}

export function setPersonUnits(item: BillItem, personId: string, count: number): BillItem {
  const quantity = itemQuantity(item);
  if (quantity <= 1) return item;
  const next = Math.max(0, Math.min(quantity, Math.floor(Number(count)) || 0));
  const base = { ...(item.units ?? evenUnits(item.people, quantity)) };
  if (next <= 0) delete base[personId];
  else base[personId] = next;
  const people = item.people.filter((id) => id !== personId || next > 0);
  if (next > 0 && !people.includes(personId)) people.push(personId);
  const units: Record<string, number> = {};
  for (const id of people) if ((base[id] ?? 0) > 0) units[id] = base[id];
  const kept = people.filter((id) => units[id]);
  return Object.keys(units).length ? { ...item, people: kept, units } : clearUnits(item, kept);
}

export function releasePerson(item: BillItem, personId: string): BillItem {
  if (!item.people.includes(personId) && !item.units?.[personId]) return item;
  const people = item.people.filter((id) => id !== personId);
  const quantity = itemQuantity(item);
  if (quantity <= 1 || !people.length) return clearUnits(item, people);
  const units = evenUnits(people, quantity);
  return { ...item, people: people.filter((id) => units[id]), units };
}

/** Positive when assigned units are short of quantity, negative when they run over. */
export function assignmentGap(item: BillItem): number {
  const quantity = itemQuantity(item);
  if (!(item.amount > 0) || quantity <= 1 || !item.people.length) return 0;
  return quantity - countedUnits(item, quantity);
}

export function personSubtotal(state: SplitState, personId: string): number {
  return state.items.reduce((sum, item) => {
    const quantity = itemQuantity(item);
    const unit = cleanAmount(item.amount);
    if (quantity > 1) return sum + unit * unitCount(item, personId);
    const receivers = [...new Set(item.people)];
    if (!receivers.includes(personId) || !receivers.length) return sum;
    return sum + (unit * quantity) / receivers.length;
  }, 0);
}

export function assignEveryone(state: SplitState): SplitState {
  const ids = state.people.map((person) => person.id);
  return { ...state, items: state.items.map((item) => assignItemEveryone(item, ids)) };
}

export function decodeState(value: string | null): SplitState | null {
  if (!value) return null;
  try {
    const versioned = /^v[3-7]\./.test(value);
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
            ...assignedPeople(item),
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
    items: current.items.map((item) => {
      const before = previous.items.find((entry) => entry.id === item.id);
      if (!before?.people.includes(person.id) || item.people.includes(person.id)) return item;
      if (itemQuantity(item) <= 1) return { ...item, people: [...item.people, person.id] };
      const count = before.units?.[person.id] ?? evenUnits(before.people, itemQuantity(item))[person.id] ?? 0;
      if (count <= 0) return item;
      return { ...item, people: [...item.people, person.id], units: { ...(item.units ?? {}), [person.id]: count } };
    }),
  };
}

export function personUnits(item: BillItem, personId: string) {
  return unitCount(item, personId);
}

export function itemHolders(item: BillItem) {
  return item.people.filter((id) => unitCount(item, id) > 0);
}

function clearUnits(item: BillItem, people: string[]): BillItem {
  const next = { ...item, people };
  delete next.units;
  return next;
}

function itemQuantity(item: { quantity?: unknown }) {
  const quantity = Number(item?.quantity ?? 1);
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1;
}

function assignedPeople(item: Partial<BillItem> | undefined): Pick<BillItem, "people" | "units"> {
  const units = readUnits(item?.units);
  let people = Array.isArray(item?.people) ? [...new Set(item.people.map(String))] : [];
  if (!units) return { people };
  for (const id of Object.keys(units)) if (!people.includes(id)) people.push(id);
  people = people.filter((id) => units[id]);
  return { people, units };
}

function readUnits(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const units: Record<string, number> = {};
  for (const [id, count] of Object.entries(value as Record<string, unknown>)) {
    const number = Number(count);
    if (id && Number.isSafeInteger(number) && number > 0) units[id] = number;
  }
  return Object.keys(units).length ? units : undefined;
}

function unitAssignments(item: BillItem, known: Map<string, number>): Array<[string, number]> {
  const quantity = itemQuantity(item);
  const people = item.people.filter((id) => known.has(id));
  const source = item.units ?? (people.length ? evenUnits(people, quantity) : null);
  if (!source) return [];
  const order = people.filter((id) => (source[id] ?? 0) > 0);
  for (const id of Object.keys(source)) if (known.has(id) && source[id] > 0 && !order.includes(id)) order.push(id);
  return order.map((id) => [id, source[id]]);
}

function countedUnits(item: BillItem, quantity: number) {
  if (item.units) return item.people.reduce((sum, id) => sum + (positiveInt(item.units?.[id]) ?? 0), 0);
  return item.people.length ? quantity : 0;
}

function unitCount(item: BillItem, personId: string) {
  const quantity = itemQuantity(item);
  if (quantity <= 1) return item.people.includes(personId) ? 1 : 0;
  if (item.units) return positiveInt(item.units[personId]) ?? 0;
  return evenUnits(item.people, quantity)[personId] ?? 0;
}

function positiveInt(value: unknown) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}
