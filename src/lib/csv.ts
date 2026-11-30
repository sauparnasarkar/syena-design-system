/**
 * A spreadsheet program runs a cell whose text starts with `=`, `+`, `-` or `@` (after any blanks) as a formula, so a table's text exported to CSV
 * can carry an attack. Such a cell gets a leading apostrophe, which stops the program running it. Some programs, Excel opening a CSV among them,
 * show that apostrophe as part of the text rather than hiding it, so a neutralised cell can read with a visible `'` in front; that is the price of
 * not running the text, and it only appears on cells that began like a formula. A plain signed number ("-12.5", "+9.0%", "-$3", "-1e-7") is not a
 * formula and stays as it is; the check covers the whole text, so a number followed by anything else ("-1+cmd|...") is neutralised.
 */
const STARTS_A_FORMULA = /^[\t\r ]*[=+\-@]/;
const IS_A_PLAIN_SIGNED_NUMBER = /^[\t\r ]*[+-](?:\p{Sc})?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?(?:%|[a-z]{1,3})?$/iu;

export function neutraliseCsvCell(text: unknown): string {
  const value = text === null || text === undefined ? '' : String(text);
  if (!STARTS_A_FORMULA.test(value) || IS_A_PLAIN_SIGNED_NUMBER.test(value)) return value;
  return `'${value}`;
}
