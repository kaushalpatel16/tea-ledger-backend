'use strict';

const { randomUUID } = require('crypto');
const mongoose = require('mongoose');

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

/** A mobile number must contain 10–15 digits (spaces, dashes and a leading + are allowed). */
function isValidMobile(v) {
  const s = String(v || '').trim();
  if (!/^\+?[0-9\s-]+$/.test(s)) return false;
  const digits = s.replace(/\D/g, '').length;
  return digits >= 10 && digits <= 15;
}

/**
 * Look up the vendor referenced by a request body (`vendor` or `vendorId`).
 * Returns the vendor document, or null if missing/invalid/not found.
 * Required lazily to avoid a circular import with db.js.
 */
async function findVendor(raw) {
  const id = raw && typeof raw === 'object' ? raw.id || raw._id : raw;
  if (!id || !mongoose.isValidObjectId(id)) return null;
  const { Vendor } = require('./db');
  return Vendor.findById(id).catch(() => null);
}

const VENDOR_REQUIRED_MSG = 'Please select a vendor';
const VENDOR_FIELDS = 'name mobile';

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
  isValidMobile,
  findVendor,
  VENDOR_REQUIRED_MSG,
  VENDOR_FIELDS,
  newId,
  asyncHandler,
  isSameDay,
  isSameMonth,
  ymd,
  ym,
};
