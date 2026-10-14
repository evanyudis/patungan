export type ParsedFee = { pct?: number; amount?: number };

export type ParsedItem = {
  label: string;
  qty: number;
  unit: number;
  confidence: number;
};

export type ParsedReceipt = {
  merchant?: string;
  date?: string;
  items: ParsedItem[];
  discount?: number;
  tax?: ParsedFee;
  service?: ParsedFee;
  taxIncluded?: boolean;
  serviceIncluded?: boolean;
  total?: number;
  warnings: string[];
};

const rupiah = new Intl.NumberFormat("id-ID");
const datePattern = /\b\d{1,2}[/. -]\d{1,2}[/. -]\d{2,4}\b|\b\d{1,2}\s+(?:jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|jun(?:i)?|jul(?:i)?|agu(?:stus)?|sep(?:tember)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
const monthName = "jan(?:uari|uary)?|feb(?:ruari|ruary)?|mar(?:et|ch)?|apr(?:il)?|mei|may|jun(?:i|e)?|jul(?:i|y)?|agu(?:stus)?|aug(?:ust)?|sep(?:tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?";
const summaryGroups = [
  ["discount", ["diskon", "discount", "disc", "potongan", "promo"]],
  ["tax", ["pajak", "pbjt", "pb1", "ppn", "vat", "tax"]],
  ["service", ["service", "layanan", "svc", "sc"]],
  ["subtotal", ["subtotal"]],
  ["skip", ["total item", "total qty", "thank you", "printed", "pembulatan", "rounding", "tunai", "cash", "kembali", "change", "bayar", "qris", "debit", "kartu", "kredit", "credit", "card", "visa", "mastercard"]],
  ["total", ["grand total", "total", "jumlah"]],
] as const;

export function parseReceipt(text: string): ParsedReceipt {
  const items: ParsedItem[] = [];
  let merchant: string | undefined;
  let merchantScore = -1;
  let date: string | undefined;
  let discount = 0;
  let tax: ParsedFee | undefined;
  let service: ParsedFee | undefined;
  let taxIncluded = false;
  let serviceIncluded = false;
  let total: number | undefined;
  let printedSubtotal: number | undefined;
  let seenItem = false;
  let pendingFee: "tax" | "service" | null = null;
  let pending: { label: string; corrected: boolean } | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const normalized = normalizeDigits(rawLine.trim());
    let line = tightenGroups(normalized.text);
    if (!line) continue;
    const corrected = normalized.corrected;

    const foundDate = readDate(line);
    if (foundDate && !date) date = foundDate;
    if (foundDate) continue;
    if (/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:[AP]M)?\b/i.test(line)) continue;
    if (isHeaderMeta(line)) continue;

    if (/sudah\s+termasuk|incl(?:uded)?|termasuk\s+(ppn|pajak|pb1|tax|service|layanan)/i.test(line)) {
      if (/\b(service|svc|layanan)\b/i.test(line)) serviceIncluded = true;
      else taxIncluded = true;
      const fee = readFee(line);
      if (fee.pct != null || fee.amount != null) {
        if (/\b(service|svc|layanan)\b/i.test(line)) service = mergeFee(service, fee);
        else tax = mergeFee(tax, fee);
      }
      continue;
    }

    if (pendingFee) {
      const carried = pendingFee;
      const only = amountOnly(line);
      pendingFee = null;
      if (only) {
        if (carried === "tax") tax = mergeFee(tax, { amount: only });
        else service = mergeFee(service, { amount: only });
        continue;
      }
    }

    const kind = summaryKind(line);
    if (kind === "discount") {
      const amount = amountsIn(line)[0];
      if (amount) discount += amount;
      continue;
    }
    if (kind === "service") {
      const fee = readFee(line);
      service = mergeFee(service, fee);
      pendingFee = fee.amount == null && fee.pct == null ? "service" : null;
      continue;
    }
    if (kind === "tax") {
      const fee = readFee(line);
      tax = mergeFee(tax, fee);
      pendingFee = fee.amount == null && fee.pct == null ? "tax" : null;
      continue;
    }
    if (kind === "subtotal") {
      const amount = amountsIn(line).at(-1);
      if (amount) printedSubtotal = amount;
      continue;
    }
    if (kind === "total") {
      const amount = amountsIn(line).at(-1);
      if (amount) total = amount;
      continue;
    }
    if (kind === "skip") continue;

    const stripped = stripQtyNoise(line);
    if (stripped) line = stripped;

    const continuation = line.match(/^(\d{1,3})\s*[@xX×]\s*(?:Rp\s*)?(\d[\d.,]*)(?:\s*(?:=)?\s*(?:Rp\s*)?(\d[\d.,]*))?$/);
    if (continuation) {
      const qty = Number(continuation[1]);
      const first = parseMoney(continuation[2]);
      const second = continuation[3] ? parseMoney(continuation[3]) : null;
      if (first) {
        const label = pending?.label;
        const lineCorrected = corrected || Boolean(pending?.corrected);
        if (label) {
          const before = items.length;
          pushItem(items, label, qty, first, lineCorrected, second);
          if (items.length > before) seenItem = true;
          pending = null;
        }
      }
      continue;
    }

    const priced = line.match(/^(?:(\d{1,3})\s+)?(.+?)\s+(?:Rp\s*)?(\d[\d.,]*)(?:\s*[xX×]\s*(\d{1,3}))?\s*$/);
    if (priced && parseMoney(priced[3]) && !/^\d+$/.test(priced[2].replace(/\s/g, ""))) {
      const qtyPrefix = priced[1] ? Number(priced[1]) : 1;
      const qtySuffix = priced[4] ? Number(priced[4]) : qtyPrefix;
      const money = parseMoney(priced[3])!;
      const label = priced[2].replace(/^[-–—]\s*/, "").trim();
      if (label && /[a-zA-Z]/.test(label)) {
        pending = null;
        const before = items.length;
        if (priced[4]) pushItem(items, label, qtySuffix, money, corrected, null);
        else if (priced[1]) pushItem(items, label, qtyPrefix, money % qtyPrefix === 0 ? money / qtyPrefix : money, corrected, priced[1] && money % qtyPrefix !== 0 ? money : null);
        else pushItem(items, label, 1, money, corrected, null);
        if (items.length > before) seenItem = true;
        continue;
      }
    }

    if (/[a-zA-Z]{2,}/.test(line) && !amountsIn(line).length) {
      if (!seenItem) {
        const score = placeScore(line);
        const venue = hasVenueWord(line);
        if (score != null && (merchantScore < 0 || (venue && score > merchantScore))) {
          merchant = line;
          merchantScore = score;
          pending = null;
          continue;
        }
        if (headerGarbage(line) || isAddress(line)) continue;
      }
      pending = { label: line, corrected };
      continue;
    }

    const onlyPrice = line.match(/^(?:Rp\s*)?(\d[\d.,]*)$/);
    if (onlyPrice && pending) {
      const money = parseMoney(onlyPrice[1]);
      const before = items.length;
      if (money) pushItem(items, pending.label, 1, money, corrected || pending.corrected, null);
      if (items.length > before) seenItem = true;
      pending = null;
    }
  }

  const itemSum = items.reduce((sum, item) => sum + item.qty * item.unit, 0);
  const net = Math.max(0, itemSum - discount);
  const explain = (basis: number) => {
    const snappedService = snapNominal("service", service, basis);
    const serviceNominal = service?.amount ?? (service?.pct != null ? Math.round(basis * service.pct / 100) : 0);
    const taxBase = basis + serviceNominal;
    const snappedTax = snapNominal("tax", tax, taxBase);
    const serviceFee = snappedService && !serviceIncluded ? snappedService.amount ?? (snappedService.pct != null ? Math.round(basis * snappedService.pct / 100) : 0) : 0;
    // Perda DKI 1/2024: PB1 is charged on what the guest pays, including service.
    const taxFee = snappedTax && !taxIncluded ? snappedTax.amount ?? (snappedTax.pct != null ? Math.round(taxBase * snappedTax.pct / 100) : 0) : 0;
    return { service: snappedService, tax: snappedTax, computed: basis + serviceFee + taxFee };
  };
  const fromItems = explain(net);
  let chosen = printedSubtotal != null ? explain(Math.max(0, printedSubtotal - discount)) : fromItems;
  if (printedSubtotal != null && total != null && total > 0 && Math.abs(fromItems.computed - total) < Math.abs(chosen.computed - total)) chosen = fromItems;
  service = chosen.service;
  tax = chosen.tax;
  const computed = chosen.computed;
  const warnings: string[] = [];
  if (total != null && total > 0 && (printedSubtotal != null || itemSum > 0)) {
    const diff = Math.abs(computed - total);
    if (diff / total > 0.01) warnings.push(`Total bon beda Rp ${rupiah.format(Math.round(diff))} dari hitungan. Cek lagi ya.`);
  }

  return {
    ...(merchant ? { merchant } : {}),
    ...(date ? { date } : {}),
    items,
    ...(discount > 0 ? { discount } : {}),
    ...(tax && (tax.pct != null || tax.amount != null) ? { tax } : {}),
    ...(service && (service.pct != null || service.amount != null) ? { service } : {}),
    ...(taxIncluded ? { taxIncluded } : {}),
    ...(serviceIncluded ? { serviceIncluded } : {}),
    ...(total != null ? { total } : {}),
    warnings,
  };
}

function pushItem(items: ParsedItem[], label: string, qty: number, unit: number, corrected: boolean, total: number | null) {
  let nextQty = qty > 0 ? qty : 1;
  let nextUnit = unit;
  if (total != null && nextQty > 0) {
    const expected = nextQty * nextUnit;
    if (Math.abs(expected - total) / total > 0.01) {
      nextUnit = total;
      nextQty = 1;
    }
  }
  const clean = label.replace(/\s+/g, " ").trim();
  const letters = clean.match(/[A-Za-z]/g)?.length ?? 0;
  if (!clean || letters < 3 || nextUnit < 100) return;
  items.push({ label: clean, qty: nextQty, unit: nextUnit, confidence: corrected ? 58 : 92 });
}

function normalizeDigits(line: string) {
  let corrected = false;
  const text = line.replace(/[0-9OoIl][0-9OoIl.,]*/g, (token) => {
    if (!/\d/.test(token)) return token;
    const next = token.replace(/[Oo]/g, "0").replace(/[Il]/g, "1");
    if (next !== token) corrected = true;
    return next;
  });
  return { text, corrected };
}

function parseMoney(raw: string) {
  const digits = raw.replace(/rp/ig, "").replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function amountsIn(line: string) {
  const values: number[] = [];
  for (const match of line.matchAll(/-?\d[\d.,]*/g)) {
    const after = line.slice((match.index ?? 0) + match[0].length).trimStart();
    if (after.startsWith("%")) continue;
    const value = parseMoney(match[0]);
    if (value) values.push(value);
  }
  return values;
}

function readFee(line: string): ParsedFee {
  const pctMatch = line.match(/(\d+(?:[.,]\d+)?)\s*%/);
  // A lone 1 in "PB1" or "P B 1" is the label, not rupiah.
  const amounts = amountsIn(line).filter((value) => value >= 10);
  return {
    ...(pctMatch ? { pct: Number(pctMatch[1].replace(",", ".")) } : {}),
    ...(amounts.length ? { amount: amounts[amounts.length - 1] } : {}),
  };
}

function mergeFee(current: ParsedFee | undefined, next: ParsedFee): ParsedFee {
  return { ...current, ...next };
}

function readDate(line: string) {
  const monthFirst = line.match(new RegExp(`\\b(${monthName})\\s+(\\d{1,2}),?\\s+(\\d{4})\\b`, "i"));
  if (monthFirst) {
    const formatted = formatDate(Number(monthFirst[2]), monthFirst[1], Number(monthFirst[3]));
    if (formatted) return formatted;
  }
  const dayFirst = line.match(new RegExp(`\\b(\\d{1,2})\\s+(${monthName})\\s+(\\d{4})\\b`, "i"));
  if (dayFirst) {
    const formatted = formatDate(Number(dayFirst[1]), dayFirst[2], Number(dayFirst[3]));
    if (formatted) return formatted;
  }
  if (datePattern.test(line)) return line;
  return null;
}

function formatDate(day: number, monthText: string, year: number) {
  const key = monthText.toLowerCase().slice(0, 3);
  const months: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
  const month = months[key];
  if (!month || day < 1 || day > 31 || year < 1900) return null;
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

function isHeaderMeta(line: string) {
  return /\b(?:pos|cashier|server|pax|tbl|print(?:ed)?|thank(?:\s+you)?|total\s+items?|total\s+qty)\b/i.test(line);
}

const venueWord = /^(?:restaurant|restoran|resto|cafe|kafe|kopi|warung|sushi)$/i;

function hasVenueWord(line: string) {
  return /\b(?:restaurant|restoran|resto|cafe|kafe|kopi|warung|sushi)\b/i.test(line);
}

function placeScore(line: string) {
  if (isHeaderMeta(line) || isAddress(line) || headerGarbage(line)) return null;
  const compact = line.replace(/\s/g, "");
  const letters = line.match(/[A-Za-z]/g)?.length ?? 0;
  if (letters < 4 || letters / Math.max(compact.length, 1) < 0.7) return null;
  const words = line.split(/[^A-Za-z]+/).filter((word) => word.length >= 3);
  if (words.length < 2) return null;
  const venues = words.filter((word) => venueWord.test(word)).length;
  return words.length + venues * 3;
}

function isAddress(line: string) {
  if (/\b(?:wisma|jln|jalan|kav(?:ling)?|gedung|mall|lantai|blok|npwp|kota)\b/i.test(line)) return true;
  if (/\b(?:jl|no|lt|rt|rw)\b/i.test(line)) return true;
  if (/\brt\s*[/.-]\s*rw\b/i.test(line)) return true;
  if (/\b\d{5}\b/.test(line) || /\b\d{8,}\b/.test(line)) return true;
  return /\d/.test(line) && !hasVenueWord(line);
}

function snapNominal(kind: "tax" | "service", fee: ParsedFee | undefined, base: number) {
  if (!fee || fee.amount == null || fee.pct != null || !(base > 0)) return fee;
  const raw = (fee.amount / base) * 100;
  const step = Math.round(raw * 2) / 2;
  const [low, high] = kind === "service" ? [1, 15] : [5, 12];
  if (Math.abs(raw - step) <= 0.05 && step >= low && step <= high) return { pct: step };
  return { amount: fee.amount };
}

function tightenGroups(line: string) {
  let current = line.replace(/[\u00a0\u2007\u202f]/g, " ").replace(/\s+/g, " ").trim();
  let next = current.replace(/(\d)\s*([.,])\s*(\d{3})(?!\d)/g, "$1$2$3");
  while (next !== current) {
    current = next;
    next = current.replace(/(\d)\s*([.,])\s*(\d{3})(?!\d)/g, "$1$2$3");
  }
  return current;
}

function headerGarbage(line: string) {
  const words = line.split(/[^A-Za-z]+/).filter(Boolean);
  const letters = line.match(/[A-Za-z]/g)?.length ?? 0;
  if (letters < 3 || !words.length) return true;
  const short = words.filter((word) => word.length <= 2).length;
  return words.length >= 4 && short / words.length > 0.45;
}

function amountOnly(line: string) {
  if (/[A-Za-z]/.test(line)) return null;
  const amounts = amountsIn(line).filter((value) => value >= 10);
  return amounts.length === 1 ? amounts[0] : null;
}

function stripQtyNoise(line: string) {
  const cleaned = line.replace(/^[^A-Za-z0-9]+/, "");
  const match = cleaned.match(/^(?:[A-Za-z]{1,3}\s+){1,3}(\d{1,3})\s+(.+)$/);
  if (match) return `${match[1]} ${match[2]}`;
  return cleaned !== line ? cleaned : null;
}

function foldSummary(value: string) {
  return value.toLowerCase().replace(/0/g, "o").replace(/[1|]/g, "i").replace(/l/g, "i").replace(/[^a-z]/g, "");
}

function summaryLabel(line: string) {
  const text = line
    .replace(/\d+(?:[.,]\d+)?\s*%/g, " ")
    .replace(/(?:rp\s*)?-?\d{1,3}(?:\.\d{3})+(?:,\d+)?/gi, " ")
    .replace(/(?:rp\s*)?-?\d{1,3}(?:,\d{3})+(?:\.\d+)?/gi, " ")
    .replace(/(?:rp\s*)?-?\d{4,}/gi, " ");
  return foldSummary(text);
}

function summaryKind(line: string): (typeof summaryGroups)[number][0] | null {
  const folded = summaryLabel(line);
  if (!folded) return null;
  for (const [kind, keywords] of summaryGroups) {
    for (const keyword of keywords) {
      const key = foldSummary(keyword);
      if (!key) continue;
      if (folded === key || (key.length >= 3 && folded.includes(key))) return kind;
    }
  }
  return null;
}
