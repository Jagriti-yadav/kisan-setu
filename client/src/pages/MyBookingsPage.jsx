import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ClipboardList } from 'lucide-react';
import api from '../services/api';
import { bookingStatusLabels, decimalString, formatBookingDate } from '../utils/bookings';

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/api/v1/bookings/mine')
      .then(({ data }) => { if (active) setBookings(data.bookings); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load your bookings.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">Farmer services</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">My Bookings</h1>
      <p className="mt-2 text-sm text-muted">Review your procurement visits and booking tokens.</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">Loading your bookings…</p> : bookings.length ? (
        <div className="mt-6 space-y-3">
          {bookings.map((booking) => (
            <article key={booking._id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-forest">{booking.token}</p>
                  <p className="mt-1 text-sm text-muted">{booking.crop?.name || 'Crop'} · {booking.centre?.name || 'Centre'}</p>
                  <p className="mt-2 flex items-center gap-2 text-sm text-ink">
                    <CalendarDays size={16} className="text-leaf" />
                    {formatBookingDate(booking.procurementDate)} · {booking.slot?.startTime}–{booking.slot?.endTime}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {decimalString(booking.estimatedQuantity)} quintals · {bookingStatusLabels[booking.status] || booking.status}
                  </p>
                </div>
                <Link to={`/dashboard/farmer/bookings/${booking._id}`}
                  className="inline-flex items-center gap-2 self-start rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50 sm:self-auto">
                  <ClipboardList size={16} /> View details
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <ClipboardList className="mx-auto text-leaf" size={30} />
          <h2 className="mt-3 font-semibold text-forest">No bookings yet</h2>
          <p className="mt-2 text-sm text-muted">Book an available procurement slot to see it here.</p>
          <Link to="/dashboard/farmer/book" className="mt-4 inline-block rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf">
            Book a Slot
          </Link>
        </section>
      )}
    </div>
  );
}
