import assert from 'node:assert/strict';
import test from 'node:test';
import { messages, translateApiMessage } from '../src/i18n/messages.js';

function messageShape(value) {
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [
    key,
    child && typeof child === 'object' ? messageShape(child) : typeof child,
  ]));
}

test('English and Hindi catalogs contain matching message keys', () => {
  assert.deepEqual(messageShape(messages.en), messageShape(messages.hi));
});

test('known API messages and dynamic centre counts are translated', () => {
  assert.equal(translateApiMessage('Select an active crop', 'hi', 'fallback'), 'सक्रिय फसल चुनें');
  assert.equal(
    translateApiMessage('3 otherwise eligible centre(s) were excluded because their coordinates are missing.', 'hi', 'fallback'),
    'निर्देशांक न होने के कारण 3 अन्य योग्य केंद्रों को शामिल नहीं किया गया।',
  );
  assert.equal(translateApiMessage('Select an active crop', 'en', 'fallback'), 'Select an active crop');
  assert.equal(translateApiMessage('Unmapped server response', 'hi', 'अन्य त्रुटि'), 'अन्य त्रुटि');
});

test('stored notices follow the language when it changes', () => {
  const english = 'Could not load your bookings.';
  const hindi = translateApiMessage(english, 'hi', 'त्रुटि');
  assert.equal(translateApiMessage(hindi, 'en', english), english);
});
