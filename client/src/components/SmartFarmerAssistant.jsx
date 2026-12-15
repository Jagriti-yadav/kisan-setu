import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Send } from 'lucide-react';
import { classifyFarmerQuestion } from '../assistant/intentClassifier';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import api from '../services/api';
import { decimalString, formatBookingDate, formatWaitTime } from '../utils/bookings';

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

function latestBooking(bookings) {
  return [...bookings].sort((left, right) => (
    new Date(right.createdAt || right.procurementDate).getTime()
    - new Date(left.createdAt || left.procurementDate).getTime()
  ))[0];
}

export default function SmartFarmerAssistant() {
  const { language, t } = useLanguage();
  const copy = t.assistant;
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [inputError, setInputError] = useState(false);
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
  const formatCurrency = (value) => {
    const raw = decimalString(value);
    const numeric = Number(raw);
    return raw !== '' && Number.isFinite(numeric) ? currency.format(numeric) : '—';
  };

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
        { label: copy.centresLink, to: '/dashboard/farmer/recommend-centres' },
        { label: copy.ratesLink, to: '/dashboard/farmer/rates' },
        { label: copy.paymentsLink, to: '/dashboard/farmer/payments' },
        { label: copy.marketLink, to: '/dashboard/farmer/market-prices' },
      ],
    };
    return links[intent] || [];
  }

  async function responseFor(intent) {
    if (intent === 'book-slot') {
      return { text: copy.howToBook, links: linksFor('book') };
    }
    if (intent === 'nearby-centres') {
      return { text: copy.nearbyIntro, links: linksFor('centres') };
    }
    if (intent === 'crop-rates') {
      const { data } = await api.get('/api/v1/farmer/crop-rates');
      const rates = Array.isArray(data.cropRates) ? data.cropRates : [];
      const text = rates.length
        ? rates.slice(0, 6).map((rate) => (
          `${rate.crop?.name || copy.crop}: ${formatCurrency(rate.procurementRate)}/${t.booking.quintals}`
        )).join('\n')
        : t.farmer.dashboard.noRates;
      return { text, links: linksFor('rates') };
    }
    if (intent === 'payment-history') {
      const { data } = await api.get('/api/v1/procurement/payments/mine');
      const payments = Array.isArray(data.payments) ? data.payments : [];
      if (!payments.length) return { text: copy.noPayments, links: linksFor('payments') };
      const lines = payments.slice(0, 5).map((row) => {
        const status = row.paymentStatus === 'paid'
          ? t.uiText.operator.statuses.paid
          : row.paymentStatus === 'processing'
            ? t.uiText.operator.statuses.processing
            : t.uiText.operator.statuses.pending;
        return [
          `${row.booking?.crop?.name || copy.crop} · ${row.booking?.token || ''}`,
          `${copy.paymentStatus}: ${status}`,
          `${copy.paymentTotal}: ${formatCurrency(row.netPayableAmount)}`,
          `${copy.paid}: ${formatCurrency(row.amountPaid)}`,
          `${copy.remaining}: ${formatCurrency(row.remainingAmount)}`,
        ].join(' | ');
      });
      return { text: lines.join('\n'), links: linksFor('payments') };
    }
    if (intent === 'booking-status' || intent === 'token-queue') {
      const { data } = await api.get('/api/v1/bookings/mine');
      const bookings = Array.isArray(data.bookings) ? data.bookings : [];
      if (!bookings.length) return { text: copy.noBookings, links: linksFor('bookings') };
      const booking = latestBooking(bookings);
      const bookingLines = [
        `${copy.latestBooking}:`,
        `${copy.bookingToken}: ${booking.token}`,
        `${copy.bookingStatus}: ${assistantStatus(booking.status, t)}`,
        `${copy.procurementDate}: ${formatBookingDate(booking.procurementDate, locale)}`,
        `${copy.timeSlot}: ${booking.slot?.startTime || '—'}–${booking.slot?.endTime || '—'}`,
        `${copy.centre}: ${booking.centre?.name || '—'}`,
        `${copy.crop}: ${booking.crop?.name || '—'}`,
      ];
      if (intent === 'booking-status') {
        return { text: bookingLines.join('\n'), links: linksFor('bookings') };
      }

      try {
        const { data: queueData } = await api.get(`/api/v1/bookings/${booking._id}/queue-status`);
        const queue = queueData.queue;
        if (queueData.booking?.status === 'booked' && queue?.estimated) {
          bookingLines.push(`${copy.queuePosition}: ${queue.estimated.estimatedBookingsAhead}`);
          if (queue.estimated.estimatedServiceWindow) {
            bookingLines.push(`${copy.waitingTime}: ${queue.estimated.estimatedServiceWindow}`);
          }
        } else if (queue?.queuePosition != null || queue?.estimatedWaitingMinutes != null) {
          bookingLines.push(`${copy.queuePosition}: ${queue.queuePosition ?? '—'}`);
          if (queue.estimatedWaitingMinutes != null) {
            bookingLines.push(`${copy.waitingTime}: ${formatWaitTime(queue.estimatedWaitingMinutes, t.booking.waitTimeUnits)}`);
          }
        } else {
          bookingLines.push(copy.noQueueEstimate);
        }
      } catch {
        bookingLines.push(copy.noQueueEstimate);
      }
      return { text: bookingLines.join('\n'), links: linksFor('queue', booking._id) };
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
    setMessages((current) => [...current, { id: `${Date.now()}-user`, role: 'user', text: trimmed }]);
    setInput('');
    setBusy(true);
    try {
      const intent = classifyFarmerQuestion(trimmed);
      const response = intent ? await responseFor(intent) : { text: copy.fallback, links: [] };
      setMessages((current) => [...current, {
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        text: response.text,
        links: response.links,
      }]);
    } catch (requestError) {
      setMessages((current) => [...current, {
        id: `${Date.now()}-assistant-error`,
        role: 'assistant',
        text: translateApiMessage(requestError.response?.data?.message, language, copy.personalDataError),
        links: [],
      }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-6">
      <div>
        <h2 className="text-xl font-semibold text-forest">{copy.title}</h2>
        <p className="mt-1 text-sm text-muted">{copy.subtitle}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2" aria-label={copy.suggestionsTitle}>
        {[
          copy.bookQuestion,
          copy.bookingQuestion,
          copy.queueQuestion,
          copy.centreQuestion,
          copy.ratesQuestion,
          copy.paymentQuestion,
          copy.mandiQuestion,
          copy.helpQuestion,
        ].map((suggestion) => (
          <button key={suggestion} type="button" disabled={busy} onClick={() => sendQuestion(suggestion)}
            className="rounded-full border border-emerald-200 px-3 py-1.5 text-left text-xs font-medium text-forest hover:bg-emerald-50 disabled:opacity-60">
            {suggestion}
          </button>
        ))}
      </div>

      <div className="mt-4 max-h-80 space-y-3 overflow-y-auto rounded-xl bg-canvas p-3" aria-live="polite">
        {!messages.length && <p className="text-sm text-muted">{copy.suggestionsTitle}</p>}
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

      {inputError && <p className="mt-2 text-sm text-red-700" role="alert">{copy.empty}</p>}
      <form className="mt-3 flex gap-2" onSubmit={(event) => {
        event.preventDefault();
        sendQuestion(input);
      }}>
        <label className="sr-only" htmlFor="farmer-assistant-question">{copy.inputLabel}</label>
        <input id="farmer-assistant-question" value={input} onChange={(event) => setInput(event.target.value)}
          placeholder={copy.placeholder} disabled={busy}
          className="min-w-0 flex-1 rounded-xl border border-stone-300 px-4 py-3 text-sm text-ink outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
        <button type="submit" disabled={busy} aria-label={copy.send}
          className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
          <Send size={16} /><span className="hidden sm:inline">{copy.send}</span>
        </button>
      </form>
    </section>
  );
}
