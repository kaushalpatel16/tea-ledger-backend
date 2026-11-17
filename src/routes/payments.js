'use strict';

const express = require('express');
const mongoose = require('mongoose');
const { Payment } = require('../db');
const {
  num,
  round2,
  asyncHandler,
  PAYMENT_METHODS,
  findVendor,
  VENDOR_REQUIRED_MSG,
  VENDOR_FIELDS,
} = require('../helpers');

const router = express.Router();

// GET /api/payments?vendor=<id> — newest first
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.vendor) {
      if (!mongoose.isValidObjectId(req.query.vendor)) {
        return res.status(400).json({ error: 'Invalid vendor' });
      }
      filter.vendor = req.query.vendor;
    }
    const list = await Payment.find(filter).sort({ date: -1 }).populate('vendor', VENDOR_FIELDS);
    res.json(list);
  }),
);

// POST /api/payments  { vendor, amount, paymentMethod, date, notes } — a vendor is mandatory
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const vendor = await findVendor(body.vendor ?? body.vendorId);
    if (!vendor) return res.status(400).json({ error: VENDOR_REQUIRED_MSG });
    const payment = await Payment.create({
      vendor: vendor._id,
      amount: round2(Math.max(0, num(body.amount, 0))),
      paymentMethod: PAYMENT_METHODS.includes(body.paymentMethod) ? body.paymentMethod : 'cash',
      date: body.date ? new Date(body.date) : new Date(),
      notes: typeof body.notes === 'string' ? body.notes : '',
    });
    await payment.populate('vendor', VENDOR_FIELDS);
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

    const rawVendor = body.vendor ?? body.vendorId;
    if (rawVendor !== undefined || !p.vendor) {
      const vendor = await findVendor(rawVendor);
      if (!vendor) return res.status(400).json({ error: VENDOR_REQUIRED_MSG });
      p.vendor = vendor._id;
    }
    if (body.amount !== undefined) p.amount = round2(Math.max(0, num(body.amount, p.amount)));
    if (PAYMENT_METHODS.includes(body.paymentMethod)) p.paymentMethod = body.paymentMethod;
    if (body.date) p.date = new Date(body.date);
    if (typeof body.notes === 'string') p.notes = body.notes;
    await p.save();
    await p.populate('vendor', VENDOR_FIELDS);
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
