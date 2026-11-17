'use strict';

const express = require('express');
const { Vendor, Transaction, Payment } = require('../db');
const { requireAdmin } = require('../auth');
const { asyncHandler, isValidMobile, round2 } = require('../helpers');

const router = express.Router();

const MOBILE_MSG = 'Enter a valid mobile number (10–15 digits)';
const PRICE_MSG = 'Tea price and coffee price must be numbers of 0 or more';

/** Parse a price; returns null when missing/invalid/negative. */
function parsePrice(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? round2(n) : null;
}

// GET /api/vendors — alphabetical. Any signed-in user may read (needed to pick a vendor).
router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await Vendor.find().sort({ name: 1 }));
  }),
);

// POST /api/vendors  { name, mobile } — admin only
router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { name, mobile, teaPrice, coffeePrice } = req.body || {};
    if (!name || !String(name).trim() || !mobile) {
      return res.status(400).json({ error: 'Vendor name and mobile number are required' });
    }
    if (!isValidMobile(mobile)) return res.status(400).json({ error: MOBILE_MSG });
    const tea = parsePrice(teaPrice);
    const coffee = parsePrice(coffeePrice);
    if (tea === null || coffee === null) return res.status(400).json({ error: PRICE_MSG });
    const vendor = await Vendor.create({
      name: String(name).trim(),
      mobile: String(mobile).trim(),
      teaPrice: tea,
      coffeePrice: coffee,
    });
    res.status(201).json(vendor);
  }),
);

// PUT /api/vendors/:id — admin only
router.put(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { name, mobile, teaPrice, coffeePrice } = req.body || {};
    const vendor = await Vendor.findById(req.params.id).catch(() => null);
    if (!vendor) return res.status(404).json({ error: 'Vendor not found' });
    if (name !== undefined) vendor.name = String(name).trim();
    if (mobile !== undefined) vendor.mobile = String(mobile).trim();
    if (teaPrice !== undefined) {
      const n = parsePrice(teaPrice);
      if (n === null) return res.status(400).json({ error: PRICE_MSG });
      vendor.teaPrice = n;
    }
    if (coffeePrice !== undefined) {
      const n = parsePrice(coffeePrice);
      if (n === null) return res.status(400).json({ error: PRICE_MSG });
      vendor.coffeePrice = n;
    }
    if (!vendor.name || !vendor.mobile) {
      return res.status(400).json({ error: 'Vendor name and mobile number are required' });
    }
    if (!isValidMobile(vendor.mobile)) return res.status(400).json({ error: MOBILE_MSG });
    await vendor.save();
    res.json(vendor);
  }),
);

// DELETE /api/vendors/:id — admin only; blocked while the vendor has entries or payments.
router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const vendor = await Vendor.findById(req.params.id).catch(() => null);
    if (!vendor) return res.status(404).json({ error: 'Vendor not found' });
    const [txCount, payCount] = await Promise.all([
      Transaction.countDocuments({ vendor: vendor._id }),
      Payment.countDocuments({ vendor: vendor._id }),
    ]);
    if (txCount > 0 || payCount > 0) {
      return res.status(409).json({
        error: `Cannot delete ${vendor.name}: ${txCount} entr${txCount === 1 ? 'y' : 'ies'} and ${payCount} payment${payCount === 1 ? '' : 's'} are linked to this vendor.`,
      });
    }
    await vendor.deleteOne();
    res.json({ success: true, id: req.params.id });
  }),
);

module.exports = router;
