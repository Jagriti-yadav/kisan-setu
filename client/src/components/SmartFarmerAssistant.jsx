import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, X } from 'lucide-react';
import { classifyFarmerQuestion } from '../assistant/intentClassifier';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import api from '../services/api';
import { decimalString, formatBookingDate, formatWaitTime } from '../utils/bookings';
import { localizedName } from '../utils/localizedNames';

const inactiveBookingStatuses = ['cancelled', 'procured', 'rejected'];

function assistantStatus(status, t) {
  const statuses = {
    booked: t.booking.bookedStatus,
    in_queue: t.booking.arrivedStatus,
    called: t.booking.inProgressStatus,
    procured: t.booking.completedStatus,
    cancelled: t.booking.cancelledStatus,
    weighing: t.booking.weighingStatus,
    quality_check: t.booking.qualityStatus,
    rejected: t.booking.rejectedStatus,
  };
  return statuses[status] || status;
}

function paymentStatus(status, t) {
  const statuses = t.uiText?.operator?.statuses || {};
  if (status === 'paid') return statuses.paid || status;
  if (status === 'processing') return statuses.processing || status;
  return statuses.pending || status;
}

function rateValue(value) {
  return value?.$numberDecimal ?? value ?? '';
}

function bookingSortTime(booking) {
  return new Date(booking.procurementDate || booking.createdAt || 0).getTime();
}

function latestBooking(bookings) {
  return [...bookings].sort((left, right) => bookingSortTime(right) - bookingSortTime(left))[0];
}

function queueBooking(bookings) {
  const active = bookings.filter((booking) => !inactiveBookingStatuses.includes(booking.status));
  const arrived = active.filter((booking) => ['in_queue', 'called', 'weighing', 'quality_check'].includes(booking.status));
  const pool = arrived.length ? arrived : active;
  return [...pool].sort((left, right) => bookingSortTime(left) - bookingSortTime(right))[0] || latestBooking(bookings);
}

function bookingLines(booking, copy, t, locale, language) {
  return [
    `${copy.bookingToken}: ${booking.token}`,
    `${copy.bookingStatus}: ${assistantStatus(booking.status, t)}`,
    `${copy.procurementDate}: ${formatBookingDate(booking.procurementDate, locale)}`,
    `${copy.timeSlot}: ${booking.slot?.startTime || '—'}–${booking.slot?.endTime || '—'}`,
    `${copy.centre}: ${localizedName(booking.centre, language) || '—'}`,
    `${copy.crop}: ${localizedName(booking.crop, language) || '—'}`,
  ];
}

export default function SmartFarmerAssistant() {
  const { language, t } = useLanguage();
  const copy = t.assistant;
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [inputError, setInputError] = useState(false);
  const idRef = useRef(0);
  const panelRef = useRef(null);
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
  const formatCurrency = (value) => {
    const raw = decimalString(value);
    const numeric = Number(raw);
    return raw !== '' && Number.isFinite(numeric) ? currency.format(numeric) : '—';
  };
  const nextId = () => {
    idRef.current += 1;
    return `${Date.now()}-${idRef.current}`;
  };

  useEffect(() => {
    if (!open || !panelRef.current) return;
    panelRef.current.scrollTop = panelRef.current.scrollHeight;
  }, [messages, busy, open]);

  function linksFor(intent, bookingId) {
    const links = {
      book: [{ label: copy.bookingLink, to: '/dashboard/farmer/book' }],
      bookings: [{ label: copy.bookingsLink, to: '/dashboard/farmer/bookings' }],
      queue: [
        ...(bookingId ? [{ label: copy.bookingsLink, to: `/dashboard/farmer/bookings/${bookingId}` }] : []),
        { label: copy.bookingsLink, to: '/dashboard/farmer/bookings' },
      ],
      centres: [
        { label: copy.recommendationLink, to: '/dashboard/farmer/recommend-centres' },
        { label: copy.centresListLink, to: '/dashboard/farmer/centres' },
      ],
      rates: [{ label: copy.ratesLink, to: '/dashboard/farmer/rates' }],
      payments: [{ label: copy.paymentsLink, to: '/dashboard/farmer/payments' }],
      market: [{ label: copy.marketLink, to: '/dashboard/farmer/market-prices' }],
      help: [
        { label: copy.bookingLink, to: '/dashboard/farmer/book' },
        { label: copy.bookingsLink, to: '/dashboard/farmer/bookings' },
        { label: copy.recommendationLink, to: '/dashboard/farmer/recommend-centres' },
        { label: copy.ratesLink, to: '/dashboard/farmer/rates' },
        { label: copy.paymentsLink, to: '/dashboard/farmer/payments' },
        { label: copy.marketLink, to: '/dashboard/farmer/market-prices' },
      ],
    };
    return links[intent] || [];
  }

  async function fetchBookings() {
    const { data } = await api.get('/api/v1/bookings/mine');
    return Array.isArray(data.bookings) ? data.bookings : [];
  }

  async function fetchPayments() {
    const { data } = await api.get('/api/v1/procurement/payments/mine');
    return Array.isArray(data.payments) ? data.payments : [];
  }

  function paymentLines(payments) {
    return payments.slice(0, 5).map((row) => [
      `${localizedName(row.booking?.crop, language) || copy.crop} · ${row.booking?.token || ''}`,
      `${copy.paymentStatus}: ${paymentStatus(row.paymentStatus, t)}`,
      `${copy.paymentTotal}: ${formatCurrency(row.netPayableAmount)}`,
      `${copy.paid}: ${formatCurrency(row.amountPaid)}`,
      `${copy.remaining}: ${formatCurrency(row.remainingAmount)}`,
    ].join(' | ')).join('\n');
  }

  async function responseFor(intent) {
    if (intent === 'book-slot') {
      return { text: copy.howToBook, links: linksFor('book') };
    }
    if (intent === 'nearby-centres') {
      const { data } = await api.get('/api/v1/farmer/centres');
      const centres = Array.isArray(data.centres) ? data.centres : [];
      if (!centres.length) return { text: copy.noCentres, links: linksFor('centres') };
      const lines = centres.slice(0, 4).map((centre) => (
        `${localizedName(centre, language)} · ${centre.address?.village || ''} ${centre.district || ''}`.replace(/\s+/g, ' ').trim()
      ));
      return { text: `${copy.nearbyIntro}\n${lines.join('\n')}`, links: linksFor('centres') };
    }
    if (intent === 'crop-rates') {
      const { data } = await api.get('/api/v1/farmer/crop-rates');
      const rates = Array.isArray(data.cropRates) ? data.cropRates : [];
      if (!rates.length) return { text: copy.noRates, links: linksFor('rates') };
      const lines = rates.slice(0, 6).map((rate) => {
        const centre = rate.centre ? ` · ${localizedName(rate.centre, language)}` : '';
        return `${localizedName(rate.crop, language) || copy.crop}${centre}: ${formatCurrency(rateValue(rate.procurementRate))}/${t.booking.quintals}`;
      });
      return { text: lines.join('\n'), links: linksFor('rates') };
    }
    if (intent === 'pending-payment' || intent === 'payment-history') {
      const payments = await fetchPayments();
      if (!payments.length) return { text: copy.noPayments, links: linksFor('payments') };
      const filtered = intent === 'pending-payment'
        ? payments.filter((row) => row.paymentStatus !== 'paid' || Number(row.remainingAmount ?? 0) > 0)
        : payments;
      if (intent === 'pending-payment' && !filtered.length) {
        return { text: copy.noPendingPayments, links: linksFor('payments') };
      }
      return { text: paymentLines(filtered), links: linksFor('payments') };
    }
    if (intent === 'booking-status' || intent === 'token-queue') {
      const bookings = await fetchBookings();
      if (!bookings.length) return { text: copy.noBookings, links: linksFor('bookings') };
      if (intent === 'booking-status') {
        const recent = [...bookings].sort((left, right) => bookingSortTime(right) - bookingSortTime(left)).slice(0, 3);
        const text = recent.map((booking, index) => [
          index === 0 ? `${copy.latestBooking}:` : '',
          ...bookingLines(booking, copy, t, locale, language),
        ].filter(Boolean).join('\n')).join('\n\n');
        return { text, links: linksFor('bookings') };
      }
      const booking = queueBooking(bookings);
      const lines = [`${copy.latestBooking}:`, ...bookingLines(booking, copy, t, locale, language)];
      try {
        const { data } = await api.get(`/api/v1/bookings/${booking._id}/queue-status`);
        const queue = data.queue || {};
        if (queue.state === 'not_arrived' || booking.status === 'booked') {
          if (queue.estimated) {
            lines.push(`${copy.queuePosition}: ${queue.estimated.estimatedBookingsAhead ?? '—'}`);
            if (queue.estimated.estimatedServiceWindow) {
              lines.push(`${copy.waitingTime}: ${queue.estimated.estimatedServiceWindow}`);
            }
          } else {
            lines.push(copy.noQueueEstimate);
          }
        } else if (queue.queuePosition != null || queue.farmersAhead != null) {
          lines.push(`${copy.queuePosition}: ${queue.queuePosition ?? '—'}`);
          if (queue.farmersAhead != null) lines.push(`${copy.farmersAhead ?? 'Farmers ahead'}: ${queue.farmersAhead}`);
          if (queue.estimatedWaitingMinutes != null) {
            lines.push(`${copy.waitingTime}: ${formatWaitTime(queue.estimatedWaitingMinutes, t.booking.waitTimeUnits)}`);
          }
        } else {
          lines.push(copy.noQueueEstimate);
        }
      } catch {
        lines.push(copy.noQueueEstimate);
      }
      return { text: lines.join('\n'), links: linksFor('queue', booking._id) };
    }
    if (intent === 'compare-market-prices') {
      return { text: copy.marketIntro, links: linksFor('market') };
    }
    if (intent === 'usage-help') {
      return { text: copy.howToUse, links: linksFor('help') };
    }
    return { text: copy.fallback, links: [] };
  }

  async function sendQuestion(question) {
    const trimmed = question.trim();
    if (!trimmed) {
      setInputError(true);
      return;
    }
    setInputError(false);
    setMessages((current) => [...current, { id: nextId(), role: 'user', text: trimmed }]);
    setInput('');
    setBusy(true);
    try {
      const intent = classifyFarmerQuestion(trimmed);
      const response = intent ? await responseFor(intent) : { text: copy.fallback, links: [] };
      setMessages((current) => [...current, {
        id: nextId(),
        role: 'assistant',
        text: response.text,
        links: response.links,
      }]);
    } catch (requestError) {
      setMessages((current) => [...current, {
        id: nextId(),
        role: 'assistant',
        text: translateApiMessage(requestError.response?.data?.message, language, copy.personalDataError),
        links: [],
      }]);
    } finally {
      setBusy(false);
    }
  }

  const suggestions = [
    copy.bookQuestion,
    copy.bookingQuestion,
    copy.queueQuestion,
    copy.centreQuestion,
    copy.ratesQuestion,
    copy.paymentQuestion,
    copy.mandiQuestion,
    copy.helpQuestion,
  ];

  return (
    <>
      <button type="button" onClick={() => setOpen((current) => !current)}
        aria-expanded={open} aria-label={open ? copy.closeAssistant : copy.openAssistant}
        className="fixed bottom-4 right-4 z-40 inline-flex h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-full bg-white shadow-lg shadow-stone-900/10 ring-1 ring-stone-200/70 transition-transform duration-200 hover:scale-105 sm:bottom-6 sm:right-6">
        {open ? <X size={26} className="text-forest" /> : (
          <img src="/images/kisansetu-ai-saathi.png" alt=""
            className="h-full w-full object-contain p-1.5" />
        )}
      </button>
      {open && (
        <section className="fixed bottom-24 right-4 z-40 flex h-[min(70vh,36rem)] w-[min(92vw,23rem)] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl sm:bottom-28 sm:right-6"
          role="dialog" aria-label={copy.title}>
          <header className="bg-forest px-4 py-3 text-white">
            <h2 className="text-base font-semibold">{copy.title}</h2>
            <p className="mt-0.5 text-xs text-emerald-100">{copy.subtitle}</p>
          </header>
          <div ref={panelRef} className="flex-1 space-y-3 overflow-y-auto bg-canvas p-3" aria-live="polite">
            {!messages.length && (
              <div>
                <p className="text-sm font-medium text-forest">{copy.suggestionsTitle}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {suggestions.map((suggestion) => (
                    <button key={suggestion} type="button" disabled={busy} onClick={() => sendQuestion(suggestion)}
                      className="rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-left text-xs font-medium text-forest hover:bg-emerald-50 disabled:opacity-60">
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message) => (
              <article key={message.id} className={`max-w-[95%] rounded-xl px-3 py-2.5 text-sm sm:max-w-[85%] ${
                message.role === 'user' ? 'ml-auto bg-forest text-white' : 'bg-white text-ink shadow-sm'
              }`}>
                <p className="whitespace-pre-line">{message.text}</p>
                {message.links?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                    {message.links.map((link, index) => (
                      <Link key={`${link.to}-${index}`} to={link.to} className="font-semibold text-leaf underline">
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            ))}
            {busy && <p className="text-sm text-muted" role="status">{copy.thinking}</p>}
          </div>
          {inputError && <p className="px-3 pb-2 text-sm text-red-700" role="alert">{copy.empty}</p>}
          <form className="flex gap-2 border-t border-stone-200 bg-white p-3" onSubmit={(event) => {
            event.preventDefault();
            sendQuestion(input);
          }}>
            <label className="sr-only" htmlFor="farmer-assistant-question">{copy.inputLabel}</label>
            <input id="farmer-assistant-question" value={input} onChange={(event) => setInput(event.target.value)}
              placeholder={copy.placeholder} disabled={busy}
              className="min-w-0 flex-1 rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-ink outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
            <button type="submit" disabled={busy} aria-label={copy.send}
              className="inline-flex items-center justify-center rounded-xl bg-forest px-3 py-2.5 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
              <Send size={16} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
