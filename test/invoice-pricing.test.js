'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

function order(items, coupon) {
  const totals = pricing.computeTotals(items, coupon || '');
  return {
    id: 1,
    date: '01/01/2022',
    status: 'completed',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    items: items.map((item) => ({
      id: item.id,
      sku: item.sku || 'TEST-001',
      name: item.name || 'Test product',
      hsn: item.hsn,
      price: item.price,
      qty: item.qty
    })),
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('invoice uses the checkout HSN slab when the saved line has no gstRate', () => {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  const recordedOrder = order(items);

  const checkout = pricing.computeTotals(items, '');
  const printedInvoice = invoice.computeInvoiceFigures(recordedOrder);

  assert.equal(checkout.tax, 5);
  assert.equal(checkout.total, 105);
  assert.equal(printedInvoice.rows[0].gstPercent, 5);
  assert.equal(printedInvoice.tax, 5);
  assert.equal(printedInvoice.total, 105);
});

test('invoice matches checkout coupon discount, HSN GST, and coupon cap', () => {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 3000, qty: 1 }];
  const recordedOrder = order(items, 'WELCOME');

  const checkout = pricing.computeTotals(items, 'WELCOME');
  const printedInvoice = invoice.computeInvoiceFigures(recordedOrder);

  assert.equal(checkout.discount, 100);
  assert.equal(checkout.tax, 145);
  assert.equal(checkout.total, 3045);
  assert.equal(printedInvoice.rows[0].gstPercent, 5);
  assert.equal(printedInvoice.tax, 145);
  assert.equal(printedInvoice.discount, 100);
  assert.equal(printedInvoice.total, 3045);
});

test('invoice respects an explicit zero gstRate', () => {
  const items = [{ id: 1, name: 'Zero-rated item', hsn: 'unknown', price: 100, qty: 1 }];
  const recordedOrder = order(items);
  recordedOrder.items[0].gstRate = 0;

  const checkoutRate = require('../lib/tax').getRateForItem({ gstRate: 0 });
  const printedInvoice = invoice.computeInvoiceFigures(recordedOrder);

  assert.equal(checkoutRate, 0);
  assert.equal(printedInvoice.rows[0].gstPercent, 0);
  assert.equal(printedInvoice.tax, 0);
});

test('invoice figures match the totals calculated for the amount recorded at checkout', () => {
  const items = [
    { id: 8, name: 'Assam CTC Masala Chai', hsn: '0902', price: 140, qty: 2 },
    { id: 2, name: 'Unpolished Toor Dal', hsn: '0713', price: 165, qty: 2 }
  ];
  const recordedOrder = order(items);

  const checkout = pricing.computeTotals(items, '');
  const printedInvoice = invoice.computeInvoiceFigures(recordedOrder);

  assert.equal(printedInvoice.subtotal, checkout.subtotal);
  assert.equal(printedInvoice.discount, checkout.discount);
  assert.equal(printedInvoice.tax, checkout.tax);
  assert.equal(printedInvoice.total, checkout.total);
  assert.deepEqual(
    printedInvoice.rows.map((row) => ({ gstPercent: row.gstPercent, lineTax: row.lineTax })),
    checkout.lines.map((line) => ({ gstPercent: line.gstPercent, lineTax: line.tax }))
  );
});
