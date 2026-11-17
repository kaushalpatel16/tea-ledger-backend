'use strict';

const express = require('express');
const mongoose = require('mongoose');
const { Transaction, Payment, Vendor } = require('../db');
const {
  round2,
  ymd,
  ym,
  isSameDay,
  isSameMonth,
  asyncHandler,
  VENDOR_FIELDS,
} = require('../helpers');

const router = express.Router();

function sum(arr, sel) {
  return round2(arr.reduce((acc, x) => acc + (sel ? sel(x) : x), 0));
}

function aggregate(txns) {
  const tea = txns.filter((t) => t.beverageType === 'tea');
  const coffee = txns.filter((t) => t.beverageType === 'coffee');
  const teaQty = sum(tea, (t) => t.quantity);
  const coffeeQty = sum(coffee, (t) => t.quantity);
  const teaCost = sum(tea, (t) => t.total);
  const coffeeCost = sum(coffee, (t) => t.total);
  return {
    totalTea: teaQty,
    totalCoffee: coffeeQty,
    totalQuantity: round2(teaQty + coffeeQty),
    teaCost,
    coffeeCost,
    grandTotal: round2(teaCost + coffeeCost),
    orders: txns.length,
  };
}

const UNASSIGNED = 'unassigned';

/** Vendor id of a transaction/payment (populated doc, raw ObjectId, or missing). */
function vendorKey(v) {
  return v == null ? UNASSIGNED : String(v._id ?? v);
}

/**
 * Per-vendor totals. Every vendor is listed (even with no activity); entries that
 * pre-date the vendor feature are grouped under a synthetic "Unassigned" row.
 */
function vendorSummaries(vendors, txns, payments) {
  const rows = new Map();
  const blank = (id, name, mobile) => ({
    vendorId: id,
    name,
    mobile,
    orders: 0,
    totalTea: 0,
    totalCoffee: 0,
    totalQuantity: 0,
    billed: 0,
    paid: 0,
    pending: 0,
  });
  for (const v of vendors) rows.set(String(v._id), blank(String(v._id), v.name, v.mobile));

  const row = (key) => {
    if (!rows.has(key)) rows.set(key, blank(key, key === UNASSIGNED ? 'Unassigned' : 'Unknown', ''));
    return rows.get(key);
  };

  for (const t of txns) {
    const r = row(vendorKey(t.vendor));
    r.orders += 1;
    r.billed += t.total;
    if (t.beverageType === 'tea') r.totalTea += t.quantity;
    else r.totalCoffee += t.quantity;
  }
  for (const p of payments) row(vendorKey(p.vendor)).paid += p.amount;

  return [...rows.values()]
    .filter((r) => r.vendorId !== UNASSIGNED || r.orders > 0 || r.paid > 0)
    .map((r) => ({
      ...r,
      totalTea: round2(r.totalTea),
      totalCoffee: round2(r.totalCoffee),
      totalQuantity: round2(r.totalTea + r.totalCoffee),
      billed: round2(r.billed),
      paid: round2(r.paid),
      pending: round2(r.billed - r.paid),
    }));
}

/** Parse the optional ?vendor= filter. Returns { error } for a malformed id. */
function parseVendorFilter(q) {
  if (!q.vendor) return { id: null };
  if (!mongoose.isValidObjectId(q.vendor)) return { error: 'Invalid vendor' };
  return { id: String(q.vendor) };
}

// GET /api/dashboard?vendor=<id>
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const vf = parseVendorFilter(req.query);
    if (vf.error) return res.status(400).json({ error: vf.error });

    const [vendorDocs, allTxns, allPayments] = await Promise.all([
      Vendor.find().sort({ name: 1 }).lean(),
      // Newest first so the first 10 are the "recent" list.
      Transaction.find().sort({ datetime: -1 }).populate('vendor', VENDOR_FIELDS),
      Payment.find().lean(),
    ]);

    // Vendor-wise breakdown always covers every vendor; the cards/charts honour the filter.
    const vendors = vendorSummaries(vendorDocs, allTxns, allPayments);
    const txns = vf.id ? allTxns.filter((t) => vendorKey(t.vendor) === vf.id) : allTxns;
    const payments = vf.id ? allPayments.filter((p) => vendorKey(p.vendor) === vf.id) : allPayments;

    const todayTx = txns.filter((t) => isSameDay(new Date(t.datetime), now));
    const monthTx = txns.filter((t) => isSameMonth(new Date(t.datetime), now));

    const grandTotal = sum(txns, (t) => t.total);
    const totalPaid = sum(payments, (p) => p.amount);
    const pending = round2(grandTotal - totalPaid);

    const todayAgg = aggregate(todayTx);
    const monthAgg = aggregate(monthTx);

    // --- Quick stats ---
    const daySet = new Set(txns.map((t) => ymd(new Date(t.datetime))));
    const activeDays = Math.max(1, daySet.size);
    const totalTeaQty = sum(txns.filter((t) => t.beverageType === 'tea'), (t) => t.quantity);
    const totalCoffeeQty = sum(txns.filter((t) => t.beverageType === 'coffee'), (t) => t.quantity);

    const perDay = {};
    for (const t of txns) {
      const key = ymd(new Date(t.datetime));
      perDay[key] = round2((perDay[key] || 0) + t.total);
    }
    let highestExpenseDay = null;
    for (const [day, amount] of Object.entries(perDay)) {
      if (!highestExpenseDay || amount > highestExpenseDay.amount) {
        highestExpenseDay = { date: day, amount };
      }
    }

    const sortedPayments = [...payments].sort((a, b) => new Date(b.date) - new Date(a.date));
    const lastPaymentDate = sortedPayments.length ? sortedPayments[0].date : null;

    // --- Charts ---
    const beveragePie = [
      { name: 'Tea', value: sum(txns.filter((t) => t.beverageType === 'tea'), (t) => t.total) },
      { name: 'Coffee', value: sum(txns.filter((t) => t.beverageType === 'coffee'), (t) => t.total) },
    ];

    const daily = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = ymd(d);
      daily.push({ date: key, amount: perDay[key] || 0 });
    }

    const perMonth = {};
    for (const t of txns) {
      const key = ym(new Date(t.datetime));
      perMonth[key] = round2((perMonth[key] || 0) + t.total);
    }
    const monthly = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = ym(d);
      monthly.push({
        month: key,
        label: d.toLocaleString('en-US', { month: 'short', year: '2-digit' }),
        amount: perMonth[key] || 0,
      });
    }

    const recent = txns.slice(0, 10);

    res.json({
      cards: {
        todayTea: todayAgg.totalTea,
        todayCoffee: todayAgg.totalCoffee,
        todayAmount: todayAgg.grandTotal,
        monthAmount: monthAgg.grandTotal,
        amountPaid: totalPaid,
        pending,
        totalOrders: txns.length,
        totalQuantity: round2(totalTeaQty + totalCoffeeQty),
      },
      stats: {
        avgTeaPerDay: round2(totalTeaQty / activeDays),
        avgCoffeePerDay: round2(totalCoffeeQty / activeDays),
        totalTeaQty,
        totalCoffeeQty,
        highestExpenseDay,
        currentMonthSpend: monthAgg.grandTotal,
        lastPaymentDate,
        nextEstimatedPayment: pending,
        activeDays: daySet.size,
      },
      charts: { beveragePie, daily, monthly },
      vendors,
      vendorFilter: vf.id,
      recent,
    });
  }),
);

// GET /api/reports?from=ISO&to=ISO&vendor=<id>
router.get(
  '/reports',
  asyncHandler(async (req, res) => {
    const { from, to } = req.query;
    const fromD = from ? new Date(from) : new Date(0);
    const toD = to ? new Date(to) : new Date(8640000000000000);

    const vf = parseVendorFilter(req.query);
    if (vf.error) return res.status(400).json({ error: vf.error });

    const [vendorDocs, allTxns, allPayments] = await Promise.all([
      Vendor.find().sort({ name: 1 }).lean(),
      Transaction.find({ datetime: { $gte: fromD, $lte: toD } })
        .sort({ datetime: 1 })
        .populate('vendor', VENDOR_FIELDS),
      Payment.find({ date: { $gte: fromD, $lte: toD } })
        .sort({ date: 1 })
        .populate('vendor', VENDOR_FIELDS),
    ]);
    const vendors = vendorSummaries(vendorDocs, allTxns, allPayments);
    const txns = vf.id ? allTxns.filter((t) => vendorKey(t.vendor) === vf.id) : allTxns;
    const payments = vf.id ? allPayments.filter((p) => vendorKey(p.vendor) === vf.id) : allPayments;

    const agg = aggregate(txns);
    const paidAmount = sum(payments, (p) => p.amount);

    res.json({
      range: { from: fromD.toISOString(), to: toD.toISOString() },
      ...agg,
      paidAmount,
      pending: round2(agg.grandTotal - paidAmount),
      vendors,
      vendorFilter: vf.id,
      transactions: txns,
      payments,
    });
  }),
);

module.exports = router;
