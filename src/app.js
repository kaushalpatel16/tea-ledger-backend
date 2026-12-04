'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { connect } = require('./db');
const { requireAuth } = require('./auth');

const app = express();

app.use(cors());
app.use(express.json());

// Health check — works even if the DB is unreachable (handy for debugging).
app.get('/api/health', (req, res) => res.json({ ok: true, service: 'tea-ledger' }));

// Ensure a (cached) DB connection before handling data routes. This works both
// for a long-running local server and for serverless invocations on Vercel.
app.use('/api', async (req, res, next) => {
  try {
    await connect();
    next();
  } catch (err) {
    next(err);
  }
});

// Public auth endpoints (login). /me is protected inside the router.
app.use('/api/auth', require('./routes/auth'));

// Chai requests: creating/viewing is public (no login); changing status needs auth
// (enforced per-route inside the router).
app.use('/api/chai-requests', require('./routes/chai'));

// User management (admin only — enforced inside the router).
app.use('/api/users', require('./routes/users'));

// Everything else requires a logged-in user.
app.use('/api/settings', requireAuth, require('./routes/settings'));
app.use('/api/contacts', requireAuth, require('./routes/contacts'));
app.use('/api/vendors', requireAuth, require('./routes/vendors'));
app.use('/api/transactions', requireAuth, require('./routes/transactions'));
app.use('/api/payments', requireAuth, require('./routes/payments'));
app.use('/api', requireAuth, require('./routes/analytics')); // /api/dashboard, /api/reports

// Fallback 404 for unknown API routes.
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Central error handler.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // eslint-disable-next-line no-console
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
