import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import {
  bookingStatusLabels,
  decimalString,
  formatBookingDate,
} from '../utils/bookings';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedName } from '../utils/localizedNames';

const initialPayment = () => ({
  amount: '',
  referenceNumber: '',
  paymentDate: new Date().toISOString().slice(0, 10),
  deductions: '0',
});

function StepHeading({ number, title, detail }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-forest">{number}</span>
      <div>
        <h3 className="font-semibold text-forest">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-muted">{detail}</p>
      </div>
    </div>
  );
}

function InputField({ label, ...props }) {
  return (
    <label className="block text-sm font-medium text-ink">
      {label}
      <input {...props} className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-ink focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100" />
    </label>
  );
}

async function fetchProcurementLists(showProcessing, showPayments) {
  const requests = [];
  if (showProcessing) requests.push(api.get('/api/v1/procurement/arrived'));
  if (showPayments) requests.push(api.get('/api/v1/procurement/accepted'));
  const responses = await Promise.all(requests);
  let responseIndex = 0;
  const arrivedResponse = showProcessing ? responses[responseIndex++] : null;
  const acceptedResponse = showPayments ? responses[responseIndex] : null;
  if (arrivedResponse && !Array.isArray(arrivedResponse.data.bookings)) {
    throw new Error('The arrived-bookings service returned an unexpected response.');
  }
  if (acceptedResponse && !Array.isArray(acceptedResponse.data.bookings)) {
    throw new Error('The accepted-bookings service returned an unexpected response.');
  }
  return {
    arrived: arrivedResponse ? arrivedResponse.data.bookings : [],
    accepted: acceptedResponse ? acceptedResponse.data.bookings : [],
  };
}

export default function ProcurementProcessingPage({ mode = 'all' }) {
  const { language, t, translate } = useLanguage();
  const copy = t.uiText.processing;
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
  const showProcessing = mode !== 'payments';
  const showPayments = mode !== 'processing';
  const [arrived, setArrived] = useState([]);
  const [accepted, setAccepted] = useState([]);
  const [selected, setSelected] = useState(null);
  const [grossWeight, setGrossWeight] = useState('');
  const [tareWeight, setTareWeight] = useState('0');
  const [acceptedQuantity, setAcceptedQuantity] = useState('');
  const [rejectedQuantity, setRejectedQuantity] = useState('0');
  const [moisture, setMoisture] = useState('');
  const [assessmentStatus, setAssessmentStatus] = useState('accepted');
  const [remarks, setRemarks] = useState('');
  const [paymentForms, setPaymentForms] = useState({});
  const [savingStep, setSavingStep] = useState('');
  const [savingPayment, setSavingPayment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const { arrived: latestArrived, accepted: latestAccepted } = await fetchProcurementLists(showProcessing, showPayments);
      if (showProcessing) {
        setArrived(latestArrived);
        setSelected((current) => current
          ? latestArrived.find((booking) => booking._id === current._id) || current
          : current);
      }
      if (showPayments) setAccepted(latestAccepted);
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load procurement work.');
    } finally {
      setLoading(false);
    }
  }, [showPayments, showProcessing]);

  useEffect(() => {
    let active = true;
    fetchProcurementLists(showProcessing, showPayments)
      .then(({ arrived: latestArrived, accepted: latestAccepted }) => {
        if (!active) return;
        if (showProcessing) {
          setArrived(latestArrived);
          setSelected((current) => current
            ? latestArrived.find((booking) => booking._id === current._id) || current
            : current);
        }
        if (showPayments) setAccepted(latestAccepted);
        setError('');
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load procurement work.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [showPayments, showProcessing]);

  function selectBooking(booking) {
    setSelected(booking);
    setGrossWeight(decimalString(booking.weighment?.grossWeight));
    setTareWeight(decimalString(booking.weighment?.tareWeight) || '0');
    setAcceptedQuantity(decimalString(booking.quality?.acceptedQuantity) || decimalString(booking.weighment?.netWeightQuintals));
    setRejectedQuantity(decimalString(booking.quality?.rejectedQuantity) || '0');
    setMoisture(decimalString(booking.quality?.moisturePercentage));
    setAssessmentStatus(booking.quality?.assessmentStatus || 'accepted');
    setRemarks(booking.quality?.remarks || '');
    setNotice('');
    setError('');
  }

  async function submitWeighment(event) {
    event.preventDefault();
    setSavingStep('weighment');
    setError('');
    try {
      await api.patch(`/api/v1/procurement/${selected._id}/weighment`, { grossWeight, tareWeight });
      setNotice('Weighment recorded.');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not record weighment.');
    } finally {
      setSavingStep('');
    }
  }

  async function submitQuality(event) {
    event.preventDefault();
    setSavingStep('quality');
    setError('');
    try {
      await api.patch(`/api/v1/procurement/${selected._id}/quality`, {
        acceptedQuantity,
        rejectedQuantity,
        moisturePercentage: Number(moisture),
        assessmentStatus,
        remarks,
      });
      setNotice('Quality assessment recorded.');
      await load();
      try {
        const { data } = await api.get(`/api/v1/procurement/journey/${selected._id}`);
        setSelected((current) => current ? {
          ...current,
          status: data.booking.status,
          weighment: data.weighment,
          quality: data.quality,
        } : current);
      } catch (refreshError) {
        setError(refreshError.response?.data?.message || 'Quality assessment was saved, but its result could not be refreshed.');
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not record quality assessment.');
    } finally {
      setSavingStep('');
    }
  }

  function changePayment(bookingId, field, value) {
    setPaymentForms((current) => ({
      ...current,
      [bookingId]: { ...(current[bookingId] || initialPayment()), [field]: value },
    }));
  }

  async function submitPayment(event, booking) {
    event.preventDefault();
    setSavingPayment(booking._id);
    setError('');
    try {
      await api.post(`/api/v1/procurement/${booking._id}/payment`, paymentForms[booking._id] || initialPayment());
      setNotice('Manual/demo payment recorded. No real bank transfer was made.');
      setPaymentForms((current) => ({ ...current, [booking._id]: initialPayment() }));
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not record payment.');
    } finally {
      setSavingPayment('');
    }
  }

  const netWeight = grossWeight && tareWeight && Number(grossWeight) >= Number(tareWeight)
    ? (Number(grossWeight) - Number(tareWeight)).toString()
    : '';
  const title = mode === 'payments'
    ? 'Payment Management'
    : mode === 'processing'
      ? 'Weighment & Quality'
      : 'Procurement Processing';
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';

  return (
    <div>
    <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{translate('Procurement operations')}</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{translate(title)}</h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        {showPayments && !showProcessing
        ? translate('Review amounts due and record manual/demo payments for accepted procurement only.')
        : translate('Select an assigned-centre booking and follow the existing weighment and quality workflow.')}
      </p>
    {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
      {translateApiMessage(error, language, translate('Could not complete the request.'))}
    </p>}
    {notice && <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{translate(notice)}</p>}

      {showProcessing && (
        <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.5fr)]">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-semibold text-forest">{translate('Step 1 · Booking details')}</h2>
            <p className="mt-1 text-sm text-muted">{translate('Arrived bookings assigned to your centre.')}</p>
            <div className="mt-4 space-y-2">
              {arrived.map((booking) => (
                <button key={booking._id} type="button" onClick={() => selectBooking(booking)}
                  aria-pressed={selected?._id === booking._id}
                  className={`w-full rounded-xl border p-3 text-left transition ${selected?._id === booking._id ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-100' : 'border-stone-200 hover:border-emerald-200 hover:bg-stone-50'}`}>
                  <span className="font-semibold text-forest">{booking.token}</span>
                  <span className="mt-1 block text-sm text-ink">{booking.farmer?.name || translate('Farmer')} · {localizedName(booking.crop, language) || translate('Crop')}</span>
                  <span className="mt-1 block text-xs text-muted">{localizedName(booking.centre, language)} · {formatBookingDate(booking.procurementDate, locale)} · {statusLabels[booking.status] || booking.status}</span>
                </button>
              ))}
              {!arrived.length && <p className="rounded-xl bg-canvas p-4 text-sm text-muted">{translate(loading ? 'Loading arrived bookings…' : 'No arrived bookings are available.')}</p>}
            </div>
          </section>

          <div className="space-y-4">
            {!selected ? (
              <section className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-muted">
                {translate('Select a booking to view its weighment and quality steps.')}
              </section>
            ) : (
              <>
                <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                  <StepHeading number="1" title={`${translate('Booking')} ${selected.token}`} detail={`${selected.farmer?.name || translate('Farmer')} · ${localizedName(selected.crop, language) || translate('Crop')} · ${localizedName(selected.centre, language) || translate('Assigned centre')}`} />
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-canvas p-3"><p className="text-xs text-muted">{translate('Procurement date')}</p><p className="mt-1 text-sm font-medium text-forest">{formatBookingDate(selected.procurementDate, locale)}</p></div>
                    <div className="rounded-xl bg-canvas p-3"><p className="text-xs text-muted">{translate('Booking quantity')}</p><p className="mt-1 text-sm font-medium text-forest">{decimalString(selected.estimatedQuantity)} {translate('quintals')}</p></div>
                    <div className="rounded-xl bg-canvas p-3"><p className="text-xs text-muted">{translate('Current status')}</p><p className="mt-1 text-sm font-medium text-forest">{statusLabels[selected.status] || selected.status}</p></div>
                  </div>
                </section>

                <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                  <StepHeading number="2" title={translate('Weighment record')} detail={translate('Enter gross and tare weight. Existing net-weight calculation is retained.')} />
                  <form onSubmit={submitWeighment} className="mt-5 grid gap-3 sm:grid-cols-2">
                    <InputField label={translate('Gross weight (kg)')} type="number" min="0.01" step="0.01" required value={grossWeight} onChange={(event) => setGrossWeight(event.target.value)} />
                    <InputField label={translate('Tare weight (kg)')} type="number" min="0" step="0.01" required value={tareWeight} onChange={(event) => setTareWeight(event.target.value)} />
                    <p className="rounded-xl bg-canvas px-3 py-2.5 text-sm text-muted sm:col-span-2">
                      {translate('Calculated net weight:')} <b className="text-forest">{netWeight ? `${netWeight} kg / ${(Number(netWeight) / 100).toFixed(4)} ${translate('quintals')}` : '—'}</b>
                    </p>
                    <button disabled={savingStep !== '' || Boolean(selected.weighment)} className="rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60 sm:col-span-2">
                      {translate(savingStep === 'weighment' ? 'Saving weighment…' : selected.weighment ? 'Weighment recorded' : 'Record weighment')}
                    </button>
                  </form>
                </section>

                <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                  <StepHeading number="3" title={translate('Quality assessment')} detail={translate('Enter the existing accepted/rejected quantities, moisture and remarks.')} />
                  <form onSubmit={submitQuality} className="mt-5 grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-ink">{translate('Assessment')}
                      <select value={assessmentStatus} onChange={(event) => setAssessmentStatus(event.target.value)} className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5">
                        <option value="accepted">{translate('Accepted')}</option><option value="rejected">{translate('Rejected')}</option>
                      </select>
                    </label>
                    <InputField label={translate('Moisture (%)')} type="number" min="0" max="100" step="0.01" required value={moisture} onChange={(event) => setMoisture(event.target.value)} />
                    <InputField label={translate('Accepted quantity (quintals)')} type="number" min="0" step="0.0001" required value={acceptedQuantity} onChange={(event) => setAcceptedQuantity(event.target.value)} />
                    <InputField label={translate('Rejected quantity (quintals)')} type="number" min="0" step="0.0001" required value={rejectedQuantity} onChange={(event) => setRejectedQuantity(event.target.value)} />
                    <label className="block text-sm font-medium text-ink sm:col-span-2">{translate('Remarks')}
                      <textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} rows="3" className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5" />
                    </label>
                    {!selected.weighment && <p className="text-xs text-muted sm:col-span-2">{translate('Record weighment before starting the quality assessment.')}</p>}
                    <button disabled={savingStep !== '' || !selected.weighment || selected.status === 'rejected'} className="rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50 disabled:opacity-60 sm:col-span-2">
                      {translate(savingStep === 'quality' ? 'Saving assessment…' : selected.status === 'rejected' ? 'Assessment complete' : 'Record quality assessment')}
                    </button>
                  </form>
                </section>

                <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm sm:p-6">
                  <StepHeading number="4" title={translate('Procurement result')} detail={translate('Result from the current booking and recorded assessment.')} />
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-white p-3"><p className="text-xs text-muted">{translate('Booking status')}</p><p className="mt-1 text-sm font-semibold text-forest">{statusLabels[selected.status] || selected.status}</p></div>
                    <div className="rounded-xl bg-white p-3"><p className="text-xs text-muted">{translate('Net weight')}</p><p className="mt-1 text-sm font-semibold text-forest">{selected.weighment ? `${decimalString(selected.weighment.netWeight)} kg` : translate('Not recorded')}</p></div>
                    <div className="rounded-xl bg-white p-3"><p className="text-xs text-muted">{translate('Accepted quantity')}</p><p className="mt-1 text-sm font-semibold text-forest">                    {selected.quality ? `${decimalString(selected.quality.acceptedQuantity)} q · ${selected.quality.assessmentStatus === 'accepted' ? copy.accepted : copy.rejected}` : translate('Not assessed')}</p></div>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      )}

      {showPayments && (
        <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-forest">{translate('Accepted procurement payments')}</h2>
              <p className="mt-1 text-sm text-muted">{translate('Payments are recorded manually for demonstration; no real payment gateway is used.')}</p>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">{translate('Manual / Demo only')}</span>
          </div>
          <div className="mt-5 space-y-4">
            {accepted.map((booking) => {
              const form = paymentForms[booking._id] || initialPayment();
              return (
                <article key={booking._id} className="rounded-2xl border border-stone-200 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-forest">{booking.farmer?.name || translate('Farmer')} · {booking.token}</h3>
                      <p className="mt-1 text-sm text-muted">{localizedName(booking.crop, language) || translate('Crop')} · {localizedName(booking.centre, language) || translate('Assigned centre')} · {booking.farmer?.phone || translate('No phone on file')}</p>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
                      {statusLabels[booking.status] || booking.status}
                    </span>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      ['Accepted quantity', `${booking.acceptedQuantity} q`],
                      ['Procurement rate', `₹${booking.applicableRate}/q`],
                      ['Net payable amount', `₹${booking.netPayableAmount}`],
                      ['Already paid / remaining', `₹${booking.amountPaid} / ₹${booking.remainingAmount}`],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-xl bg-canvas p-3">
                        <p className="text-xs text-muted">{translate(label)}</p><p className="mt-1 text-sm font-semibold text-forest">{value}</p>
                      </div>
                    ))}
                  </div>

                  {booking.payment?.transactions?.length > 0 && (
                    <div className="mt-4 rounded-xl border border-stone-200 p-3">
                      <h4 className="text-sm font-semibold text-forest">{translate('Payment history')}</h4>
                      <ul className="mt-2 space-y-2">
                        {booking.payment.transactions.map((transaction) => (
                          <li key={transaction._id || transaction.referenceNumber} className="flex flex-wrap justify-between gap-2 text-xs text-muted">
                            <span>₹{decimalString(transaction.amount)} · {translate('Ref')} {transaction.referenceNumber} · {formatBookingDate(transaction.paymentDate, locale)}</span>
                            <span className="font-semibold text-amber-800">{translate(transaction.demo ? 'Demo/manual' : 'Recorded payment')}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <form onSubmit={(event) => submitPayment(event, booking)} className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                    <InputField aria-label={`${translate('Payment amount (₹)')} ${booking.token}`} label={translate('Payment amount (₹)')} type="number" min="0.01" step="0.01" required value={form.amount} onChange={(event) => changePayment(booking._id, 'amount', event.target.value)} />
                    <InputField aria-label={`${translate('Reference number')} ${booking.token}`} label={translate('Reference number')} required value={form.referenceNumber} onChange={(event) => changePayment(booking._id, 'referenceNumber', event.target.value)} />
                    <InputField aria-label={`${translate('Payment date')} ${booking.token}`} label={translate('Payment date')} type="date" required value={form.paymentDate} onChange={(event) => changePayment(booking._id, 'paymentDate', event.target.value)} />
                    <InputField aria-label={`${translate('Deductions (₹)')} ${booking.token}`} label={translate('Deductions (₹)')} type="number" min="0" step="0.01" value={form.deductions} onChange={(event) => changePayment(booking._id, 'deductions', event.target.value)} />
                    <button disabled={savingPayment !== ''} className="self-end rounded-xl bg-forest px-3 py-2.5 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">
                      {translate(savingPayment === booking._id ? 'Recording…' : 'Record manual/demo payment')}
                    </button>
                  </form>
                </article>
              );
            })}
            {!accepted.length && <p className="rounded-xl bg-canvas p-4 text-sm text-muted">{translate(loading ? 'Loading accepted bookings…' : 'No accepted procurement bookings are ready for payment.')}</p>}
          </div>
        </section>
      )}
    </div>
  );
}
