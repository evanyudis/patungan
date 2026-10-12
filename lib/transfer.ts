export type PayMethod =
  | "bca" | "mandiri" | "bni" | "bri" | "jago" | "seabank" | "other-bank"
  | "gopay" | "ovo" | "dana" | "shopeepay";

export type Destination = {
  id: string;
  method: PayMethod;
  account: string;
  holder?: string;
};

export const lastDestinationsKey = "patungan:last-destinations";

const bankLength: Partial<Record<PayMethod, number>> = {
  bca: 10,
  mandiri: 13,
  bni: 10,
  bri: 15,
  jago: 12,
  seabank: 12,
};

export const payMethods: { id: PayMethod; name: string; mark: string; kind: "bank" | "wallet"; bg: string; ink: string }[] = [
  { id: "bca", name: "BCA", mark: "BCA", kind: "bank", bg: "#0d6ea8", ink: "#fff" },
  { id: "mandiri", name: "Mandiri", mark: "MDR", kind: "bank", bg: "#003d79", ink: "#fff" },
  { id: "bni", name: "BNI", mark: "BNI", kind: "bank", bg: "#f15a22", ink: "#fff" },
  { id: "bri", name: "BRI", mark: "BRI", kind: "bank", bg: "#00529c", ink: "#fff" },
  { id: "jago", name: "Jago", mark: "JGO", kind: "bank", bg: "#fdaf17", ink: "#1a1a1a" },
  { id: "seabank", name: "SeaBank", mark: "SEA", kind: "bank", bg: "#e85d04", ink: "#fff" },
  { id: "other-bank", name: "Bank lain", mark: "BNK", kind: "bank", bg: "#444", ink: "#fff" },
  { id: "gopay", name: "GoPay", mark: "GP", kind: "wallet", bg: "#00aed6", ink: "#fff" },
  { id: "ovo", name: "OVO", mark: "OV", kind: "wallet", bg: "#4c2a86", ink: "#fff" },
  { id: "dana", name: "DANA", mark: "DN", kind: "wallet", bg: "#108ee9", ink: "#fff" },
  { id: "shopeepay", name: "ShopeePay", mark: "SP", kind: "wallet", bg: "#ee4d2d", ink: "#fff" },
];

const methodIds = new Set(payMethods.map((method) => method.id));

export function isPayMethod(value: string): value is PayMethod {
  return methodIds.has(value as PayMethod);
}

export function payMethod(id: PayMethod) {
  return payMethods.find((method) => method.id === id) ?? payMethods[0];
}

export function isWallet(method: PayMethod) {
  return payMethod(method).kind === "wallet";
}

export function normalizePhone(input: string) {
  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("62")) digits = `0${digits.slice(2)}`;
  else if (digits.startsWith("8")) digits = `0${digits}`;
  return digits.replace(/\D/g, "");
}

export function phoneError(input: string) {
  const digits = normalizePhone(input);
  if (!digits) return "Isi nomor HP";
  if (!/^08\d{8,11}$/.test(digits)) return "Nomor HP harus 10–13 digit dan diawali 08";
  return "";
}

export function rekeningDigits(input: string) {
  return input.replace(/\D/g, "");
}

export function rekeningError(method: PayMethod, input: string) {
  const digits = rekeningDigits(input);
  const name = payMethod(method).name;
  if (!digits) return "Isi nomor rekening";
  const exact = bankLength[method];
  if (exact && digits.length !== exact) return `Nomor ${name} ${exact} digit`;
  if (!exact && (digits.length < 8 || digits.length > 16)) return "Nomor rekening 8–16 digit";
  return "";
}

export function destinationError(destination: Destination) {
  return isWallet(destination.method) ? phoneError(destination.account) : rekeningError(destination.method, destination.account);
}

export function groupDigits(digits: string, size: 3 | 4) {
  if (!digits) return "";
  if (size === 4) return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
  const parts: string[] = [];
  let index = 0;
  while (index < digits.length) {
    const rest = digits.length - index;
    if (rest > 4) {
      parts.push(digits.slice(index, index + 3));
      index += 3;
      continue;
    }
    parts.push(digits.slice(index));
    break;
  }
  return parts.join(" ");
}

export function groupAccount(destination: Destination) {
  const digits = isWallet(destination.method) ? normalizePhone(destination.account) : rekeningDigits(destination.account);
  return groupDigits(digits, isWallet(destination.method) ? 4 : 3);
}

export function commitDestination(destination: Destination): Destination {
  const wallet = isWallet(destination.method);
  const account = wallet ? normalizePhone(destination.account) : rekeningDigits(destination.account);
  const holder = wallet ? "" : destination.holder?.trim() ?? "";
  return { id: destination.id, method: destination.method, account, ...(holder ? { holder } : {}) };
}

export function readDestinations(value: unknown): Destination[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list = value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as { id?: unknown; method?: unknown; account?: unknown; holder?: unknown };
    const method = String(record.method ?? "");
    if (!isPayMethod(method)) return [];
    const account = String(record.account ?? "");
    if (!(isWallet(method) ? normalizePhone(account) : rekeningDigits(account))) return [];
    return [commitDestination({
      id: String(record.id || `tujuan-${rekeningDigits(account).slice(-4) || "baru"}`),
      method,
      account,
      holder: typeof record.holder === "string" ? record.holder : undefined,
    })];
  });
  return list.length ? list : undefined;
}

export function loadLastDestinations(raw: string | null) {
  if (!raw) return [];
  try {
    return readDestinations(JSON.parse(raw) as unknown)?.filter((destination) => !destinationError(destination)) ?? [];
  } catch {
    return [];
  }
}
