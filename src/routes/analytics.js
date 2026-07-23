'use strict';

const express = require('express');
const { Transaction, Payment } = require('../db');
const { round2, ymd, ym, isSameDay, isSameMonth, asyncHandler } = require('../helpers');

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

// GET /api/dashboard
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const now = new Date();
    // Newest first so the first 10 are the "recent" list.
    const txns = await Transaction.find().sort({ datetime: -1 });
    const payments = await Payment.find().lean();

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
      recent,
    });
  }),
);

// GET /api/reports?from=ISO&to=ISO
router.get(
  '/reports',
  asyncHandler(async (req, res) => {
    const { from, to } = req.query;
    const fromD = from ? new Date(from) : new Date(0);
    const toD = to ? new Date(to) : new Date(8640000000000000);

    const txns = await Transaction.find({ datetime: { $gte: fromD, $lte: toD } }).sort({
      datetime: 1,
    });
    const payments = await Payment.find({ date: { $gte: fromD, $lte: toD } }).sort({ date: 1 });

    const agg = aggregate(txns);
    const paidAmount = sum(payments, (p) => p.amount);

    res.json({
      range: { from: fromD.toISOString(), to: toD.toISOString() },
      ...agg,
      paidAmount,
      pending: round2(agg.grandTotal - paidAmount),
      transactions: txns,
      payments,
    });
  }),
);

module.exports = router;
