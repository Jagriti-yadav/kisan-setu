const intentPatterns = [
  {
    intent: 'compare-market-prices',
    patterns: [
      /\b(compare|comparison|mandi|market)\b.*\b(price|prices|rate|rates|bhav|bhaav)\b/,
      /\b(price|prices|rate|rates|bhav|bhaav)\b.*\b(compare|comparison|mandi|market)\b/,
      /मंडी.*(भाव|दाम|तुलना|रेट)/,
      /(भाव|दाम|रेट).*(तुलना|मंडी)/,
    ],
  },
  {
    intent: 'payment-history',
    patterns: [
      /\b(payment|payments|paid|payout|balance|dues|pending amount|money)\b/,
      /\b(paisa|paise|bhugtan|baki|baaki)\b/,
      /(भुगतान|पैसा|राशि|बाकी|बकाया)/,
    ],
  },
  {
    intent: 'token-queue',
    patterns: [
      /\b(token|queue|waiting time|wait time|farmers ahead|turn number)\b/,
      /\b(mera|meri|my)\b.*\b(token|queue)\b/,
      /(टोकन|कतार|प्रतीक्षा|कितने किसान|किसका नंबर)/,
    ],
  },
  {
    intent: 'booking-status',
    patterns: [
      /\b(booking|booked|reservation)\b.*\b(status|state|confirmed|cancelled|cancelled)\b/,
      /\b(status|state)\b.*\b(booking|booked|reservation)\b/,
      /(बुकिंग|बुकिंग का).*(स्थिति|स्टेटस|पक्का|रद्द)/,
      /(स्थिति|स्टेटस).*(बुकिंग)/,
    ],
  },
  {
    intent: 'book-slot',
    patterns: [
      /\b(book|booking|reserve|schedule)\b.*\b(slot|appointment|time)\b/,
      /\b(slot|appointment)\b.*\b(book|booking|reserve|karna|chahiye)\b/,
      /(स्लॉट|समय).*(बुक|बुकिंग|आरक्षित)/,
      /(बुक|बुकिंग).*(स्लॉट|समय)/,
    ],
  },
  {
    intent: 'nearby-centres',
    patterns: [
      /\b(nearby|near me|nearest|around me|find|show|locate)\b.*\b(centre|center|centres|centers|procurement)\b/,
      /\b(centre|center|centres|centers)\b.*\b(near|nearby|nearest|aas paas|around me)\b/,
      /\b(aas paas|paas ke|nearby)\b/,
      /(पास के|आस.?पास|नज़दीक|नजदीक).*(केंद्र|सेंटर)/,
      /(केंद्र|सेंटर).*(पास|आस.?पास|नज़दीक|नजदीक)/,
    ],
  },
  {
    intent: 'crop-rates',
    patterns: [
      /\b(crop|procurement|government|sarkari|approved)\b.*\b(rate|rates|price|prices|msp)\b/,
      /\b(rate|rates|msp)\b.*\b(crop|procurement|wheat|rice|maize)\b/,
      /\b(fasal|kharid)\b.*\b(rate|bhav|bhaav|daam)\b/,
      /(फसल|खरीद).*(दर|भाव|दाम|एमएसपी)/,
      /(दर|भाव|दाम|एमएसपी).*(फसल|खरीद)/,
    ],
  },
  {
    intent: 'usage-help',
    patterns: [
      /\b(how|help|guide|explain|use|using)\b.*\b(use|kisansetu|book|app|website)?\b/,
      /\b(kisansetu|app|website)\b.*\b(help|guide|use|work)\b/,
      /(कैसे|मदद|समझाएँ|समझाओ|चलाएँ|उपयोग)/,
    ],
  },
];

export function normalizeQuestion(input) {
  return String(input ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyFarmerQuestion(input) {
  const normalized = normalizeQuestion(input);
  if (!normalized) return null;

  return intentPatterns.find(({ patterns }) => patterns.some((pattern) => pattern.test(normalized)))?.intent || null;
}
