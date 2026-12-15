import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { divideDecimal, multiplyDecimal, subtractDecimal } from '../utils/decimal.js';

describe('procurement calculations', () => {
  it('calculates net weight and quintal conversion', () => {
    assert.equal(subtractDecimal('5200', '200'), '5000');
    assert.equal(divideDecimal('5000', '100'), '50');
  });

  it('calculates gross and remaining payable amounts', () => {
    const gross = multiplyDecimal('50', '2450');
    assert.equal(gross, '122500');
    assert.equal(subtractDecimal(gross, '500'), '122000');
    assert.equal(subtractDecimal('122000', '30000'), '92000');
  });

  it('rejects tare weights greater than gross weight through decimal comparison', () => {
    const tare = '5201';
    const gross = '5200';
    assert.equal(subtractDecimal(gross, tare), '-1');
  });
});
