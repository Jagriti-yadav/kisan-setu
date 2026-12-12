import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectAddress, getCurrentCoordinates } from '../src/utils/location.js';

function failingGeolocation(code) {
  return {
    getCurrentPosition(success, failure) {
      failure({ code });
    },
  };
}

describe('farmer location detection', () => {
  it('explains permission denial, unavailable location, and timeout', async () => {
    const cases = [
      [1, /permission was denied/i],
      [2, /location is unavailable/i],
      [3, /timed out/i],
    ];
    for (const [code, message] of cases) {
      await assert.rejects(getCurrentCoordinates(failingGeolocation(code)), message);
    }
  });

  it('keeps coordinates available when reverse geocoding fails', async () => {
    const result = await detectAddress({
      geolocation: {
        getCurrentPosition(success) {
          success({ coords: { latitude: 26.85, longitude: 80.95 } });
        },
      },
      fetchImpl: async () => { throw new Error('Network unavailable'); },
    });

    assert.deepEqual(result.coordinates, { latitude: 26.85, longitude: 80.95 });
    assert.deepEqual(result.address, {});
    assert.equal(result.lookupFailed, true);
  });

  it('uses only address fields returned by the reverse-geocoding service', async () => {
    const result = await detectAddress({
      geolocation: {
        getCurrentPosition(success) {
          success({ coords: { latitude: 26.85, longitude: 80.95 } });
        },
      },
      fetchImpl: async (url) => {
        assert.match(url, /nominatim\.openstreetmap\.org\/reverse/);
        return {
          ok: true,
          json: async () => ({
            address: {
              house_number: '12',
              road: 'Main Road',
              village: 'Example Village',
              county: 'Example District',
              state: 'Uttar Pradesh',
              postcode: '226001',
            },
          }),
        };
      },
    });

    assert.deepEqual(result.address, {
      line1: '12 Main Road',
      village: 'Example Village',
      district: 'Example District',
      state: 'Uttar Pradesh',
      pinCode: '226001',
    });
    assert.equal(result.lookupFailed, false);
  });
});
