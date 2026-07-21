'use strict';

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

function jwtSecret() {
  return process.env.JWT_SECRET || 'dev-insecure-secret-change-me';
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, name: user.name },
    jwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES || '7d' },
  );
}

function verifyToken(token) {
  return jwt.verify(token, jwtSecret());
}

function hashPassword(pw) {
  return bcrypt.hash(String(pw), 10);
}

function comparePassword(pw, hash) {
  return bcrypt.compare(String(pw), hash);
}

/** Express middleware: require a valid Bearer token; attaches req.user. */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.user = verifyToken(token);
    next();
  } catch (_) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/** Express middleware: require the authenticated user to be an admin. */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

module.exports = {
  signToken,
  verifyToken,
  hashPassword,
  comparePassword,
  requireAuth,
  requireAdmin,
};
