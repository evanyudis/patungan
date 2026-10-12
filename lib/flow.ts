import type { SplitState } from "./split";

export type StepIndex = 0 | 1 | 2 | 3;

export function getInvalidReason(state: SplitState, step: StepIndex) {
  if (step === 0 && state.people.length === 0) return "Tambah nama dulu";
  if (step === 1 && state.mode === "even" && state.total <= 0) return "Isi total struk";
  if (step === 1 && state.mode === "perItem") {
    if (state.items.some((item) => !Number.isSafeInteger(item.quantity ?? 1) || (item.quantity ?? 1) < 1)) return "Jumlah minimal 1";
    const unassigned = state.items.filter((item) => item.amount > 0 && item.people.length === 0).length;
    if (unassigned > 0) return `${unassigned} item belum ada orangnya`;
    if (!state.items.some((item) => item.amount > 0)) return "Isi minimal satu harga";
  }
  return "";
}
