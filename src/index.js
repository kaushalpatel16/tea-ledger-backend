'use strict';

// Local development entry point: connect to MongoDB, then start a normal server.
// (On Vercel the app is served from api/index.js as a serverless function.)

require('dotenv').config();

const app = require('./app');
const { connect } = require('./db');

const PORT = process.env.PORT || 3000;

connect()
  .then(() => {
    // eslint-disable-next-line no-console
    console.log('Connected to MongoDB');
    app.listen(PORT, () => {
      // eslint-disable-next-line no-console
      console.log(`Tea Ledger API running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('Failed to start — MongoDB connection error:\n ', err.message);
    process.exit(1);
  });
