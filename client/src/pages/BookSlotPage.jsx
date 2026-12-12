import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { bookingPrefill, dateKey, formatBookingDate, relationId } from '../utils/bookings';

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
  const [centres, setCentres] = useState([]);
  const [crops, setCrops] = useState([]);
  const [rates, setRates] = useState([]);
  const [slots, setSlots] = useState([]);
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
      if (active) setError(requestError.response?.data?.message || 'Could not load booking options.');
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
  const availableDates = useMemo(() => [...new Set(slots.map((slot) => dateKey(slot.date)))], [slots]);
  const dateSlots = useMemo(() => slots.filter(
    (slot) => dateKey(slot.date) === form.procurementDate,
  ), [form.procurementDate, slots]);
  const selectedCentre = centres.find((centre) => centre._id === form.centreId);
  const selectedCrop = crops.find((crop) => crop._id === form.cropId);
  const selectedSeason = availableSeasons.find((season) => season._id === form.seasonId);
  const selectedSlot = dateSlots.find((slot) => slot._id === form.slotId);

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
      if (active) setSlots(data.slots);
    }).catch((requestError) => {
      if (active) {
        setSlots([]);
        setSlotsError(requestError.response?.data?.message || 'Could not load available time slots.');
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
      setSlotsLoading(false);
      setSlotsError('');
    } else if (name === 'cropId') {
      setForm((current) => ({ ...current, cropId: value, seasonId: '', procurementDate: '', slotId: '' }));
      setSlots([]);
      setSlotsLoading(false);
      setSlotsError('');
    } else if (name === 'seasonId') {
      setForm((current) => ({ ...current, seasonId: value, procurementDate: '', slotId: '' }));
      setSlots([]);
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
      setError('Estimated quantity must be greater than zero.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('/api/v1/bookings', form);
      navigate(`/dashboard/farmer/bookings/${data.booking._id}`, { state: { confirmed: true } });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not confirm this booking.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">Procurement visit</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">Book a Slot</h1>
      <p className="mt-2 text-sm text-muted">Choose an active centre, a crop with a current approved rate, and an available slot.</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">Loading booking options…</p> : (
        <form onSubmit={submit} className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-ink">Procurement centre
              <select required name="centreId" value={form.centreId} onChange={change}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3">
                <option value="">Select a centre</option>
                {centres.map((centre) => <option key={centre._id} value={centre._id}>{centre.name} · {centre.district}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">Crop
              <select required name="cropId" value={form.cropId} onChange={change} disabled={!form.centreId}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 disabled:bg-stone-50">
                <option value="">Select a crop</option>
                {availableCrops.map((crop) => <option key={crop._id} value={crop._id}>{crop.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">Procurement season
              <select required name="seasonId" value={form.seasonId} onChange={change} disabled={!form.cropId}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 disabled:bg-stone-50">
                <option value="">Select a season</option>
                {availableSeasons.map((season) => <option key={season._id} value={season._id}>{season.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">Procurement date
              <select required name="procurementDate" value={form.procurementDate} onChange={change}
                disabled={!form.seasonId || slotsLoading || !availableDates.length}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 disabled:bg-stone-50">
                <option value="">{slotsLoading ? 'Loading dates…' : 'Select an available date'}</option>
                {availableDates.map((date) => <option key={date} value={date}>{formatBookingDate(date)}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">Available time slot
              <select required name="slotId" value={form.slotId} onChange={change} disabled={!form.procurementDate}
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 disabled:bg-stone-50">
                <option value="">Select a time slot</option>
                {dateSlots.map((slot) => (
                  <option key={slot._id} value={slot._id}>
                    {slot.startTime}–{slot.endTime} · {slot.remainingCapacity} places left
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">Estimated quantity (quintals)
              <input required type="number" min="0.01" step="0.01" name="estimatedQuantity"
                value={form.estimatedQuantity} onChange={change}
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3" />
            </label>
          </div>

          {slotsError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{slotsError}</p>}
          {!slotsError && !slotsLoading && form.seasonId && availableDates.length === 0 && (
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              No bookable slots are available for this centre, crop and season. Please check again later or contact the centre.
            </p>
          )}
          {form.procurementDate && dateSlots.length === 0 && (
            <p className="mt-3 text-sm text-muted">No time slots are available on this date.</p>
          )}

          {selectedCentre && selectedCrop && selectedSeason && selectedSlot && Number(form.estimatedQuantity) > 0 && (
            <section className="mt-6 rounded-xl border border-emerald-100 bg-emerald-50 p-4" aria-label="Booking summary">
              <h2 className="font-semibold text-forest">Booking summary</h2>
              <p className="mt-2 text-sm leading-6 text-emerald-950">
                {selectedCrop.name} · {selectedSeason.name}<br />
                {selectedCentre.name}, {selectedCentre.district}<br />
                {formatBookingDate(selectedSlot.date)} · {selectedSlot.startTime}–{selectedSlot.endTime}<br />
                Estimated quantity: {form.estimatedQuantity} quintals
              </p>
            </section>
          )}
          <div className="mt-6">
            <button type="submit" disabled={saving || !selectedSlot || !form.estimatedQuantity}
              className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:cursor-not-allowed disabled:opacity-60">
              {saving ? 'Confirming…' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      )}
      {!loading && (!centres.length || !crops.length || !rates.length) && !error && (
        <p className="mt-4 text-sm text-muted">
          Bookings require an active centre, crop and approved rate. If options are missing, contact the Super Admin.
        </p>
      )}
    </div>
  );
}
