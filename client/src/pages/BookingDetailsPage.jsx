import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { bookingStatusLabels, decimalString, formatBookingDate, formatWaitTime } from '../utils/bookings';

export default function BookingDetailsPage() {
  const { bookingId } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const [booking, setBooking] = useState(null);
  const [history, setHistory] = useState([]);
  const [queue, setQueue] = useState(null);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState(null);
  const [queueRefresh, setQueueRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const isFarmer = user.role === 'farmer';
  const listPath = isFarmer
    ? '/dashboard/farmer/bookings'
    : user.role === 'operator' ? '/dashboard/operator/bookings' : '/dashboard/super-admin/bookings';
  const currentQueue = queue?.booking?._id === bookingId ? queue : null;
  const currentQueueError = queueError?.bookingId === bookingId ? queueError.message : '';
  const queueIsLoading = queueLoading || (!currentQueue && !currentQueueError);

  useEffect(() => {
    let active = true;
    api.get(`/api/v1/bookings/${bookingId}`)
      .then(({ data }) => {
        if (!active) return;
        setBooking(data.booking);
        setHistory(data.history);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load booking details.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [bookingId]);

  useEffect(() => {
    if (!isFarmer) return undefined;
    let active = true;
    api.get(`/api/v1/bookings/${bookingId}/queue-status`)
      .then(({ data }) => { if (active) setQueue(data); })
      .catch((requestError) => {
        if (active) setQueueError({
          bookingId,
          message: requestError.response?.data?.message || 'Could not refresh queue status.',
        });
      })
      .finally(() => { if (active) setQueueLoading(false); });
    return () => { active = false; };
  }, [bookingId, isFarmer, queueRefresh]);

  return (
    <div>
      <Link to={listPath} className="inline-flex items-center gap-2 text-sm font-semibold text-leaf hover:underline">
        <ArrowLeft size={16} /> {isFarmer ? 'My Bookings' : 'Manage Bookings'}
      </Link>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">Loading booking details…</p> : booking && (
        <>
          {location.state?.confirmed && (
            <div className="mt-5 flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900" role="status">
              <BadgeCheck size={22} /> Booking confirmed. Save your token and show it at the centre.
            </div>
          )}
          <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">Booking confirmation</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">Token: {booking.token}</h1>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Detail label="Farmer" value={booking.farmer?.name} />
              <Detail label="Procurement centre" value={booking.centre?.name} />
              <Detail label="Crop" value={booking.crop?.name} />
              <Detail label="Procurement season" value={booking.slot?.season?.name} />
              <Detail label="Estimated quantity" value={`${decimalString(booking.estimatedQuantity)} quintals`} />
              <Detail label="Date" value={formatBookingDate(booking.procurementDate)} />
              <Detail label="Time slot" value={`${booking.slot?.startTime || '—'}–${booking.slot?.endTime || '—'}`} />
              <Detail label="Status" value={bookingStatusLabels[booking.status] || booking.status} />
            </div>
          </section>
          {isFarmer && (
            <section className="mt-5 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-forest">Live queue status</h2>
                  <p className="mt-1 text-sm text-muted">Queue position is scoped to this centre, date and time slot.</p>
                </div>
                <button type="button" onClick={() => {
                  setQueueLoading(true);
                  setQueueError(null);
                  setQueue(null);
                  setQueueRefresh((current) => current + 1);
                }}
                  disabled={queueIsLoading}
                  className="rounded-xl border border-emerald-700 px-4 py-2 text-sm font-semibold text-forest hover:bg-emerald-50 disabled:opacity-60">
                  {queueIsLoading ? 'Refreshing…' : 'Refresh Queue Status'}
                </button>
              </div>
              {currentQueueError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{currentQueueError}</p>}
              {queueIsLoading ? <p className="mt-4 text-sm text-muted" role="status">Loading queue status…</p> : currentQueue && (
                <>
                  {currentQueue.queue.message && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{currentQueue.queue.message}</p>}
                  <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <QueueValue label="Booking token" value={currentQueue.booking.token} />
                    <QueueValue label="Current status" value={bookingStatusLabels[currentQueue.booking.status] || currentQueue.booking.status} />
                    <QueueValue label="Queue position" value={currentQueue.queue.queuePosition == null ? 'Not in live queue' : `#${currentQueue.queue.queuePosition}`} />
                    <QueueValue label="Farmers ahead" value={currentQueue.queue.farmersAhead ?? '—'} />
                    <QueueValue label="Currently processing" value={currentQueue.queue.currentProcessingToken || 'No token being processed'} />
                    <QueueValue label="Estimated waiting time" value={formatWaitTime(currentQueue.queue.estimatedWaitingMinutes)} />
                  </div>
                  <p className="mt-4 text-xs leading-5 text-muted">
                    This is an estimate, not a guarantee. {currentQueue.queue.processingTimeEstimate.source === 'historical'
                      ? `Based on ${currentQueue.queue.processingTimeEstimate.samples} recent completed deliveries.`
                      : `Using the configured ${currentQueue.queue.processingTimeEstimate.minutes}-minute default until enough centre history is available.`}
                  </p>
                </>
              )}
            </section>
          )}
          <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-lg font-semibold text-forest">Status history</h2>
            {history.length ? (
              <ol className="mt-4 space-y-4">
                {history.map((item) => (
                  <li key={item._id} className="border-l-2 border-emerald-200 pl-4">
                    <p className="font-medium text-forest">{bookingStatusLabels[item.newStatus] || item.newStatus}</p>
                    <p className="mt-1 text-xs text-muted">{new Date(item.changedAt).toLocaleString('en-IN')}</p>
                    {item.actor?.name && <p className="mt-1 text-xs text-muted">Updated by {item.actor.name}</p>}
                    {item.remarks && <p className="mt-1 text-sm text-ink">{item.remarks}</p>}
                  </li>
                ))}
              </ol>
            ) : <p className="mt-3 text-sm text-muted">No status updates are available.</p>}
          </section>
        </>
      )}
    </div>
  );
}

function QueueValue({ label, value }) {
  return (
    <div className="rounded-xl bg-canvas p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 break-words font-medium text-forest">{value}</p>
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className="rounded-xl bg-canvas p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-medium text-forest">{value || '—'}</p>
    </div>
  );
}
