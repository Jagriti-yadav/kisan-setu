import test from 'node:test';
import assert from 'node:assert/strict';
import { localizedField, localizedName, searchableNameText } from '../src/utils/localizedNames.js';

test('localizedField prefers Hindi only when available and language is Hindi', () => {
  assert.equal(localizedField('Wheat', 'गेहूं', 'hi'), 'गेहूं');
  assert.equal(localizedField('Wheat', 'गेहूं', 'en'), 'Wheat');
  assert.equal(localizedField('Wheat', '', 'hi'), 'Wheat');
  assert.equal(localizedField('', 'गेहूं', 'en'), 'गेहूं');
});

test('localizedName reads name/nameHi and flattened queue fields', () => {
  assert.equal(localizedName({ name: 'Wheat', nameHi: 'गेहूं' }, 'hi'), 'गेहूं');
  assert.equal(localizedName({ cropName: 'Wheat', cropNameHi: 'गेहूं' }, 'hi'), 'गेहूं');
  assert.equal(localizedName({ centreName: 'Centre', centreNameHi: 'केंद्र' }, 'hi'), 'केंद्र');
  assert.equal(localizedName(null, 'hi'), '');
});

test('searchableNameText includes English and Hindi values for filtering', () => {
  assert.equal(
    searchableNameText({ name: 'Wheat', nameHi: 'गेहूं' }, 'WHT'),
    'wheat गेहूं wht',
  );
});
