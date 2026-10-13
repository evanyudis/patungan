export type PayMethod =
  | "bca" | "mandiri" | "bni" | "bri" | "jago" | "seabank" | "other-bank"
  | "gopay" | "ovo" | "dana" | "shopeepay";

export type Destination = {
  id: string;
  method: string;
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

function methodKey(value: string) {
  return value.trim().toLowerCase().replace(/[\s._-]+/g, "");
}

export function knownMethod(value: string) {
  const key = methodKey(value);
  return payMethods.find((method) => methodKey(method.id) === key || methodKey(method.name) === key);
}

export function destinationLabel(method: string) {
  return knownMethod(method)?.name ?? method.trim();
}

export function isWalletMethod(method: string) {
  return knownMethod(method)?.kind === "wallet";
}

export function rekeningDigits(input: string) {
  return input.replace(/\D/g, "");
}

export function destinationError(destination: Destination) {
  const label = destination.method.trim();
  const digits = rekeningDigits(destination.account);
  if (!label) return "Isi nama bank";
  if (!digits) return "Isi nomor";
  const known = knownMethod(label);
  if (known?.kind === "wallet" && (digits.length < 10 || digits.length > 13)) return "Nomor HP 10–13 digit";
  const exact = known ? bankLength[known.id] : undefined;
  if (exact && digits.length !== exact) return `Nomor ${known?.name} ${exact} digit`;
  if (known?.id === "other-bank" && (digits.length < 8 || digits.length > 16)) return "Nomor rekening 8–16 digit";
  if (!known && digits.length > 20) return "Nomor terlalu panjang";
  return "";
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
  const digits = rekeningDigits(destination.account);
  return groupDigits(digits, isWalletMethod(destination.method) ? 4 : 3);
}

export function commitDestination(destination: Destination): Destination {
  const method = destination.method.trim();
  const account = rekeningDigits(destination.account);
  const holder = destination.holder?.trim() ?? "";
  return { id: destination.id, method, account, ...(holder ? { holder } : {}) };
}

export function readDestinations(value: unknown): Destination[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list = value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as { id?: unknown; method?: unknown; account?: unknown; holder?: unknown };
    const method = String(record.method ?? "").trim();
    const account = rekeningDigits(String(record.account ?? ""));
    if (!method || !account) return [];
    return [commitDestination({
      id: String(record.id || `rekening-${account.slice(-4)}`),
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
