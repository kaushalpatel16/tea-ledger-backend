'use strict';

// Vercel serverless entry point. An Express app is a valid (req, res) handler,
// so we simply export it. All routes are handled inside src/app.js.
module.exports = require('../src/app');
