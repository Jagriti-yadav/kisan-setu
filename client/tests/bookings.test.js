import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bookingPrefill,
  formatWaitTime,
  recommendationBookingUrl,
} from '../src/utils/bookings.js';

describe('queue wait time formatting', () => {
  it('formats minute and hour estimates and handles unavailable estimates', () => {
    assert.equal(formatWaitTime(30), '30 minutes');
    assert.equal(formatWaitTime(80), '1 hour 20 minutes');
    assert.equal(formatWaitTime(60), '1 hour');
    assert.equal(formatWaitTime(null), '—');
  });

  describe('recommendation booking preselection', () => {
    it('passes the centre, crop, and quantity into the existing booking page', () => {
      const url = recommendationBookingUrl({
        centreId: 'centre-123',
        cropId: 'crop-456',
        quantity: 50,
      });
      const [, query] = url.split('?');
      assert.deepEqual(bookingPrefill(new URLSearchParams(query)), {
        centreId: 'centre-123',
        cropId: 'crop-456',
        estimatedQuantity: '50',
      });
    });
  });
});
