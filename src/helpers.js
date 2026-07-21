'use strict';

const { randomUUID } = require('crypto');

const BEVERAGES = ['tea', 'coffee'];
const PAYMENT_METHODS = ['cash', 'upi', 'bank'];

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Normalise/derive a transaction's computed fields from its raw inputs.
 * total = quantity * unitPrice.
 */
function deriveTransaction(input) {
  const quantity = Math.max(0, num(input.quantity, 0));
  const unitPrice = Math.max(0, num(input.unitPrice, 0));
  const total = round2(quantity * unitPrice);

  return {
    beverageType: BEVERAGES.includes(input.beverageType) ? input.beverageType : 'tea',
    quantity,
    unitPrice,
    total,
    notes: typeof input.notes === 'string' ? input.notes : '',
  };
}

function newId() {
  return randomUUID();
}

/** Wrap an async Express handler so rejected promises reach the error middleware. */
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isSameMonth(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function ymd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function ym(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

module.exports = {
  BEVERAGES,
  PAYMENT_METHODS,
  round2,
  num,
  deriveTransaction,
  newId,
  asyncHandler,
  isSameDay,
  isSameMonth,
  ymd,
  ym,
};
