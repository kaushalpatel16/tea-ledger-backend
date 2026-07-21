'use strict';

const express = require('express');
const { getSettings } = require('../db');
const { num, round2, asyncHandler } = require('../helpers');

const router = express.Router();

// GET /api/settings
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const s = await getSettings();
    res.json(s);
  }),
);

// PUT /api/settings  { teaPrice, coffeePrice }
router.put(
  '/',
  asyncHandler(async (req, res) => {
    const { teaPrice, coffeePrice } = req.body || {};
    const s = await getSettings();
    if (teaPrice !== undefined) s.teaPrice = round2(Math.max(0, num(teaPrice, s.teaPrice)));
    if (coffeePrice !== undefined)
      s.coffeePrice = round2(Math.max(0, num(coffeePrice, s.coffeePrice)));
    s.updatedAt = new Date();
    await s.save();
    res.json(s);
  }),
);

module.exports = router;
