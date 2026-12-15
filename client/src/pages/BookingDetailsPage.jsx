import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { bookingStatusLabels, decimalString, formatBookingDate, formatWaitTime } from '../utils/bookings';
import { localizedName } from '../utils/localizedNames';

export default function BookingDetailsPage() {
  const { bookingId } = useParams();
  const location = useLocation();
  const { user } = useAuth();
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
  const [booking, setBooking] = useState(null);
  const [history, setHistory] = useState([]);
  const [queue, setQueue] = useState(null);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState(null);
  const [queueRefresh, setQueueRefresh] = useState(0);
  const [journey, setJourney] = useState([]);
  const [procurement, setProcurement] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailsError, setDetailsError] = useState(null);
  const [journeyError, setJourneyError] = useState(null);
  const isFarmer = user.role === 'farmer';
  const listPath = isFarmer
    ? '/dashboard/farmer/bookings'
    : user.role === 'operator' ? '/dashboard/operator/bookings' : '/dashboard/super-admin/bookings';
  const currentQueue = queue?.booking?._id === bookingId ? queue : null;
  const currentQueueError = queueError?.bookingId === bookingId ? queueError.message : '';
  const currentDetailsError = detailsError?.bookingId === bookingId ? detailsError.message : '';
  const currentJourneyError = journeyError?.bookingId === bookingId ? journeyError.message : '';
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
        if (active) setDetailsError({
          bookingId,
          message: translateApiMessage(
            requestError.response?.data?.message,
            copyRef.current.language,
            copyRef.current.copy.loadDetailsError,
          ),
        });
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [bookingId]);

  useEffect(() => {
    if (!isFarmer) return undefined;
    let active = true;
    api.get(`/api/v1/procurement/journey/${bookingId}`)
      .then(({ data }) => {
        if (!active) return;
        setJourney(data.journey || []);
        setProcurement(data);
      })
      .catch((requestError) => {
        if (active) setJourneyError({
          bookingId,
          message: translateApiMessage(
            requestError.response?.data?.message,
            copyRef.current.language,
            copyRef.current.copy.loadJourneyError,
          ),
        });
      });
    return () => { active = false; };
  }, [bookingId, isFarmer]);

  useEffect(() => {
    if (!isFarmer) return undefined;
    let active = true;
    api.get(`/api/v1/bookings/${bookingId}/queue-status`)
      .then(({ data }) => { if (active) setQueue(data); })
      .catch((requestError) => {
        if (active) setQueueError({
          bookingId,
          message: translateApiMessage(
            requestError.response?.data?.message,
            copyRef.current.language,
            copyRef.current.copy.refreshQueueError,
          ),
        });
      })
      .finally(() => { if (active) setQueueLoading(false); });
    return () => { active = false; };
  }, [bookingId, isFarmer, queueRefresh]);

  return (
    <div>
      <Link to={listPath} className="inline-flex items-center gap-2 text-sm font-semibold text-leaf hover:underline">
        <ArrowLeft size={16} /> {isFarmer ? copy.backToBookings : copy.manageBookings}
      </Link>
      {currentDetailsError && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(currentDetailsError, language, copy.loadDetailsError)}
      </p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">{copy.loadingDetails}</p> : booking && (
        <>
          {location.state?.confirmed && (
            <div className="mt-5 flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900" role="status">
              <BadgeCheck size={22} /> {copy.bookingConfirmed}
            </div>
          )}
          {location.state?.availabilityRefreshFailed && (
            <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">
              {copy.availabilityRefreshFailure}
            </p>
          )}
          <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{copy.confirmationTitle}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{copy.token}: {booking.token}</h1>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Detail label={copy.farmer} value={booking.farmer?.name} />
              <Detail label={copy.centre} value={localizedName(booking.centre, language)} />
              <Detail label={copy.crop} value={localizedName(booking.crop, language)} />
              <Detail label={copy.season} value={booking.slot?.season?.name} />
              <Detail label={copy.estimatedQuantity} value={`${decimalString(booking.estimatedQuantity)} ${copy.quintals}`} />
              <Detail label={copy.date} value={formatBookingDate(booking.procurementDate, language === 'hi' ? 'hi-IN' : 'en-IN')} />
              <Detail label={copy.timeSlot} value={`${booking.slot?.startTime || '—'}–${booking.slot?.endTime || '—'}`} />
              <Detail label={copy.currentStatus} value={statusLabels[booking.status] || booking.status} />
            </div>
          </section>
          {currentJourneyError && (
            <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
              {copy.journeyError} {translateApiMessage(currentJourneyError, language, copy.loadJourneyError)}
            </p>
          )}
          {isFarmer && (
            <section className="mt-5 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-forest">
                    {(currentQueue?.booking?.status || booking.status) === 'booked'
                      ? copy.estimatedQueueTitle
                      : copy.liveQueueTitle}
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {(currentQueue?.booking?.status || booking.status) === 'booked'
                      ? copy.planArrival
                      : copy.queueScope}
                  </p>
                </div>
                <button type="button" onClick={() => {
                  setQueueLoading(true);
                  setQueueError(null);
                  setQueue(null);
                  setQueueRefresh((current) => current + 1);
                }}
                  disabled={queueIsLoading}
                  className="rounded-xl border border-emerald-700 px-4 py-2 text-sm font-semibold text-forest hover:bg-emerald-50 disabled:opacity-60">
                  {queueIsLoading ? copy.refreshingQueue : copy.refreshQueue}
                </button>
              </div>
              {currentQueueError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
                {translateApiMessage(currentQueueError, language, copy.refreshQueueError)}
              </p>}
              {queueIsLoading ? <p className="mt-4 text-sm text-muted" role="status">{copy.loadingQueue}</p> : currentQueue && (
                <>
                  {currentQueue.booking.status === 'booked' ? (
                    currentQueue.queue.estimated ? (
                      <>
                        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <QueueValue
                            label={copy.scheduledDate}
                            value={formatBookingDate(currentQueue.booking.procurementDate, language === 'hi' ? 'hi-IN' : 'en-IN')}
                          />
                          <QueueValue
                            label={copy.scheduledTime}
                            value={`${currentQueue.booking.slot?.startTime || '—'}–${currentQueue.booking.slot?.endTime || '—'}`}
                          />
                          <QueueValue
                            label={copy.estimatedAhead}
                            value={currentQueue.queue.estimated.estimatedBookingsAhead}
                          />
                          <QueueValue
                            label={copy.estimatedServiceWindow}
                            value={currentQueue.queue.estimated.estimatedServiceWindow || '—'}
                          />
                        </div>
                        <p className="mt-4 text-sm text-ink">{copy.planArrival}</p>
                        <p className="mt-2 text-xs leading-5 text-muted">{copy.queueDisclaimer}</p>
                      </>
                    ) : (
                      <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                        {copy.queueEstimateUnavailable}
                      </p>
                    )
                  ) : (
                    <>
                      {currentQueue.queue.message && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                        {translateApiMessage(currentQueue.queue.message, language, copy.queueEstimateUnavailable)}
                      </p>}
                      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <QueueValue label={copy.bookingToken} value={currentQueue.booking.token} />
                        <QueueValue label={copy.currentStatus} value={statusLabels[currentQueue.booking.status] || currentQueue.booking.status} />
                        <QueueValue label={copy.queuePosition} value={currentQueue.queue.queuePosition == null ? copy.notInLiveQueue : `#${currentQueue.queue.queuePosition}`} />
                        <QueueValue label={copy.farmersAhead} value={currentQueue.queue.farmersAhead ?? '—'} />
                        <QueueValue label={copy.processingToken} value={currentQueue.queue.currentProcessingToken || copy.noProcessing} />
                        <QueueValue label={copy.waitingTime} value={formatWaitTime(currentQueue.queue.estimatedWaitingMinutes, copy.waitTimeUnits)} />
                      </div>
                      <p className="mt-4 text-xs leading-5 text-muted">
                        {copy.processingEstimate} {currentQueue.queue.processingTimeEstimate.source === 'historical'
                          ? copy.basedOnRecentDeliveries.replace('{count}', currentQueue.queue.processingTimeEstimate.samples)
                          : copy.configuredDefault.replace('{minutes}', currentQueue.queue.processingTimeEstimate.minutes)}
                      </p>
                    </>
                  )}
                </>
              )}
            </section>
          )}
          {isFarmer && journey.length > 0 && (
            <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-lg font-semibold text-forest">{copy.journeyTitle}</h2>
              <ol className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {journey.map((stage, index) => (
                  <li key={stage.key} className={`rounded-xl border p-4 ${stage.completed ? 'border-emerald-300 bg-emerald-50' : stage.current ? 'border-blue-400 bg-blue-50' : 'border-stone-200 bg-stone-50'}`}>
                    <p className="font-semibold text-forest">{stage.completed ? '✓' : stage.current ? '●' : `${index + 1}.`} {copy.journeyStages[stage.key] || stage.label}</p>
                    <p className="mt-2 text-xs text-muted">{stage.completed && stage.at ? new Date(stage.at).toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN') : stage.current ? copy.currentStage : copy.pending}</p>
                  </li>
                ))}
              </ol>
              {procurement?.weighment && (
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <Detail label={copy.grossWeight} value={`${decimalString(procurement.weighment.grossWeight)} kg`} />
                  <Detail label={copy.tareWeight} value={`${decimalString(procurement.weighment.tareWeight)} kg`} />
                  <Detail label={copy.netWeight} value={`${decimalString(procurement.weighment.netWeight)} kg (${decimalString(procurement.weighment.netWeightQuintals)} ${copy.quintals})`} />
                </div>
              )}
              {procurement?.quality && (
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <Detail label={copy.qualityStatusLabel} value={copy.qualityStatuses[procurement.quality.assessmentStatus] || procurement.quality.assessmentStatus} />
                  <Detail label={copy.acceptedQuantity} value={`${decimalString(procurement.quality.acceptedQuantity)} ${copy.quintals}`} />
                  <Detail label={copy.remarks} value={procurement.quality.remarks || '—'} />
                </div>
              )}
              {procurement?.payment && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Detail label={copy.grossAmount} value={`₹${decimalString(procurement.payment.grossAmount)}`} />
                  <Detail label={copy.deductions} value={`₹${decimalString(procurement.payment.deductions)}`} />
                  <Detail label={copy.netPayable} value={`₹${decimalString(procurement.payment.netPayableAmount)}`} />
                  <Detail label={copy.remaining} value={`₹${decimalString(procurement.payment.remainingAmount)}`} />
                </div>
              )}
            </section>
          )}
          <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-lg font-semibold text-forest">{copy.statusHistory}</h2>
            {history.length ? (
              <ol className="mt-4 space-y-4">
                {history.map((item) => (
                  <li key={item._id} className="border-l-2 border-emerald-200 pl-4">
                    <p className="font-medium text-forest">{statusLabels[item.newStatus] || item.newStatus}</p>
                    <p className="mt-1 text-xs text-muted">{new Date(item.changedAt).toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN')}</p>
                    {item.actor?.name && <p className="mt-1 text-xs text-muted">{copy.updatedBy} {item.actor.name}</p>}
                    {item.remarks && <p className="mt-1 text-sm text-ink">{item.remarks}</p>}
                  </li>
                ))}
              </ol>
            ) : <p className="mt-3 text-sm text-muted">{copy.noStatusUpdates}</p>}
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
