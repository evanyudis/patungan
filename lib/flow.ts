import type { SplitState } from "./split";

export type StepIndex = 0 | 1 | 2 | 3 | 4 | 5;

function badQuantity(state: SplitState) {
  return state.items.some((item) => item.amount > 0 && (!Number.isSafeInteger(item.quantity ?? 1) || (item.quantity ?? 1) < 1));
}

export function shouldSkipFees(state: SplitState) {
  return Boolean(state.taxDetected && state.serviceDetected);
}

export function getInvalidReason(state: SplitState, step: StepIndex) {
  if (step === 1) {
    if (!state.items.some((item) => item.amount > 0)) return "Tambah minimal 1 item";
    if (badQuantity(state)) return "Jumlah minimal 1";
  }
  if (step === 2 && state.people.length < 2) return "Tambah minimal 2 orang";
  if (step === 3) {
    if (state.mode === "even" && state.total <= 0) return "Isi total struk";
    if (state.mode === "perItem") {
      if (badQuantity(state)) return "Jumlah minimal 1";
      const unassigned = state.items.filter((item) => item.amount > 0 && item.people.length === 0).length;
      if (unassigned > 0) return `${unassigned} item belum ada orangnya`;
      if (!state.items.some((item) => item.amount > 0)) return "Tambah minimal 1 item";
    }
  }
  return "";
}
