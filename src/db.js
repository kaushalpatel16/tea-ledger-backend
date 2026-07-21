'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

// Serialize `_id` -> `id` and drop mongo internals so the API shape stays
// identical to what the Angular frontend already expects.
function transform(doc, ret) {
  ret.id = ret._id.toString();
  delete ret._id;
  delete ret.__v;
  return ret;
}
const serialize = { virtuals: false, transform };

const transactionSchema = new Schema(
  {
    datetime: { type: Date, required: true, default: Date.now },
    beverageType: { type: String, enum: ['tea', 'coffee'], required: true },
    quantity: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '' },
  },
  { timestamps: true, toJSON: serialize, toObject: serialize },
);

const paymentSchema = new Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ['cash', 'upi', 'bank'], default: 'cash' },
    date: { type: Date, required: true, default: Date.now },
    notes: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: serialize, toObject: serialize },
);

const settingsSchema = new Schema(
  {
    teaPrice: { type: Number, default: 10 },
    coffeePrice: { type: Number, default: 15 },
    updatedAt: { type: Date, default: null },
  },
  { toJSON: serialize, toObject: serialize },
);

const Transaction = mongoose.model('Transaction', transactionSchema);
const Payment = mongoose.model('Payment', paymentSchema);
const Settings = mongoose.model('Settings', settingsSchema);

// Cache the connection promise so serverless invocations reuse one connection
// instead of opening a new one on every request.
let connPromise = null;

/** Connect to MongoDB Atlas using the URI from the environment. */
function connect() {
  if (connPromise) return connPromise;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    return Promise.reject(
      new Error(
        'MONGODB_URI is not set. On Vercel add it under Project → Settings → Environment Variables. Locally, put it in backend/.env.',
      ),
    );
  }

  mongoose.set('strictQuery', true);
  connPromise = mongoose
    .connect(uri, { dbName: process.env.MONGODB_DB || 'tea_ledger' })
    .then(() => mongoose.connection)
    .catch((err) => {
      connPromise = null; // allow a retry on the next request
      throw err;
    });
  return connPromise;
}

/** Return the singleton settings document, creating it with defaults if missing. */
async function getSettings() {
  let s = await Settings.findOne();
  if (!s) {
    s = await Settings.create({ teaPrice: 10, coffeePrice: 15, updatedAt: new Date() });
  }
  return s;
}

module.exports = { connect, mongoose, Transaction, Payment, Settings, getSettings };
