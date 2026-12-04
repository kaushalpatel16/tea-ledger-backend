'use strict';

const express = require('express');
const { ChaiRequest } = require('../db');
const { requireAuth } = require('../auth');
const { asyncHandler } = require('../helpers');

const router = express.Router();

const CHAI_TYPES = ['Masala chai', 'Regular chai', 'Ginger chai', 'Elaichi chai'];
const SUGARS = ['No sugar', 'Less sugar', 'Normal sugar', 'Extra sugar'];
const STATUSES = ['requested', 'brewing', 'arrived'];
const REMIND_AFTER_MS = 30 * 60 * 1000;

// Public view of a request (no internal fields).
function publicView(r) {
  return {
    id: r.id,
    name: r.name,
    chaiType: r.chaiType,
    cups: r.cups,
    sugar: r.sugar,
    status: r.status,
    createdAt: r.createdAt,
    brewingAt: r.brewingAt,
    arrivedAt: r.arrivedAt,
    remindedAt: r.remindedAt,
  };
}

// POST /api/chai-requests  { name, chaiType?, cups?, sugar? }  — PUBLIC
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name, chaiType, cups, sugar } = req.body || {};
    const cleanName = String(name || '').trim();
    if (!cleanName) return res.status(400).json({ error: 'Please enter your name' });
    if (cleanName.length > 60) return res.status(400).json({ error: 'Name is too long' });

    // Only one chai at a time: while a request is still open (requested or brewing),
    // nobody can add another — they see that request's status instead.
    const inProgress = await ChaiRequest.findOne({ status: { $in: ['requested', 'brewing'] } }).sort({ createdAt: 1 });
    if (inProgress) {
      return res.status(409).json({
        error: `${inProgress.name} pela j kay didhu che`,
        request: publicView(inProgress),
      });
    }

    const n = Math.round(Number(cups) || 1);
    const doc = await ChaiRequest.create({
      name: cleanName,
      chaiType: CHAI_TYPES.includes(chaiType) ? chaiType : CHAI_TYPES[0],
      cups: Math.min(10, Math.max(1, n)),
      sugar: SUGARS.includes(sugar) ? sugar : 'Normal sugar',
    });
    res.status(201).json(publicView(doc));
  }),
);

// GET /api/chai-requests/active  — signed-in users (extension): open requests, oldest first
router.get(
  '/active',
  requireAuth,
  asyncHandler(async (req, res) => {
    const list = await ChaiRequest.find({ status: { $in: ['requested', 'brewing'] } }).sort({ createdAt: 1 }).limit(100);
    res.json(list.map(publicView));
  }),
);

// GET /api/chai-requests/current  — PUBLIC: the open (requested/brewing) request, oldest first, or null
router.get(
  '/current',
  asyncHandler(async (req, res) => {
    const doc = await ChaiRequest.findOne({ status: { $in: ['requested', 'brewing'] } }).sort({ createdAt: 1 });
    res.json(doc ? publicView(doc) : null);
  }),
);

// GET /api/chai-requests/:id  — PUBLIC (the id is an unguessable ObjectId held by the requester)
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const doc = await ChaiRequest.findById(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    res.json(publicView(doc));
  }),
);

// POST /api/chai-requests/:id/remind  — PUBLIC (requester): ask again, once, after 30 minutes
router.post(
  '/:id/remind',
  asyncHandler(async (req, res) => {
    // One atomic update, so a double tap or two tabs can only ever remind once.
    const updated = await ChaiRequest.findOneAndUpdate(
      {
        _id: req.params.id,
        status: { $ne: 'arrived' },
        remindedAt: null,
        createdAt: { $lte: new Date(Date.now() - REMIND_AFTER_MS) },
      },
      { $set: { remindedAt: new Date() } },
      { new: true },
    ).catch(() => null);
    if (updated) return res.json(publicView(updated));

    const doc = await ChaiRequest.findById(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });
    if (doc.remindedAt) return res.status(409).json({ error: 'Pachu yaad aapavi didhu che', request: publicView(doc) });
    if (doc.status === 'arrived') return res.status(400).json({ error: 'Chai aavi gai che' });
    return res.status(400).json({ error: '30 minute pachi yaad aapavi shakso' });
  }),
);

// PATCH /api/chai-requests/:id/status  { status }  — signed-in users only
router.patch(
  '/:id/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { status } = req.body || {};
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
    const doc = await ChaiRequest.findById(req.params.id).catch(() => null);
    if (!doc) return res.status(404).json({ error: 'Request not found' });

    doc.status = status;
    if (status === 'brewing' && !doc.brewingAt) doc.brewingAt = new Date();
    if (status === 'arrived') {
      if (!doc.brewingAt) doc.brewingAt = new Date();
      doc.arrivedAt = doc.arrivedAt || new Date();
    }
    doc.handledBy = req.user.name || req.user.email || '';
    await doc.save();
    res.json(publicView(doc));
  }),
);

module.exports = router;
