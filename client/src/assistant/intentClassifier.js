const intentPatterns = [
  {
    intent: 'compare-market-prices',
    patterns: [
      /\b(compare|comparison|mandi|market|bhav|bhaav)\b.*\b(price|prices|rate|rates|bhav|bhaav|daam|dam)\b/,
      /\b(price|prices|rate|rates|bhav|bhaav|daam|dam)\b.*\b(compare|comparison|mandi|market|bhav|bhaav)\b/,
      /\b(mandi|market)\b.*\b(bhav|bhaav|daam|dam|price|rate)\b/,
      /\b(bhav|bhaav|daam|dam|price|rate)\b.*\b(mandi|market)\b/,
      /(मंडी|बाज़ार).*(भाव|दाम|रेट|तुलना)/,
      /(भाव|दाम|रेट).*(तुलना|मंडी|बाज़ार)/,
      /मंडी.*(भाव|दाम)/,
    ],
  },
  {
    intent: 'pending-payment',
    patterns: [
      /\b(pending|due|remaining|outstanding)\b.*\b(payment|payments|amount|balance|money|paisa|paise)\b/,
      /\b(payment|payments|amount|balance|money|paisa|paise)\b.*\b(pending|due|remaining|outstanding)\b/,
      /\b(baki|baaki|bacha|due)\b.*\b(paisa|paise|payment|amount|rupee|rupaye)\b/,
      /\b(paisa|paise|payment|amount|rupee|rupaye)\b.*\b(baki|baaki|bacha|due|pending)\b/,
      /(बाकी|बकाया|बचा).*(पैसा|राशि|भुगतान|पेमेंट)/,
      /(पैसा|राशि|भुगतान|पेमेंट).*(बाकी|बकाया|बचा)/,
      /payment.*(pending|due|remaining)/,
      /pending.*payment/,
    ],
  },
  {
    intent: 'payment-history',
    patterns: [
      /\b(payment|payments|paid|payout|balance|dues|money)\b/,
      /\b(paisa|paise|bhugtan|baki|baaki)\b/,
      /(भुगतान|पेमेंट|पैसा|पैसे|राशि|बाकी|बकाया)/,
    ],
  },
  {
    intent: 'token-queue',
    patterns: [
      /\b(token|queue|waiting time|wait time|farmers ahead|turn number|line|number)\b/,
      /\b(mera|meri|my)\b.*\b(token|queue|number|line)\b/,
      /\b(token|queue|number)\b.*\b(mera|meri|my|status|kahan|position)\b/,
      /(टोकन|कतार|प्रतीक्षा|कितने किसान|किसका नंबर|लाइन)/,
      /(मेरा|मेरी).*(टोकन|नंबर|कतार|लाइन)/,
    ],
  },
  {
    intent: 'booking-status',
    patterns: [
      /\b(booking|booked|reservation)\b.*\b(status|state|details|confirmed|cancelled|cancel)\b/,
      /\b(status|state|details)\b.*\b(booking|booked|reservation)\b/,
      /\b(mera|meri|my)\b.*\b(booking|bookings|reservation)\b/,
      /\b(booking|bookings)\b.*\b(mera|meri|my|list|details|status)\b/,
      /(बुकिंग|आरक्षण).*(स्थिति|स्टेटस|पक्का|रद्द|विवरण)/,
      /(स्थिति|स्टेटस).*(बुकिंग|आरक्षण)/,
      /(मेरी|मेरा).*(बुकिंग|आरक्षण)/,
    ],
  },
  {
    intent: 'book-slot',
    patterns: [
      /\b(book|booking|reserve|schedule)\b.*\b(slot|appointment|time|date)\b/,
      /\b(slot|appointment)\b.*\b(book|booking|reserve|karna|chahiye|chahiye hai)\b/,
      /\b(book|booking)\s+(karna|karni|chahiye|chahiye hai|how|kese|kaise)\b/,
      /\b(slot|time)\s+(book|reserve|book karna|book karni)\b/,
      /(स्लॉट|समय|तारीख).*(बुक|बुकिंग|आरक्षित|करना|चाहिए)/,
      /(बुक|बुकिंग).*(स्लॉट|समय|तारीख|करना|चाहिए)/,
    ],
  },
  {
    intent: 'nearby-centres',
    patterns: [
      /\b(nearby|near me|nearest|around me|find|show|locate|closest|kendra|centre|center|centres|centers|procurement)\b.*\b(centre|center|centres|centers|kendra|procurement|near|nearby|nearest|around|find|show|locate)\b/,
      /\b(centre|center|centres|centers|kendra)\b.*\b(near|nearby|nearest|aas paas|around me|closest|find|show|locate)\b/,
      /\b(aas paas|paas ke|nearby|nearest|closest)\b/,
      /\b(procurement centre|kisan centre|kendra)\b/,
      /(पास के|आस.?पास|नज़दीक|नजदीक|करीब).*(केंद्र|सेंटर|केंद्र)/,
      /(केंद्र|सेंटर).*(पास|आस.?पास|नज़दीक|नजदीक|करीब)/,
    ],
  },
  {
    intent: 'crop-rates',
    patterns: [
      /\b(crop|procurement|government|sarkari|approved|kharid|fasal)\b.*\b(rate|rates|price|prices|msp|dar|bhav|bhaav|daam|dam)\b/,
      /\b(rate|rates|msp|dar|bhav|bhaav|daam|dam)\b.*\b(crop|procurement|wheat|rice|maize|kharid|fasal)\b/,
      /\b(fasal|kharid)\b.*\b(rate|bhav|bhaav|daam|dam|dar)\b/,
      /\b(wheat|rice|maize|gehu|chawal|sarson)\b.*\b(rate|price|bhav|bhaav|daam|dam|dar|msp)\b/,
      /(फसल|खरीद|गेहूं|चावल|सरसों).*(दर|भाव|दाम|एमएसपी|रेट)/,
      /(दर|भाव|दाम|एमएसपी|रेट).*(फसल|खरीद|गेहूं|चावल|सरसों)/,
    ],
  },
  {
    intent: 'usage-help',
    patterns: [
      /\b(how|help|guide|explain|use|using|kese|kaise|madad|samjhao|samjhaao)\b/,
      /\b(kisansetu|app|website)\b.*\b(help|guide|use|work|chalu|use kaise)\b/,
      /(कैसे|मदद|समझाएँ|समझाओ|चलाएँ|उपयोग|kisansetu)/,
    ],
  },
];

export function normalizeQuestion(input) {
  return String(input ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‌‍]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyFarmerQuestion(input) {
  const normalized = normalizeQuestion(input);
  if (!normalized) return null;

  return intentPatterns.find(({ patterns }) => patterns.some((pattern) => pattern.test(normalized)))?.intent || null;
}
