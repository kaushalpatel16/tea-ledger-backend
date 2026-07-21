'use strict';

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { connect } = require('./db');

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

app.use('/api/settings', require('./routes/settings'));
app.use('/api/transactions', require('./routes/transactions'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api', require('./routes/analytics')); // /api/dashboard, /api/reports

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
