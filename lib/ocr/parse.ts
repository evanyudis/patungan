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
const summaryGroups = [
  ["discount", ["diskon", "discount", "disc", "potongan", "promo"]],
  ["tax", ["pajak", "pb1", "ppn", "tax"]],
  ["service", ["service", "layanan", "svc", "sc"]],
  ["skip", ["subtotal", "pembulatan", "rounding", "tunai", "cash", "kembali", "change", "bayar", "qris", "debit", "kartu", "kredit", "credit", "card", "visa", "mastercard"]],
  ["total", ["grand total", "total", "jumlah"]],
] as const;

export function parseReceipt(text: string): ParsedReceipt {
  const items: ParsedItem[] = [];
  let merchant: string | undefined;
  let date: string | undefined;
  let discount = 0;
  let tax: ParsedFee | undefined;
  let service: ParsedFee | undefined;
  let taxIncluded = false;
  let serviceIncluded = false;
  let total: number | undefined;
  let pending: { label: string; corrected: boolean } | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const normalized = normalizeDigits(rawLine.trim());
    const line = normalized.text.replace(/\s+/g, " ").trim();
    if (!line) continue;
    const corrected = normalized.corrected;

    if (datePattern.test(line) && !date) {
      date = line;
      const rest = line.replace(datePattern, " ").replace(/\b\d{1,2}:\d{2}\b/g, " ").replace(/[^a-zA-Z'&. ]/g, " ").replace(/\s+/g, " ").trim();
      if (!merchant && /[a-zA-Z]{2,}/.test(rest)) merchant = rest;
      continue;
    }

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

    const kind = summaryKind(line);
    if (kind === "discount") {
      const amount = amountsIn(line)[0];
      if (amount) discount += amount;
      continue;
    }
    if (kind === "service") {
      service = mergeFee(service, readFee(line));
      continue;
    }
    if (kind === "tax") {
      tax = mergeFee(tax, readFee(line));
      continue;
    }
    if (kind === "total") {
      const amount = amountsIn(line).at(-1);
      if (amount) total = amount;
      continue;
    }
    if (kind === "skip") continue;

    const continuation = line.match(/^(\d{1,3})\s*[@xX×]\s*(?:Rp\s*)?(\d[\d.,]*)(?:\s*(?:=)?\s*(?:Rp\s*)?(\d[\d.,]*))?$/);
    if (continuation) {
      const qty = Number(continuation[1]);
      const first = parseMoney(continuation[2]);
      const second = continuation[3] ? parseMoney(continuation[3]) : null;
      if (first) {
        const label = pending?.label;
        const lineCorrected = corrected || Boolean(pending?.corrected);
        if (label) {
          pushItem(items, label, qty, first, lineCorrected, second);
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
        if (pending && !merchant && !items.length) merchant = pending.label;
        pending = null;
        if (priced[4]) pushItem(items, label, qtySuffix, money, corrected, null);
        else if (priced[1]) pushItem(items, label, qtyPrefix, money % qtyPrefix === 0 ? money / qtyPrefix : money, corrected, priced[1] && money % qtyPrefix !== 0 ? money : null);
        else pushItem(items, label, 1, money, corrected, null);
        continue;
      }
    }

    if (/[a-zA-Z]{2,}/.test(line) && !amountsIn(line).length) {
      if (pending && !merchant && !items.length) merchant = pending.label;
      else if (!pending && !merchant && !items.length) {
        merchant = line;
        continue;
      }
      pending = { label: line, corrected };
      continue;
    }

    const onlyPrice = line.match(/^(?:Rp\s*)?(\d[\d.,]*)$/);
    if (onlyPrice && pending) {
      const money = parseMoney(onlyPrice[1]);
      if (money) pushItem(items, pending.label, 1, money, corrected || pending.corrected, null);
      pending = null;
    }
  }

  if (pending && !merchant && !items.length) merchant = pending.label;

  const itemSum = items.reduce((sum, item) => sum + item.qty * item.unit, 0);
  const net = Math.max(0, itemSum - discount);
  const serviceFee = service && !serviceIncluded ? service.amount ?? (service.pct != null ? Math.round(net * service.pct / 100) : 0) : 0;
  // Perda DKI 1/2024: PB1 is charged on what the guest pays, including service. A printed rupiah amount wins over the rate.
  const taxFee = tax && !taxIncluded ? tax.amount ?? (tax.pct != null ? Math.round((net + serviceFee) * tax.pct / 100) : 0) : 0;
  const computed = net + serviceFee + taxFee;
  const warnings: string[] = [];
  if (total != null && total > 0 && itemSum > 0) {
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
  if (!clean || nextUnit <= 0) return;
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
