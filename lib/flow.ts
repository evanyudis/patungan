import { assignmentGap, type SplitState } from "#split";
import { destinationError } from "#transfer";

export type StepIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type CodecVersion = "legacy" | "v3" | "v4" | "v5" | "v6" | "v7";

function badQuantity(state: SplitState) {
  return state.items.some((item) => item.amount > 0 && (!Number.isSafeInteger(item.quantity ?? 1) || (item.quantity ?? 1) < 1));
}

export function shouldSkipFees(state: SplitState) {
  return Boolean(state.taxDetected && state.serviceDetected);
}

export function codecOf(encoded: string | null): CodecVersion {
  if (encoded?.startsWith("v7.")) return "v7";
  if (encoded?.startsWith("v6.")) return "v6";
  if (encoded?.startsWith("v5.")) return "v5";
  if (encoded?.startsWith("v4.")) return "v4";
  if (encoded?.startsWith("v3.")) return "v3";
  return "legacy";
}

const fromV5 = [0, 5, 1, 2, 3, 4, 6] as const;

export function readStep(value: string | null, codec: CodecVersion): StepIndex | null {
  if (value === null) return null;
  const step = Number(value);
  if (!Number.isInteger(step) || step < 0) return null;
  if (codec === "v7" || codec === "v6") return step <= 6 ? (step as StepIndex) : null;
  if (codec === "v5") return step <= 6 ? fromV5[step] : null;
  if (codec === "v4") {
    if (step === 0) return 0;
    if (step === 5) return 6;
    return step <= 4 ? (step as StepIndex) : null;
  }
  return step <= 3 ? ([2, 3, 4, 6] as const)[step] : null;
}

export function nextDestination(step: StepIndex): StepIndex {
  if (step >= 6) return 6;
  if (step === 3) return 5;
  if (step === 4 || step === 5) return 6;
  return (step + 1) as StepIndex;
}

export function previousStep(step: StepIndex): StepIndex {
  if (step <= 0) return 0;
  if (step === 6) return 5;
  if (step === 5 || step === 4) return 3;
  return (step - 1) as StepIndex;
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
      const uneven = state.items.find((item) => assignmentGap(item) !== 0);
      if (uneven) {
        const gap = assignmentGap(uneven);
        const label = uneven.label.trim() || "Item";
        return gap > 0 ? `${label}: ${gap} belum dibagi` : `${label}: ${-gap} kelebihan`;
      }
      if (!state.items.some((item) => item.amount > 0)) return "Tambah minimal 1 item";
    }
  }
  if (step === 5) {
    const broken = (state.destinations ?? []).map(destinationError).find(Boolean);
    return broken ?? "";
  }
  return "";
}
