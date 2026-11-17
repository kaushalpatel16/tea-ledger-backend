'use strict';

const express = require('express');
const mongoose = require('mongoose');
const { Transaction } = require('../db');
const {
  deriveTransaction,
  asyncHandler,
  findVendor,
  VENDOR_REQUIRED_MSG,
  VENDOR_FIELDS,
} = require('../helpers');

const router = express.Router();

// GET /api/transactions?vendor=<id> — newest first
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
    const list = await Transaction.find(filter).sort({ datetime: -1 }).populate('vendor', VENDOR_FIELDS);
    res.json(list);
  }),
);

// GET /api/transactions/:id
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const tx = await Transaction.findById(req.params.id)
      .populate('vendor', VENDOR_FIELDS)
      .catch(() => null);
    if (!tx) return res.status(404).json({ error: 'Transaction not found' });
    res.json(tx);
  }),
);

// POST /api/transactions — a vendor is mandatory
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const vendor = await findVendor(body.vendor ?? body.vendorId);
    if (!vendor) return res.status(400).json({ error: VENDOR_REQUIRED_MSG });
    const derived = deriveTransaction(body);
    const tx = await Transaction.create({
      ...derived,
      vendor: vendor._id,
      datetime: body.datetime ? new Date(body.datetime) : new Date(),
    });
    await tx.populate('vendor', VENDOR_FIELDS);
    res.status(201).json(tx);
  }),
);

// PUT /api/transactions/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const existing = await Transaction.findById(req.params.id).catch(() => null);
    if (!existing) return res.status(404).json({ error: 'Transaction not found' });

    // Changing vendor must point at a real vendor; legacy entries without one must get one now.
    const rawVendor = body.vendor ?? body.vendorId;
    if (rawVendor !== undefined || !existing.vendor) {
      const vendor = await findVendor(rawVendor);
      if (!vendor) return res.status(400).json({ error: VENDOR_REQUIRED_MSG });
      existing.vendor = vendor._id;
    }

    const derived = deriveTransaction({ ...existing.toObject(), ...body });
    existing.set(derived);
    if (body.datetime) existing.datetime = new Date(body.datetime);
    await existing.save();
    await existing.populate('vendor', VENDOR_FIELDS);
    res.json(existing);
  }),
);

// DELETE /api/transactions/:id
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const tx = await Transaction.findByIdAndDelete(req.params.id).catch(() => null);
    if (!tx) return res.status(404).json({ error: 'Transaction not found' });
    res.json({ success: true, id: req.params.id });
  }),
);

module.exports = router;
