import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import {
  bookingStatusLabels,
  bookingStatusTransitions,
  decimalString,
  formatBookingDate,
  formatWaitTime,
} from '../utils/bookings';

const simpleStatuses = [
  { value: 'booked', label: bookingStatusLabels.booked },
  { value: 'in_queue', label: bookingStatusLabels.in_queue },
  { value: 'called', label: bookingStatusLabels.called },
  { value: 'procured', label: bookingStatusLabels.procured },
  { value: 'cancelled', label: bookingStatusLabels.cancelled },
];

export default function BookingManagementPage() {
  const { user } = useAuth();
  const isOperator = user.role === 'operator';
  const basePath = isOperator ? '/dashboard/operator/bookings' : '/dashboard/super-admin/bookings';
  const [bookings, setBookings] = useState([]);
  const [filters, setFilters] = useState({ search: '', date: '', status: '' });
  const [appliedFilters, setAppliedFilters] = useState({});
  const [loading, setLoading] = useState(true);
  const [todayQueues, setTodayQueues] = useState([]);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState('');
  const [queueRefresh, setQueueRefresh] = useState(0);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/api/v1/bookings', { params: appliedFilters })
      .then(({ data }) => { if (active) setBookings(data.bookings); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load bookings.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [appliedFilters]);

  useEffect(() => {
    if (!isOperator) {
      return undefined;
    }
    let active = true;
    api.get('/api/v1/queue/operator')
      .then(({ data }) => { if (active) setTodayQueues(data.queues); })
      .catch((requestError) => {
        if (active) setQueueError(requestError.response?.data?.message || 'Could not load today’s queue.');
      })
      .finally(() => { if (active) setQueueLoading(false); });
    return () => { active = false; };
  }, [isOperator, queueRefresh]);

  function change(event) {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function search(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    setAppliedFilters(Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value !== ''),
    ));
  }

  async function updateStatus(booking, nextStatus) {
    if (!nextStatus) return;
    if (nextStatus === 'cancelled' && !window.confirm(`Cancel booking ${booking.token}?`)) return;
    setError('');
    setNotice('');
    setUpdatingId(booking._id);
    try {
      const { data } = await api.patch(`/api/v1/bookings/${booking._id}/status`, { status: nextStatus });
      setBookings((current) => current.map((item) => (
        item._id === booking._id ? { ...item, status: data.booking.status } : item
      )));
      setQueueLoading(true);
      setQueueError('');
      setQueueRefresh((current) => current + 1);
      setNotice(data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update booking status.');
    } finally {
      setUpdatingId('');
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{isOperator ? 'Assigned centres' : 'Administration'}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{isOperator ? 'Centre Bookings' : 'Manage Bookings'}</h1>
      <p className="mt-2 text-sm text-muted">
        {isOperator ? 'View bookings for centres assigned to your account and update their status.' : 'Search bookings and update their simple procurement status.'}
      </p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {notice && <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p>}

      {isOperator && (
        <section className="mt-6 rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-forest">Today’s centre queues</h2>
              <p className="mt-1 text-sm text-muted">Queue positions are separate for each time slot.</p>
            </div>
            <button type="button" onClick={() => {
              setQueueLoading(true);
              setQueueError('');
              setQueueRefresh((current) => current + 1);
            }}
              disabled={queueLoading}
              className="rounded-xl border border-emerald-700 px-4 py-2 text-sm font-semibold text-forest hover:bg-emerald-50 disabled:opacity-60">
              {queueLoading ? 'Refreshing…' : 'Refresh queues'}
            </button>
          </div>
          {queueError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{queueError}</p>}
          {queueLoading ? <p className="mt-4 text-sm text-muted" role="status">Loading today’s queues…</p> : (
            <div className="mt-4 space-y-5">
              {todayQueues.map((centre) => (
                <article key={centre.centre._id} className="rounded-xl border border-stone-200 p-4">
                  <h3 className="font-semibold text-forest">{centre.centre.name} <span className="font-normal text-muted">· {centre.date}</span></h3>
                  {centre.queues.length ? (
                    <div className="mt-4 space-y-4">
                      {centre.queues.map((queue) => (
                        <div key={queue.slotId} className="rounded-xl bg-canvas p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-ink">{queue.cropName} · {queue.startTime}–{queue.endTime}</p>
                            <p className="text-xs text-muted">
                              {queue.waitingBookings.length} waiting · {queue.processingBookings.length} processing · {queue.completedBookings.length} completed
                            </p>
                          </div>
                          <p className="mt-2 text-sm text-forest">
                            Currently processing: <span className="font-semibold">{queue.currentProcessingToken || 'None'}</span>
                            {queue.confirmedNotArrivedCount > 0 && <span className="ml-3 text-muted">{queue.confirmedNotArrivedCount} confirmed, not arrived</span>}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            Wait estimate uses {queue.processingTimeEstimate.source === 'historical'
                              ? `${queue.processingTimeEstimate.minutes} min average from ${queue.processingTimeEstimate.samples} completed deliveries`
                              : `${queue.processingTimeEstimate.minutes} min configured default`}.
                          </p>
                          {queue.processingBookings.map((booking) => (
                            <div key={booking._id} className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-3">
                              <div>
                                <p className="text-sm font-semibold text-blue-950">Processing · {booking.token}</p>
                                <p className="mt-1 text-xs text-blue-900">{booking.farmerName} · {booking.cropName}</p>
                              </div>
                              {booking.status === 'called' && (
                                <button type="button" disabled={updatingId === booking._id}
                                  onClick={() => updateStatus(booking, 'procured')}
                                  className="rounded-lg border border-blue-800 px-3 py-2 text-xs font-semibold text-blue-950 disabled:opacity-60">
                                  {updatingId === booking._id ? 'Saving…' : 'Mark completed'}
                                </button>
                              )}
                            </div>
                          ))}
                          {queue.waitingBookings.length ? (
                            <ol className="mt-3 space-y-2">
                              {queue.waitingBookings.map((booking, index) => (
                                <li key={booking._id} className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-3 ${index === 0 ? 'border-emerald-300 bg-emerald-50' : 'border-stone-200 bg-white'}`}>
                                  <div>
                                    <p className="text-sm font-semibold text-forest">
                                      {index === 0 ? 'Next farmer' : `Queue #${booking.queuePosition}`} · {booking.token}
                                    </p>
                                    <p className="mt-1 text-xs text-muted">
                                      {booking.farmerName} · {booking.cropName} · {booking.farmersAhead} ahead · estimated {formatWaitTime(booking.estimatedWaitingMinutes)}
                                    </p>
                                  </div>
                                  {index === 0 && !queue.currentProcessingToken && (
                                    <button type="button" disabled={updatingId === booking._id}
                                      onClick={() => updateStatus(booking, 'called')}
                                      className="rounded-lg bg-forest px-3 py-2 text-xs font-semibold text-white hover:bg-leaf disabled:opacity-60">
                                      {updatingId === booking._id ? 'Calling…' : 'Call next farmer'}
                                    </button>
                                  )}
                                  {index === 0 && queue.currentProcessingToken && (
                                    <span className="text-xs font-medium text-muted">After current token</span>
                                  )}
                                </li>
                              ))}
                            </ol>
                          ) : <p className="mt-3 text-sm text-muted">No farmers are waiting in this slot.</p>}
                          {queue.completedBookings.length > 0 && (
                            <div className="mt-4 border-t border-stone-200 pt-3">
                              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Completed today</p>
                              <p className="mt-1 text-sm text-ink">{queue.completedBookings.map((booking) => booking.token).join(', ')}</p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : <p className="mt-3 text-sm text-muted">No bookings for this centre today.</p>}
                </article>
              ))}
              {!todayQueues.length && <p className="text-sm text-muted">No active centre assignment is available for this account.</p>}
            </div>
          )}
          <p className="mt-4 text-xs leading-5 text-muted">Wait times are estimates, not guarantees. Only farmers marked Arrived appear in the waiting queue.</p>
        </section>
      )}

      <form onSubmit={search} className="mt-6 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_180px_180px_auto_auto]">
        <label className="text-xs font-medium text-muted">Search token, farmer or centre
          <input name="search" value={filters.search} onChange={change} placeholder="Enter a token, name or centre code"
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-ink" />
        </label>
        <label className="text-xs font-medium text-muted">Procurement date
          <input type="date" name="date" value={filters.date} onChange={change}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-ink" />
        </label>
        <label className="text-xs font-medium text-muted">Status
          <select name="status" value={filters.status} onChange={change}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-ink">
            <option value="">All statuses</option>
            {simpleStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
          </select>
        </label>
        <button className="self-end rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-leaf">Search</button>
        <button type="button" onClick={() => {
          setFilters({ search: '', date: '', status: '' });
          setLoading(true);
          setAppliedFilters({});
          setError('');
          setNotice('');
        }} className="self-end rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-ink">Clear</button>
      </form>

      <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-forest">Bookings ({bookings.length})</h2>
        {loading ? <p className="mt-5 text-sm text-muted" role="status">Loading bookings…</p> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                <tr>{['Token', 'Farmer', 'Centre', 'Crop', 'Date / time', 'Quantity', 'Status', 'Update'].map((head) => (
                  <th key={head} className="px-3 py-3">{head}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {bookings.map((booking) => {
                  const transitions = bookingStatusTransitions[booking.status] || [];
                  return (
                    <tr key={booking._id}>
                      <td className="px-3 py-4">
                        <Link to={`${basePath}/${booking._id}`} className="font-semibold text-leaf hover:underline">{booking.token}</Link>
                      </td>
                      <td className="px-3 py-4">{booking.farmer?.name || '—'}</td>
                      <td className="px-3 py-4">{booking.centre?.name || '—'}</td>
                      <td className="px-3 py-4">{booking.crop?.name || '—'}</td>
                      <td className="px-3 py-4">{formatBookingDate(booking.procurementDate)}<p className="mt-1 text-xs text-muted">{booking.slot?.startTime}–{booking.slot?.endTime}</p></td>
                      <td className="px-3 py-4">{decimalString(booking.estimatedQuantity)} q</td>
                      <td className="px-3 py-4">{bookingStatusLabels[booking.status] || booking.status}</td>
                      <td className="px-3 py-4">
                        {transitions.length ? (
                          <select aria-label={`Update status for ${booking.token}`} value=""
                            disabled={updatingId === booking._id}
                            onChange={(event) => updateStatus(booking, event.target.value)}
                            className="rounded-lg border border-stone-300 bg-white px-2 py-2 text-xs">
                            <option value="">{updatingId === booking._id ? 'Saving…' : 'Change status'}</option>
                            {simpleStatuses.filter((status) => transitions.includes(status.value)).map((status) => (
                              <option key={status.value} value={status.value}>{status.label}</option>
                            ))}
                          </select>
                        ) : <span className="text-xs text-muted">No changes</span>}
                      </td>
                    </tr>
                  );
                })}
                {!bookings.length && <tr><td colSpan="8" className="px-3 py-8 text-center text-muted">No bookings match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
