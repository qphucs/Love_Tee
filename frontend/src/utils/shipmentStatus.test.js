import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveShipmentProgress } from './shipmentStatus.js';

test('resolveShipmentProgress: a pending order has not started any step', () => {
  const result = resolveShipmentProgress({ invoiceStatus: 'pending', shippingStatus: 'pending' });

  assert.equal(result.currentStep, 0);
  assert.equal(result.activeStepKey, 'pending');
  assert.equal(result.statusText, 'Chờ xác nhận');
  assert.ok(result.steps.every((step) => step.status === 'upcoming'));
});

test('resolveShipmentProgress: confirmed/processing order is at Step 1 (Processing)', () => {
  const result = resolveShipmentProgress({
    invoiceStatus: 'confirmed',
    shippingStatus: 'processing',
  });

  assert.equal(result.currentStep, 1);
  assert.equal(result.activeStepKey, 'processing');
  assert.equal(result.isCancelled, false);
  assert.equal(result.steps[0].status, 'active');
  assert.equal(result.steps[1].status, 'upcoming');
  assert.equal(result.steps[2].status, 'upcoming');
});

test('resolveShipmentProgress: shipping order resolves to Step 2 (Shipped)', () => {
  const result = resolveShipmentProgress({
    invoiceStatus: 'shipping',
    shippingStatus: 'shipped',
  });

  assert.equal(result.currentStep, 2);
  assert.equal(result.activeStepKey, 'shipped');
  assert.equal(result.isCancelled, false);
  assert.equal(result.steps[0].status, 'completed');
  assert.equal(result.steps[1].status, 'active');
  assert.equal(result.steps[2].status, 'upcoming');
});

test('resolveShipmentProgress: delivered/completed order resolves to Step 3 (Delivered)', () => {
  const result = resolveShipmentProgress({
    invoiceStatus: 'completed',
    shippingStatus: 'delivered',
  });

  assert.equal(result.currentStep, 3);
  assert.equal(result.activeStepKey, 'delivered');
  assert.equal(result.isCancelled, false);
  assert.equal(result.progressPercent, 100);
  assert.equal(result.steps[0].status, 'completed');
  assert.equal(result.steps[1].status, 'completed');
  assert.equal(result.steps[2].status, 'active');
});

test('resolveShipmentProgress: cancelled order resolves to isCancelled = true', () => {
  const result = resolveShipmentProgress({
    invoiceStatus: 'cancelled',
  });

  assert.equal(result.isCancelled, true);
  assert.equal(result.currentStep, 0);
});
