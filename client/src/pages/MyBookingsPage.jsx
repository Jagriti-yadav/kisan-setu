import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ClipboardList } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import api from '../services/api';
import { bookingStatusLabels, decimalString, formatBookingDate } from '../utils/bookings';
import { localizedName } from '../utils/localizedNames';

export default function MyBookingsPage() {
  const { language, t } = useLanguage();
  const copy = t.booking;
  const copyRef = useRef({ language, copy });
  useEffect(() => { copyRef.current = { language, copy }; }, [language, copy]);
  const statusLabels = {
    ...bookingStatusLabels,
    booked: copy.bookedStatus,
    in_queue: copy.arrivedStatus,
    called: copy.inProgressStatus,
    procured: copy.completedStatus,
    cancelled: copy.cancelledStatus,
    weighing: copy.weighingStatus,
    quality_check: copy.qualityStatus,
    rejected: copy.rejectedStatus,
  };
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/api/v1/bookings/mine')
      .then(({ data }) => { if (active) setBookings(data.bookings); })
      .catch((requestError) => {
        if (active) setError(translateApiMessage(
          requestError.response?.data?.message,
          copyRef.current.language,
          copyRef.current.copy.loadBookingsError,
        ));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{copy.farmerServices}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{copy.myBookingsTitle}</h1>
      <p className="mt-2 text-sm text-muted">{copy.reviewBookings}</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, copy.loadBookingsError)}
      </p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">{copy.loadingBookings}</p> : bookings.length ? (
        <div className="mt-6 space-y-3">
          {bookings.map((booking) => (
            <article key={booking._id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-forest">{booking.token}</p>
                  <p className="mt-1 text-sm text-muted">{localizedName(booking.crop, language) || copy.cropFallback} · {localizedName(booking.centre, language) || copy.centreFallback}</p>
                  <p className="mt-2 flex items-center gap-2 text-sm text-ink">
                    <CalendarDays size={16} className="text-leaf" />
                    {formatBookingDate(booking.procurementDate, language === 'hi' ? 'hi-IN' : 'en-IN')} · {booking.slot?.startTime}–{booking.slot?.endTime}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {decimalString(booking.estimatedQuantity)} {copy.quintals} · {statusLabels[booking.status] || booking.status}
                  </p>
                </div>
                <Link to={`/dashboard/farmer/bookings/${booking._id}`}
                  className="inline-flex items-center gap-2 self-start rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50 sm:self-auto">
                  <ClipboardList size={16} /> {copy.viewDetails}
                </Link>
              </div>
              {booking.status === 'booked' && booking.estimatedQueue && (
                <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                  <p className="font-semibold text-forest">{copy.estimatedQueueTitle}</p>
                  <p className="mt-2 text-sm text-ink">
                    {copy.estimatedAhead}: {booking.estimatedQueue.estimatedBookingsAhead} · {copy.estimatedServiceWindow}: {booking.estimatedQueue.estimatedServiceWindow || '—'}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-muted">{copy.queueDisclaimer}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <ClipboardList className="mx-auto text-leaf" size={30} />
          <h2 className="mt-3 font-semibold text-forest">{copy.noBookings}</h2>
          <p className="mt-2 text-sm text-muted">{copy.noBookingsHelp}</p>
          <Link to="/dashboard/farmer/book" className="mt-4 inline-block rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf">
            {copy.bookTitle}
          </Link>
        </section>
      )}
    </div>
  );
}
