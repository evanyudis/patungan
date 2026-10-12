import type { SplitState } from "./split";

export type BillStatus = "draft" | "complete";

export type BillRecord = {
  id: string;
  status: BillStatus;
  step: number;
  flow?: number;
  updatedAt: string;
  state: SplitState;
};

export const flowVersion = 2;

export const billsKey = "patungan:bills";
export const legacyBillKey = "patungan:last-state";

export const stepLabel = ["Mulai", "Penagih", "Menu", "Teman", "Bagi", "Biaya", "Struk"];

export function hasBillContent(state: SplitState) {
  return Boolean(
    state.merchant?.trim()
    || state.eventName?.trim()
    || state.people.length
    || state.discount
    || state.taxPct
    || state.servicePct
    || state.taxAmount
    || state.serviceAmount
    || state.collectorName?.trim()
    || state.destinations?.length
    || state.items.some((item) => item.amount > 0 || item.label.trim()),
  );
}

export function billStatus(state: SplitState): BillStatus {
  return state.printedAt ? "complete" : "draft";
}

function isRecord(value: unknown): value is BillRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as BillRecord;
  return typeof record.id === "string" && (record.status === "draft" || record.status === "complete") && typeof record.step === "number" && typeof record.updatedAt === "string" && Boolean(record.state) && Array.isArray(record.state.people) && Array.isArray(record.state.items);
}

export function upsertBill(bills: BillRecord[], record: BillRecord) {
  return [...bills.filter((bill) => bill.id !== record.id), record].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function ongoingBill(bills: BillRecord[]) {
  return bills.find((bill) => bill.status === "draft" && hasBillContent(bill.state)) ?? null;
}

export function recentBills(bills: BillRecord[]) {
  const ongoing = ongoingBill(bills);
  return bills.filter((bill) => bill.id !== ongoing?.id && hasBillContent(bill.state)).slice(0, 5);
}

export function migrateBill(record: BillRecord): BillRecord {
  if (record.flow === flowVersion) return record;
  return { ...record, flow: flowVersion, step: record.step <= 0 ? 0 : Math.min(6, record.step + 1) };
}

export function loadBills(raw: string | null, legacy: SplitState | null): BillRecord[] {
  let bills: BillRecord[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) bills = parsed.filter(isRecord).map(migrateBill);
    } catch { /* Corrupt storage falls through to the legacy bill. */ }
  }
  if (!bills.length && legacy && hasBillContent(legacy)) {
    bills = [{
      id: "legacy",
      status: billStatus(legacy),
      step: legacy.printedAt ? 6 : 2,
      flow: flowVersion,
      updatedAt: legacy.printedAt || "1970-01-01T00:00:00.000Z",
      state: legacy,
    }];
  }
  return bills.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
