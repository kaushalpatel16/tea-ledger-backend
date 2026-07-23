'use strict';

const express = require('express');
const { Contact } = require('../db');
const { asyncHandler } = require('../helpers');

const router = express.Router();

// GET /api/contacts — alphabetical
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const list = await Contact.find().sort({ name: 1 });
    res.json(list);
  }),
);

// POST /api/contacts  { name, phone }
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name, phone } = req.body || {};
    if (!name || !phone) {
      return res.status(400).json({ error: 'Name and phone number are required' });
    }
    const contact = await Contact.create({
      name: String(name).trim(),
      phone: String(phone).trim(),
    });
    res.status(201).json(contact);
  }),
);

// PUT /api/contacts/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const { name, phone } = req.body || {};
    const contact = await Contact.findById(req.params.id).catch(() => null);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });
    if (name !== undefined) contact.name = String(name).trim();
    if (phone !== undefined) contact.phone = String(phone).trim();
    if (!contact.name || !contact.phone) {
      return res.status(400).json({ error: 'Name and phone number are required' });
    }
    await contact.save();
    res.json(contact);
  }),
);

// DELETE /api/contacts/:id
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const contact = await Contact.findByIdAndDelete(req.params.id).catch(() => null);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });
    res.json({ success: true, id: req.params.id });
  }),
);

module.exports = router;
