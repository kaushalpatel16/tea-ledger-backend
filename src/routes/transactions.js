'use strict';

const express = require('express');
const { Transaction } = require('../db');
const { deriveTransaction, asyncHandler } = require('../helpers');

const router = express.Router();

// GET /api/transactions — newest first
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const list = await Transaction.find().sort({ datetime: -1 });
    res.json(list);
  }),
);

// GET /api/transactions/:id
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const tx = await Transaction.findById(req.params.id).catch(() => null);
    if (!tx) return res.status(404).json({ error: 'Transaction not found' });
    res.json(tx);
  }),
);

// POST /api/transactions
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const derived = deriveTransaction(body);
    const tx = await Transaction.create({
      ...derived,
      datetime: body.datetime ? new Date(body.datetime) : new Date(),
    });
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
    const derived = deriveTransaction({ ...existing.toObject(), ...body });
    existing.set(derived);
    if (body.datetime) existing.datetime = new Date(body.datetime);
    await existing.save();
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
