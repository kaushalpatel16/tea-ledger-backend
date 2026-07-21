'use strict';

const express = require('express');
const { User } = require('../db');
const { signToken, comparePassword, hashPassword, requireAuth } = require('../auth');
const { asyncHandler } = require('../helpers');

const router = express.Router();

// POST /api/auth/login  { email, password }
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const ok = await comparePassword(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    res.json({ token: signToken(user), user });
  }),
);

// GET /api/auth/me — current user from token
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.sub).catch(() => null);
    if (!user || !user.active) return res.status(401).json({ error: 'Not authenticated' });
    res.json(user);
  }),
);

// POST /api/auth/change-password  { currentPassword, newPassword }
// A user may change their own password only if they are an admin or have been
// granted the canChangePassword permission.
router.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password are required' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }
    const user = await User.findById(req.user.sub).catch(() => null);
    if (!user || !user.active) return res.status(401).json({ error: 'Not authenticated' });

    if (user.role !== 'admin' && !user.canChangePassword) {
      return res
        .status(403)
        .json({ error: 'You do not have permission to change your password. Contact an admin.' });
    }
    if (!(await comparePassword(currentPassword, user.passwordHash))) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    user.passwordHash = await hashPassword(newPassword);
    await user.save();
    res.json({ success: true });
  }),
);

module.exports = router;
