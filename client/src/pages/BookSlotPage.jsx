import { CalendarDays } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import api from '../services/api';
import { bookingPrefill, dateKey, formatBookingDate, relationId } from '../utils/bookings';
import { localizedName } from '../utils/localizedNames';

const emptyForm = {
  centreId: '',
  cropId: '',
  seasonId: '',
  procurementDate: '',
  slotId: '',
  estimatedQuantity: '',
};

export default function BookSlotPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { language, t } = useLanguage();
  const copy = t.booking;
  const copyRef = useRef({ language, copy });
  useEffect(() => { copyRef.current = { language, copy }; }, [language, copy]);
  const [centres, setCentres] = useState([]);
  const [crops, setCrops] = useState([]);
  const [rates, setRates] = useState([]);
  const [slots, setSlots] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [form, setForm] = useState(() => ({ ...emptyForm, ...bookingPrefill(searchParams) }));
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [slotsError, setSlotsError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/api/v1/farmer/centres'),
      api.get('/api/v1/farmer/crops'),
      api.get('/api/v1/farmer/crop-rates'),
    ]).then(([centreResponse, cropResponse, rateResponse]) => {
      if (!active) return;
      setCentres(centreResponse.data.centres);
      setCrops(cropResponse.data.crops);
      setRates(rateResponse.data.cropRates);
    }).catch((requestError) => {
      if (active) setError(translateApiMessage(
        requestError.response?.data?.message,
        copyRef.current.language,
        copyRef.current.copy.loadOptionsError,
      ));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const applicableRates = useMemo(() => rates.filter((rate) => (
    !rate.centre || relationId(rate.centre) === form.centreId
  )), [form.centreId, rates]);
  const availableCrops = useMemo(() => {
    const cropIds = new Set(applicableRates.map((rate) => relationId(rate.crop)));
    return crops.filter((crop) => cropIds.has(crop._id));
  }, [applicableRates, crops]);
  const availableSeasons = useMemo(() => {
    const seasonIds = new Set(applicableRates
      .filter((rate) => relationId(rate.crop) === form.cropId)
      .map((rate) => relationId(rate.season)));
    return [...new Map(applicableRates
      .filter((rate) => relationId(rate.crop) === form.cropId && seasonIds.has(relationId(rate.season)))
      .map((rate) => [relationId(rate.season), rate.season])).values()];
  }, [applicableRates, form.cropId]);
  const availableDates = useMemo(() => availability.map((day) => ({
    ...day,
    key: dateKey(day.date),
  })), [availability]);
  const dateSlots = useMemo(() => slots.filter(
    (slot) => dateKey(slot.date) === form.procurementDate,
  ), [form.procurementDate, slots]);
  const selectedCentre = centres.find((centre) => centre._id === form.centreId);
  const selectedCrop = crops.find((crop) => crop._id === form.cropId);
  const selectedSeason = availableSeasons.find((season) => season._id === form.seasonId);
  const selectedSlot = dateSlots.find((slot) => slot._id === form.slotId);
  const selectedAvailability = availableDates.find((day) => day.key === form.procurementDate);
  const hasRateForSelection = applicableRates.some((rate) => (
    relationId(rate.crop) === form.cropId &&
    relationId(rate.season) === form.seasonId
  ));

  useEffect(() => {
    if (!form.centreId || !form.cropId || !form.seasonId) {
      return undefined;
    }
    let active = true;
    api.get('/api/v1/bookings/available-slots', {
      params: {
        centreId: form.centreId,
        cropId: form.cropId,
        seasonId: form.seasonId,
      },
    }).then(({ data }) => {
      if (active) {
        setSlots(data.slots);
        setAvailability(data.dates || []);
      }
    }).catch((requestError) => {
      if (active) {
        setSlots([]);
        setAvailability([]);
        setSlotsError(translateApiMessage(
          requestError.response?.data?.message,
          copyRef.current.language,
          copyRef.current.copy.availabilityError,
        ));
      }
    }).finally(() => {
      if (active) setSlotsLoading(false);
    });
    return () => { active = false; };
  }, [form.centreId, form.cropId, form.seasonId]);

  function change(event) {
    const { name, value } = event.target;
    setError('');
    if (name === 'centreId') {
      setForm({ ...emptyForm, centreId: value });
      setSlots([]);
      setAvailability([]);
      setSlotsLoading(false);
      setSlotsError('');
    } else if (name === 'cropId') {
      setForm((current) => ({ ...current, cropId: value, seasonId: '', procurementDate: '', slotId: '' }));
      setSlots([]);
      setAvailability([]);
      setSlotsLoading(false);
      setSlotsError('');
    } else if (name === 'seasonId') {
      setForm((current) => ({ ...current, seasonId: value, procurementDate: '', slotId: '' }));
      setSlots([]);
      setAvailability([]);
      setSlotsLoading(Boolean(form.centreId && form.cropId && value));
      setSlotsError('');
    } else if (name === 'procurementDate') {
      setForm((current) => ({ ...current, procurementDate: value, slotId: '' }));
    } else {
      setForm((current) => ({ ...current, [name]: value }));
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!Number.isFinite(Number(form.estimatedQuantity)) || Number(form.estimatedQuantity) <= 0) {
      setError(copy.quantityError);
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('/api/v1/bookings', form);
      let availabilityRefreshFailed = false;
      try {
        const availabilityResponse = await api.get('/api/v1/bookings/available-slots', {
          params: {
            centreId: form.centreId,
            cropId: form.cropId,
            seasonId: form.seasonId,
          },
        });
        setSlots(availabilityResponse.data.slots);
        setAvailability(availabilityResponse.data.dates || []);
      } catch {
        availabilityRefreshFailed = true;
      }
      navigate(`/dashboard/farmer/bookings/${data.booking._id}`, {
        state: { confirmed: true, availabilityRefreshFailed },
      });
    } catch (requestError) {
      setError(translateApiMessage(requestError.response?.data?.message, language, copy.confirmError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{copy.farmerServices}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{copy.bookTitle}</h1>
      <p className="mt-2 text-sm text-muted">{copy.chooseOptions}</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, copy.confirmError)}
      </p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">{copy.loadingOptions}</p> : (
        <form onSubmit={submit} className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-ink">{copy.centre}
              <select required name="centreId" value={form.centreId} onChange={change}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3">
                <option value="">{copy.selectCentre}</option>
                {centres.map((centre) => <option key={centre._id} value={centre._id}>{localizedName(centre, language)} · {centre.district}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">{copy.crop}
              <select required name="cropId" value={form.cropId} onChange={change} disabled={!form.centreId}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 disabled:bg-stone-50">
                <option value="">{copy.selectCrop}</option>
                {availableCrops.map((crop) => <option key={crop._id} value={crop._id}>{localizedName(crop, language)}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">{copy.season}
              <select required name="seasonId" value={form.seasonId} onChange={change} disabled={!form.cropId}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 disabled:bg-stone-50">
                <option value="">{copy.selectSeason}</option>
                {availableSeasons.map((season) => <option key={season._id} value={season._id}>{season.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">{copy.quantity}
              <input required type="number" min="0.01" step="0.01" name="estimatedQuantity"
                value={form.estimatedQuantity} onChange={change}
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3" />
            </label>
          </div>

          {form.centreId && !availableCrops.length && !loading && (
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{copy.noRateOptions}</p>
          )}
          {form.seasonId && slotsLoading && <p className="mt-4 text-sm text-muted" role="status">{copy.loadingAvailability}</p>}
          {slotsError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            {translateApiMessage(slotsError, language, copy.availabilityError)}
          </p>}
          {form.seasonId && !slotsError && !slotsLoading && !availableDates.length && (
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {hasRateForSelection ? copy.noDates : copy.noRate}
            </p>
          )}
          {form.seasonId && availableDates.length > 0 && (
            <section className="mt-6" aria-label={copy.availabilityTitle}>
              <div className="flex items-start gap-3">
                <CalendarDays className="mt-1 shrink-0 text-leaf" size={20} aria-hidden="true" />
                <div>
                  <h2 className="font-semibold text-forest">{copy.availabilityTitle}</h2>
                  <p className="mt-1 text-sm text-muted">{copy.availabilityHelp}</p>
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {availableDates.map((day) => (
                  <button
                    key={day.key}
                    type="button"
                    aria-pressed={form.procurementDate === day.key}
                    onClick={() => setForm((current) => ({
                      ...current,
                      procurementDate: day.key,
                      slotId: '',
                    }))}
                    className={`rounded-xl border p-4 text-left transition ${
                      form.procurementDate === day.key
                        ? 'border-emerald-700 bg-emerald-50'
                        : 'border-stone-200 bg-white hover:border-emerald-500'
                    }`}
                  >
                    <span className="font-semibold text-forest">
                      {formatBookingDate(day.date, language === 'hi' ? 'hi-IN' : 'en-IN')}
                    </span>
                    <span className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted">
                      <span>{copy.totalSlots}: {day.totalSlots}</span>
                      <span>{copy.availableSlots}: {day.availableSlots}</span>
                      <span>{copy.fullyBookedSlots}: {day.fullyBookedSlots}</span>
                      <span>{copy.remainingCapacity}: {day.remainingCapacity}</span>
                    </span>
                    <span className={`mt-3 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
                      day.overallAvailability === 'available'
                        ? 'bg-emerald-100 text-emerald-900'
                        : day.overallAvailability === 'expired'
                          ? 'bg-stone-100 text-stone-700'
                          : 'bg-amber-100 text-amber-900'
                    }`}>
                      {copy[day.overallAvailability]}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {selectedAvailability && (
            <section className="mt-5" aria-label={copy.selectSlot}>
              <h3 className="font-semibold text-forest">{copy.selectSlot}</h3>
              {selectedAvailability.availableSlots === 0 && selectedAvailability.overallAvailability === 'full' && (
                <p className="mt-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  {copy.full}
                  {selectedAvailability.nextAvailableDate && (
                    <> · {copy.nextAvailable}: {formatBookingDate(
                      selectedAvailability.nextAvailableDate,
                      language === 'hi' ? 'hi-IN' : 'en-IN',
                    )}</>
                  )}
                </p>
              )}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {dateSlots.map((slot) => (
                  <button
                    key={slot._id}
                    type="button"
                    disabled={!slot.canBook}
                    aria-pressed={form.slotId === slot._id}
                    onClick={() => setForm((current) => ({ ...current, slotId: slot._id }))}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-left ${
                      slot.canBook
                        ? form.slotId === slot._id
                          ? 'border-emerald-700 bg-emerald-50'
                          : 'border-stone-200 hover:border-emerald-500'
                        : 'cursor-not-allowed border-stone-200 bg-stone-50 text-muted'
                    }`}
                  >
                    <span>
                      <span className="block font-semibold text-forest">{slot.startTime}–{slot.endTime}</span>
                      <span className="mt-1 block text-xs text-muted">
                        {slot.remainingCapacity} {copy.placesLeft}
                      </span>
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      slot.availability === 'available'
                        ? 'bg-emerald-100 text-emerald-900'
                        : slot.availability === 'expired'
                          ? 'bg-stone-200 text-stone-700'
                          : 'bg-amber-100 text-amber-900'
                    }`}>{copy[slot.availability]}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {selectedCentre && selectedCrop && selectedSeason && selectedSlot && Number(form.estimatedQuantity) > 0 && (
            <section className="mt-6 rounded-xl border border-emerald-100 bg-emerald-50 p-4" aria-label={copy.bookingSummary}>
              <h2 className="font-semibold text-forest">{copy.bookingSummary}</h2>
              <p className="mt-2 text-sm leading-6 text-emerald-950">
                {localizedName(selectedCrop, language)} · {selectedSeason.name}<br />
                {localizedName(selectedCentre, language)}, {selectedCentre.district}<br />
                {formatBookingDate(selectedSlot.date, language === 'hi' ? 'hi-IN' : 'en-IN')} · {selectedSlot.startTime}–{selectedSlot.endTime}<br />
                {copy.estimatedQuantity}: {form.estimatedQuantity} {copy.quintals}
              </p>
            </section>
          )}
          <div className="mt-6">
            <button type="submit" disabled={saving || !selectedSlot || !form.estimatedQuantity}
              className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:cursor-not-allowed disabled:opacity-60">
              {saving ? copy.confirming : copy.confirmBooking}
            </button>
          </div>
        </form>
      )}
      {!loading && (!centres.length || !crops.length || !rates.length) && !error && (
        <p className="mt-4 text-sm text-muted">
          {copy.noRateOptions}
        </p>
      )}
    </div>
  );
}
