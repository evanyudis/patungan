export function formatPriceEdit(text: string, caret: number) {
  const digitsAfter = text.slice(caret).replace(/\D/g, "").length;
  const digits = text.replace(/\D/g, "");
  const value = Number(digits);
  const formatted = digits ? new Intl.NumberFormat("id-ID").format(value) : "";
  let position = formatted.length;
  let remaining = digitsAfter;
  while (position > 0 && remaining > 0) { position--; if (/\d/.test(formatted[position])) remaining--; }
  while (position > 0 && /\D/.test(formatted[position - 1])) position--;
  return { value, formatted, caret: position };
}
