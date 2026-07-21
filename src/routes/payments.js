'use strict';

const express = require('express');
const { Payment } = require('../db');
const { num, round2, asyncHandler, PAYMENT_METHODS } = require('../helpers');

const router = express.Router();

// GET /api/payments — newest first
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const list = await Payment.find().sort({ date: -1 });
    res.json(list);
  }),
);

// POST /api/payments  { amount, paymentMethod, date, notes }
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const payment = await Payment.create({
      amount: round2(Math.max(0, num(body.amount, 0))),
      paymentMethod: PAYMENT_METHODS.includes(body.paymentMethod) ? body.paymentMethod : 'cash',
      date: body.date ? new Date(body.date) : new Date(),
      notes: typeof body.notes === 'string' ? body.notes : '',
    });
    res.status(201).json(payment);
  }),
);

// PUT /api/payments/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const p = await Payment.findById(req.params.id).catch(() => null);
    if (!p) return res.status(404).json({ error: 'Payment not found' });
    if (body.amount !== undefined) p.amount = round2(Math.max(0, num(body.amount, p.amount)));
    if (PAYMENT_METHODS.includes(body.paymentMethod)) p.paymentMethod = body.paymentMethod;
    if (body.date) p.date = new Date(body.date);
    if (typeof body.notes === 'string') p.notes = body.notes;
    await p.save();
    res.json(p);
  }),
);

// DELETE /api/payments/:id
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const p = await Payment.findByIdAndDelete(req.params.id).catch(() => null);
    if (!p) return res.status(404).json({ error: 'Payment not found' });
    res.json({ success: true, id: req.params.id });
  }),
);

module.exports = router;
