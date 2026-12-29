/**
 * Exact integer paisa arithmetic helpers for NPR billing, discounts, VAT, and split tenders.
 * Eliminates IEEE-754 floating-point drift across line items, returns, and Khata ledgers.
 */

function toPaisa(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid monetary value: ${value}`);
  }
  return Math.round(n * 100);
}

function fromPaisa(paisa) {
  return Math.round(paisa) / 100;
}

function roundMoney(value) {
  return fromPaisa(toPaisa(value));
}

function roundQty(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n * 1000) / 1000;
}

function isValidTaxRate(rate) {
  return rate === 0 || rate === 13;
}

module.exports = { toPaisa, fromPaisa, roundMoney, roundQty, isValidTaxRate };
