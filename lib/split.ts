export type Person = {
  id: string;
  name: string;
};

export type BillItem = {
  id: string;
  label: string;
  amount: number;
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
};

export type PersonShare = Person & {
  raw: number;
  rounded: number;
  paid: boolean;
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
  total: 286000,
  taxPct: 10,
  servicePct: 5,
  payerId: "evan",
  people: [
    { id: "evan", name: "Evan" },
    { id: "dita", name: "Dita" },
    { id: "rio", name: "Rio" },
  ],
  items: [
    { id: "nasi", label: "Nasi campur", amount: 78000, people: ["evan"] },
    { id: "sate", label: "Sate ayam", amount: 94000, people: ["dita", "rio"] },
    { id: "es", label: "Es teh", amount: 36000, people: ["evan", "dita", "rio"] },
  ],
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
    ? state.items.reduce((sum, item) => sum + cleanAmount(item.amount), 0)
    : cleanAmount(state.total);
  const multiplier = 1 + cleanAmount(state.taxPct) / 100 + cleanAmount(state.servicePct) / 100;
  const grandTotal = base * multiplier;
  const weights = new Map(people.map((person) => [person.id, 0]));

  if (mode === "perItem" && state.items.length) {
    for (const item of state.items) {
      const assigned = item.people.filter((id) => weights.has(id));
      const receivers = assigned.length ? assigned : people.map((person) => person.id);
      const share = cleanAmount(item.amount) / receivers.length;
      for (const id of receivers) weights.set(id, (weights.get(id) ?? 0) + share);
    }
  } else {
    const share = base / people.length;
    for (const person of people) weights.set(person.id, share);
  }

  const payer = people.find((person) => person.id === state.payerId) ?? people[0];
  const roundedTotal = Math.round(grandTotal);
  const shares = people.map((person) => {
    const raw = base > 0 ? ((weights.get(person.id) ?? 0) / base) * grandTotal : 0;
    return {
      ...person,
      raw,
      rounded: Math.floor(raw),
      paid: Boolean(state.paid[person.id]),
    };
  });
  const floorTotal = shares.reduce((sum, share) => sum + share.rounded, 0);
  const remainder = roundedTotal - floorTotal;
  const payerShare = shares.find((share) => share.id === payer.id);
  if (payerShare) payerShare.rounded += remainder;

  return { base, grandTotal, roundedTotal, remainder, payer, shares };
}

export function encodeState(state: SplitState) {
  return encodeURIComponent(JSON.stringify(state));
}

export function decodeState(value: string | null): SplitState | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Partial<SplitState>;
    if (!Array.isArray(parsed.people) || !parsed.people.length) return null;
    return {
      mode: parsed.mode === "even" || parsed.mode === "perItem" ? parsed.mode : Array.isArray(parsed.items) && parsed.items.length ? "perItem" : "even",
      total: cleanAmount(parsed.total),
      taxPct: cleanAmount(parsed.taxPct),
      servicePct: cleanAmount(parsed.servicePct),
      payerId: String(parsed.payerId || parsed.people[0]?.id || "payer"),
      people: parsed.people.map((person, index) => ({
        id: String(person?.id || `p${index}`),
        name: String(person?.name || `Orang ${index + 1}`),
      })),
      items: Array.isArray(parsed.items)
        ? parsed.items.map((item, index) => ({
            id: String(item?.id || `i${index}`),
            label: String(item?.label || `Item ${index + 1}`),
            amount: cleanAmount(item?.amount),
            people: Array.isArray(item?.people) ? item.people.map(String) : [],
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
