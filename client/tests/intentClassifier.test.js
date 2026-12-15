import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyFarmerQuestion, normalizeQuestion } from '../src/assistant/intentClassifier.js';

const examples = [
  ['Mujhe slot book karna hai.', 'book-slot'],
  ['How do I book a slot?', 'book-slot'],
  ['मेरे लिए स्लॉट बुक करें', 'book-slot'],
  ['Meri booking ka status kya hai?', 'booking-status'],
  ['What is the status of my booking?', 'booking-status'],
  ['मेरी बुकिंग की स्थिति क्या है?', 'booking-status'],
  ['Mera token number kya hai?', 'token-queue'],
  ['Show my estimated queue wait time', 'token-queue'],
  ['मेरी कतार में कितने किसान आगे हैं?', 'token-queue'],
  ['Mere aas paas centre dikhao', 'nearby-centres'],
  ['Find nearby procurement centers', 'nearby-centres'],
  ['मेरे पास के खरीद केंद्र दिखाएँ', 'nearby-centres'],
  ['What is the crop procurement rate?', 'crop-rates'],
  ['Gehu ka sarkari rate kya hai?', 'crop-rates'],
  ['फसल की खरीद दर बताइए', 'crop-rates'],
  ['Show my pending payment', 'pending-payment'],
  ['Kitna paisa baki hai?', 'pending-payment'],
  ['Payment status dikhao', 'payment-history'],
  ['Payment kab milegi?', 'payment-history'],
  ['मेरा बाकी भुगतान दिखाएँ', 'pending-payment'],
  ['मेरे भुगतान का हिसाब बताइए', 'payment-history'],
  ['Compare mandi prices', 'compare-market-prices'],
  ['मंडी भाव की तुलना करें', 'compare-market-prices'],
  ['Mandi ka bhav compare karo', 'compare-market-prices'],
  ['How do I use KisanSetu?', 'usage-help'],
  ['मुझे किसानसेतु चलाना समझाएँ', 'usage-help'],
];

test('classifies English, Hindi, and Hinglish farmer questions', () => {
  for (const [question, expectedIntent] of examples) {
    assert.equal(classifyFarmerQuestion(question), expectedIntent, question);
  }
});

test('normalizes case, punctuation, and repeated whitespace without removing Hindi words', () => {
  assert.equal(normalizeQuestion('  HOW   do I BOOK a SLOT?!  '), 'how do i book a slot');
  assert.equal(normalizeQuestion('मेरी बुकिंग—स्थिति'), 'मेरी बुकिंग स्थिति');
});

test('returns no intent for empty or unsupported questions', () => {
  assert.equal(classifyFarmerQuestion('   '), null);
  assert.equal(classifyFarmerQuestion(''), null);
  assert.equal(classifyFarmerQuestion('What will the weather be next month?'), null);
});
