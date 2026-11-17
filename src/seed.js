'use strict';

/**
 * Populate MongoDB Atlas with ~2 months of realistic sample data.
 * Usage: node src/seed.js   (clears the existing collections first)
 */

require('dotenv').config();

const { connect, mongoose, Transaction, Payment, Settings, Vendor } = require('./db');
const { deriveTransaction } = require('./helpers');

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

const TEA_PRICE = 10;
const COFFEE_PRICE = 15;

async function run() {
  await connect();

  await Promise.all([
    Transaction.deleteMany({}),
    Payment.deleteMany({}),
    Settings.deleteMany({}),
    Vendor.deleteMany({}),
  ]);

  const vendors = await Vendor.insertMany([
    { name: 'Ramesh Tea Stall', mobile: '9876543210', teaPrice: 10, coffeePrice: 15 },
    { name: 'Sai Chai Point', mobile: '9123456780', teaPrice: 12, coffeePrice: 18 },
  ]);

  await Settings.create({ teaPrice: TEA_PRICE, coffeePrice: COFFEE_PRICE, updatedAt: new Date() });

  const now = new Date();
  const notesPool = ['', '', '', 'guest visit', 'extra sugar', 'meeting', 'client came over'];
  const txDocs = [];

  for (let d = 60; d >= 0; d--) {
    const day = new Date(now);
    day.setDate(now.getDate() - d);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    if (weekend && Math.random() < 0.6) continue;

    const entries = rand(1, 3);
    for (let e = 0; e < entries; e++) {
      const beverageType = Math.random() < 0.68 ? 'tea' : 'coffee';
      const quantity = beverageType === 'tea' ? rand(3, 12) : rand(1, 5);
      const vendor = pick(vendors);
      const unitPrice = beverageType === 'tea' ? vendor.teaPrice : vendor.coffeePrice;
      const dt = new Date(day);
      dt.setHours(rand(9, 18), rand(0, 59), 0, 0);

      const derived = deriveTransaction({ beverageType, quantity, unitPrice });
      txDocs.push({ ...derived, vendor: vendor._id, datetime: dt, notes: pick(notesPool) });
    }
  }
  await Transaction.insertMany(txDocs);

  const methods = ['cash', 'upi', 'bank'];
  const payDocs = [];
  for (let i = 2; i >= 1; i--) {
    const pd = new Date(now);
    pd.setMonth(now.getMonth() - i, 5);
    payDocs.push({
      vendor: pick(vendors)._id,
      amount: rand(600, 1200),
      paymentMethod: pick(methods),
      date: pd,
      notes: 'Monthly settlement',
    });
  }
  await Payment.insertMany(payDocs);

  console.log(`Seeded ${txDocs.length} transactions and ${payDocs.length} payments.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
