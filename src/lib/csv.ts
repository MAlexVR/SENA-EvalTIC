// Quotes a CSV cell; text that a spreadsheet would run as a formula is prefixed.
export function celdaCsv(valor: unknown): string {
  let texto = String(valor);
  // Full-width = + - @ and a leading line break count too
  if (typeof valor === "string" && /^[=+\-@\t\r\n＝＋－＠]/.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
}
