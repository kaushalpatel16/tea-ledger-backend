'use strict';

const express = require('express');
const { User } = require('../db');
const { hashPassword, requireAuth, requireAdmin } = require('../auth');
const { asyncHandler } = require('../helpers');

const router = express.Router();

// All user-management endpoints require an authenticated admin.
router.use(requireAuth, requireAdmin);

// GET /api/users
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const list = await User.find().sort({ createdAt: -1 });
    res.json(list);
  }),
);

// POST /api/users  { name, email, password, role, active }
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name, email, password, role, active, canChangePassword, canManageContacts } =
      req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required' });
    }
    const cleanEmail = String(email).toLowerCase().trim();
    if (await User.findOne({ email: cleanEmail })) {
      return res.status(409).json({ error: 'A user with this email already exists' });
    }
    const user = await User.create({
      name: String(name).trim(),
      email: cleanEmail,
      passwordHash: await hashPassword(password),
      role: role === 'admin' ? 'admin' : 'member',
      active: active !== false,
      canChangePassword: canChangePassword !== false,
      canManageContacts: canManageContacts !== false,
    });
    res.status(201).json(user);
  }),
);

// PUT /api/users/:id  { name?, email?, password?, role?, active? }
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const { name, email, password, role, active, canChangePassword, canManageContacts } =
      req.body || {};
    const user = await User.findById(req.params.id).catch(() => null);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (name !== undefined) user.name = String(name).trim();
    if (canChangePassword !== undefined) user.canChangePassword = !!canChangePassword;
    if (canManageContacts !== undefined) user.canManageContacts = !!canManageContacts;
    if (email !== undefined) {
      const cleanEmail = String(email).toLowerCase().trim();
      const other = await User.findOne({ email: cleanEmail, _id: { $ne: user._id } });
      if (other) return res.status(409).json({ error: 'A user with this email already exists' });
      user.email = cleanEmail;
    }
    if (role !== undefined) user.role = role === 'admin' ? 'admin' : 'member';
    if (active !== undefined) user.active = !!active;
    if (password) user.passwordHash = await hashPassword(password);

    // Never leave the system without an active admin.
    if (user.role !== 'admin' || user.active === false) {
      const otherAdmins = await User.countDocuments({
        role: 'admin',
        active: true,
        _id: { $ne: user._id },
      });
      if (otherAdmins === 0) {
        return res.status(400).json({ error: 'There must be at least one active admin' });
      }
    }

    await user.save();
    res.json(user);
  }),
);

// DELETE /api/users/:id
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (req.user.sub === req.params.id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }
    const user = await User.findById(req.params.id).catch(() => null);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.role === 'admin') {
      const admins = await User.countDocuments({ role: 'admin', active: true });
      if (admins <= 1) return res.status(400).json({ error: 'Cannot delete the last admin' });
    }
    await user.deleteOne();
    res.json({ success: true, id: req.params.id });
  }),
);

module.exports = router;
