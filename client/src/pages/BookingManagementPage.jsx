import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import {
  bookingStatusLabels,
  bookingStatusTransitions,
  decimalString,
  formatBookingDate,
  formatWaitTime,
} from '../utils/bookings';
import { localizedField, localizedName } from '../utils/localizedNames';

const simpleStatuses = [
  { value: 'booked', label: bookingStatusLabels.booked },
  { value: 'in_queue', label: bookingStatusLabels.in_queue },
  { value: 'called', label: bookingStatusLabels.called },
  { value: 'weighing', label: bookingStatusLabels.weighing },
  { value: 'quality_check', label: bookingStatusLabels.quality_check },
  { value: 'procured', label: bookingStatusLabels.procured },
  { value: 'rejected', label: bookingStatusLabels.rejected },
  { value: 'cancelled', label: bookingStatusLabels.cancelled },
];

function BookingStatusBadge({ status, statusLabels }) {
  const tone = status === 'procured'
    ? 'bg-emerald-100 text-emerald-900'
    : ['cancelled', 'rejected'].includes(status)
      ? 'bg-red-100 text-red-900'
      : ['called', 'weighing', 'quality_check'].includes(status)
        ? 'bg-blue-100 text-blue-900'
        : 'bg-amber-100 text-amber-900';
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>
      {statusLabels[status] || status}
    </span>
  );
}

export default function BookingManagementPage({ queueOnly = false }) {
  const { user } = useAuth();
  const { language, t, translate } = useLanguage();
  const copy = t.uiText.bookingManagement;
  const isOperator = user.role === 'operator';
  const basePath = isOperator ? '/dashboard/operator/bookings' : '/dashboard/super-admin/bookings';
  const statusLabels = {
    ...bookingStatusLabels,
    booked: t.booking.bookedStatus,
    in_queue: t.booking.arrivedStatus,
    called: t.booking.inProgressStatus,
    procured: t.booking.completedStatus,
    cancelled: t.booking.cancelledStatus,
    weighing: t.booking.weighingStatus,
    quality_check: t.booking.qualityStatus,
    rejected: t.booking.rejectedStatus,
  };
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
    if (queueOnly) {
      return undefined;
    }
    let active = true;
    api.get('/api/v1/bookings', { params: appliedFilters })
      .then(({ data }) => { if (active) setBookings(data.bookings); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || copy.bookingLoadError);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [appliedFilters, queueOnly]);

  useEffect(() => {
    if (!isOperator) {
      return undefined;
    }
    let active = true;
    api.get('/api/v1/queue/operator')
      .then(({ data }) => { if (active) setTodayQueues(data.queues); })
      .catch((requestError) => {
        if (active) setQueueError(requestError.response?.data?.message || copy.queueLoadError);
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
    if (nextStatus === 'cancelled' && !window.confirm(copy.cancelBookingConfirm.replace('{token}', booking.token))) return;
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
      setError(requestError.response?.data?.message || copy.statusUpdateError);
    } finally {
      setUpdatingId('');
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{translate(isOperator ? 'Assigned centres' : 'Administration')}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{translate(queueOnly ? 'Queue Management' : isOperator ? 'Booking Management' : 'Manage Bookings')}</h1>
      <p className="mt-2 text-sm text-muted">
        {translate(queueOnly ? 'Track currently processing, waiting and completed bookings for today.' : isOperator ? 'Search bookings for centres assigned to your account and update their status.' : 'Search bookings and update their simple procurement status.')}
      </p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, translate('Could not complete the request.'))}
      </p>}
      {notice && <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
        {translateApiMessage(notice, language, copy.statusUpdated)}
      </p>}

      {isOperator && (
        <section className="mt-6 rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-forest">{translate('Today’s centre queues')}</h2>
              <p className="mt-1 text-sm text-muted">{translate('Queue positions are separate for each time slot.')}</p>
            </div>
            <button type="button" onClick={() => {
              setQueueLoading(true);
              setQueueError('');
              setQueueRefresh((current) => current + 1);
            }}
              disabled={queueLoading}
              className="rounded-xl border border-emerald-700 px-4 py-2 text-sm font-semibold text-forest hover:bg-emerald-50 disabled:opacity-60">
              {translate(queueLoading ? 'Refreshing…' : 'Refresh queues')}
            </button>
          </div>
          {queueError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            {translateApiMessage(queueError, language, translate('Could not complete the request.'))}
          </p>}
          {queueLoading ? <p className="mt-4 text-sm text-muted" role="status">{translate('Loading today’s queues…')}</p> : (
            <div className="mt-4 space-y-5">
              {todayQueues.map((centre) => (
                <article key={centre.centre._id} className="rounded-xl border border-stone-200 p-4">
                  <h3 className="font-semibold text-forest">{localizedName(centre.centre, language)} <span className="font-normal text-muted">· {centre.date}</span></h3>
                  {centre.queues.length ? (
                    <div className="mt-4 space-y-4">
                      {centre.queues.map((queue) => (
                        <div key={queue.slotId} className="rounded-xl bg-canvas p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-ink">{localizedField(queue.cropName, queue.cropNameHi, language)} · {queue.startTime}–{queue.endTime}</p>
                            <p className="text-xs text-muted">
                              {queue.waitingBookings.length} {translate('waiting')} · {queue.processingBookings.length} {translate('processing')} · {queue.completedBookings.length} {translate('completed')}
                            </p>
                          </div>
                          <p className="mt-2 text-sm text-forest">
                            {translate('Currently processing:')} <span className="font-semibold">{queue.currentProcessingToken || translate('None')}</span>
                            {queue.confirmedNotArrivedCount > 0 && <span className="ml-3 text-muted">{queue.confirmedNotArrivedCount} {translate('confirmed, not arrived')}</span>}
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            {translate('Wait estimate uses')} {queue.processingTimeEstimate.source === 'historical'
                              ? copy.waitEstimateHistorical.replace('{minutes}', queue.processingTimeEstimate.minutes).replace('{samples}', queue.processingTimeEstimate.samples)
                              : copy.waitEstimateDefault.replace('{minutes}', queue.processingTimeEstimate.minutes)}.
                          </p>
                          {queue.processingBookings.map((booking) => (
                            <div key={booking._id} className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-3">
                              <div>
                                <p className="text-sm font-semibold text-blue-950">{translate('Processing')} · {booking.token}</p>
                                <p className="mt-1 text-xs text-blue-900">{booking.farmerName} · {localizedField(booking.cropName, booking.cropNameHi, language)} · {translate('position')} {booking.queuePosition} · {translate('estimated')} {formatWaitTime(booking.estimatedWaitingMinutes, t.booking.waitTimeUnits)}</p>
                              </div>
                              {booking.status === 'called' && (
                                <button type="button" disabled={updatingId === booking._id}
                                  onClick={() => updateStatus(booking, 'procured')}
                                  className="rounded-lg border border-blue-800 px-3 py-2 text-xs font-semibold text-blue-950 disabled:opacity-60">
                                  {translate(updatingId === booking._id ? 'Saving…' : 'Mark completed')}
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
                                      {index === 0 ? translate('Next farmer') : copy.queueNumber.replace('{position}', booking.queuePosition)} · {booking.token}
                                    </p>
                                    <p className="mt-1 text-xs text-muted">
                                      {booking.farmerName} · {localizedField(booking.cropName, booking.cropNameHi, language)} · {booking.farmersAhead} {translate('ahead')} · {translate('estimated')} {formatWaitTime(booking.estimatedWaitingMinutes, t.booking.waitTimeUnits)}
                                    </p>
                                  </div>
                                  {index === 0 && !queue.currentProcessingToken && (
                                    <button type="button" disabled={updatingId === booking._id}
                                      onClick={() => updateStatus(booking, 'called')}
                                      className="rounded-lg bg-forest px-3 py-2 text-xs font-semibold text-white hover:bg-leaf disabled:opacity-60">
                                      {translate(updatingId === booking._id ? 'Calling…' : 'Call next farmer')}
                                    </button>
                                  )}
                                  {index === 0 && queue.currentProcessingToken && (
                                    <span className="text-xs font-medium text-muted">{translate('After current token')}</span>
                                  )}
                                </li>
                              ))}
                            </ol>
                          ) : <p className="mt-3 text-sm text-muted">{translate('No farmers are waiting in this slot.')}</p>}
                          {queue.completedBookings.length > 0 && (
                            <div className="mt-4 border-t border-stone-200 pt-3">
                              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{translate('Completed today')}</p>
                              <ul className="mt-2 space-y-2">
                                {queue.completedBookings.map((booking) => (
                                  <li key={booking._id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
                                    <span><b>{booking.token}</b> · {booking.farmerName} · {localizedField(booking.cropName, booking.cropNameHi, language)}</span>
                                    <BookingStatusBadge status={booking.status} statusLabels={statusLabels} />
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : <p className="mt-3 text-sm text-muted">{translate('No bookings for this centre today.')}</p>}
                </article>
              ))}
              {!todayQueues.length && <p className="text-sm text-muted">{translate('No active centre assignment is available for this account.')}</p>}
            </div>
          )}
          <p className="mt-4 text-xs leading-5 text-muted">{translate('Wait times are estimates, not guarantees. Only farmers marked Arrived appear in the waiting queue.')}</p>
        </section>
      )}

      {!queueOnly && <form onSubmit={search} className="mt-6 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_180px_180px_auto_auto]">
        <label className="text-xs font-medium text-muted">{translate('Search token, farmer or centre')}
          <input name="search" value={filters.search} onChange={change} placeholder={translate('Enter a token, name or centre code')}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-ink" />
        </label>
        <label className="text-xs font-medium text-muted">{translate('Procurement date')}
          <input type="date" name="date" value={filters.date} onChange={change}
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-ink" />
        </label>
        <label className="text-xs font-medium text-muted">{translate('Status')}
          <select name="status" value={filters.status} onChange={change}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-ink">
            <option value="">{translate('All statuses')}</option>
            {simpleStatuses.map((status) => <option key={status.value} value={status.value}>{statusLabels[status.value] || status.label}</option>)}
          </select>
        </label>
        <button className="self-end rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-leaf">{translate('Search')}</button>
        <button type="button" onClick={() => {
          setFilters({ search: '', date: '', status: '' });
          setLoading(true);
          setAppliedFilters({});
          setError('');
          setNotice('');
        }} className="self-end rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-ink">{translate('Clear')}</button>
      </form>}

      {!queueOnly && <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-forest">{translate('Bookings ({count})').replace('{count}', bookings.length)}</h2>
        {loading ? <p className="mt-5 text-sm text-muted" role="status">{translate('Loading bookings…')}</p> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                <tr>{['Token', 'Farmer', 'Centre', 'Crop', 'Date / time', 'Quantity', 'Status', 'Update', 'Details'].map((head) => (
                  <th key={head} className="px-3 py-3">{translate(head)}</th>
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
                      <td className="px-3 py-4">{localizedName(booking.centre, language) || '—'}</td>
                      <td className="px-3 py-4">{localizedName(booking.crop, language) || '—'}</td>
                      <td className="px-3 py-4">{formatBookingDate(booking.procurementDate, language === 'hi' ? 'hi-IN' : 'en-IN')}<p className="mt-1 text-xs text-muted">{booking.slot?.startTime}–{booking.slot?.endTime}</p></td>
                      <td className="px-3 py-4">{decimalString(booking.estimatedQuantity)} q</td>
                      <td className="px-3 py-4"><BookingStatusBadge status={booking.status} statusLabels={statusLabels} /></td>
                      <td className="px-3 py-4">
                        {transitions.length ? (
                          <select aria-label={`${translate('Update status for')} ${booking.token}`} value=""
                            disabled={updatingId === booking._id}
                            onChange={(event) => updateStatus(booking, event.target.value)}
                            className="rounded-lg border border-stone-300 bg-white px-2 py-2 text-xs">
                            <option value="">{translate(updatingId === booking._id ? 'Saving…' : 'Change status')}</option>
                            {simpleStatuses.filter((status) => transitions.includes(status.value)).map((status) => (
                              <option key={status.value} value={status.value}>{statusLabels[status.value] || status.label}</option>
                            ))}
                          </select>
                        ) : <span className="text-xs text-muted">{translate('No changes')}</span>}
                      </td>
                      <td className="px-3 py-4">
                        <Link to={`${basePath}/${booking._id}`} className="whitespace-nowrap text-xs font-semibold text-leaf hover:underline">{translate('View details')}</Link>
                      </td>
                    </tr>
                  );
                })}
                {!bookings.length && <tr><td colSpan="9" className="px-3 py-8 text-center text-muted">{translate('No bookings match these filters.')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>}
    </div>
  );
}
