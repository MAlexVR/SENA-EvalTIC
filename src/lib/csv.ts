// Quotes a CSV cell; text that a spreadsheet would run as a formula is prefixed.
export function celdaCsv(valor: unknown): string {
  let texto = String(valor);
  if (typeof valor === "string" && /^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
}
