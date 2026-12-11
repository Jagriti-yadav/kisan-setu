import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const blankForm = {
  crop: '', season: '', procurementRate: '', msp: '', officialSource: '',
  effectiveFrom: '', effectiveTo: '',
};
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

function dateInput(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}

function formatRate(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? `${rupees.format(numeric)} / quintal` : '—';
}

export default function AdminCropRatesPage() {
  const [rates, setRates] = useState([]);
  const [crops, setCrops] = useState([]);
  const [seasons, setSeasons] = useState([]);
  const [form, setForm] = useState(blankForm);
  const [editingId, setEditingId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadRates() {
    const { data } = await api.get('/api/v1/admin/crop-rates');
    setRates(data.cropRates);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/api/v1/admin/crop-rates'),
      api.get('/api/v1/admin/crops'),
      api.get('/api/v1/admin/seasons'),
    ]).then(([rateResponse, cropResponse, seasonResponse]) => {
      if (!active) return;
      setRates(rateResponse.data.cropRates);
      setCrops(cropResponse.data.crops.filter((crop) => crop.isActive));
      setSeasons(seasonResponse.data.seasons);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Could not load crop rates or setup options.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const visibleRates = useMemo(() => rates.filter((rate) =>
    [rate.crop?.name, rate.crop?.cropCode, rate.season?.name]
      .join(' ').toLowerCase().includes(search.toLowerCase())), [rates, search]);

  function change(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function edit(rate) {
    setEditingId(rate._id);
    setForm({
      crop: rate.crop?._id || rate.crop,
      season: rate.season?._id || rate.season,
      procurementRate: String(rate.procurementRate),
      msp: String(rate.msp),
      officialSource: rate.officialSource || '',
      effectiveFrom: dateInput(rate.effectiveFrom),
      effectiveTo: dateInput(rate.effectiveTo),
    });
    setError('');
    setSuccess('');
  }

  function cancelEdit() {
    setEditingId('');
    setForm(blankForm);
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const { data } = editingId
        ? await api.patch(`/api/v1/admin/crop-rates/${editingId}`, form)
        : await api.post('/api/v1/admin/crop-rates', form);
      setSuccess(data.message);
      cancelEdit();
      await loadRates();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save this crop rate.');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(rate) {
    if (!window.confirm(`Deactivate the ${rate.crop?.name || 'crop'} rate?`)) return;
    setError('');
    setSuccess('');
    try {
      const { data } = await api.delete(`/api/v1/admin/crop-rates/${rate._id}`);
      setSuccess(data.message);
      await loadRates();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not deactivate this crop rate.');
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight text-forest">Manage Crop Rates</h1>
      <p className="mt-2 text-sm text-muted">Set procurement rates and view validity dates. Rates are displayed per quintal.</p>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-forest">{editingId ? 'Edit crop rate' : 'Add a crop rate'}</h2>
        <p className="mt-1 text-xs leading-5 text-muted">The existing rate model also stores MSP, official source and procurement season as separate required fields.</p>
        {!loading && (!seasons.length || !crops.length) && (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {crops.length ? 'No active procurement season is available. Set up a season before adding rates.' : 'Add an active crop before adding rates.'}
          </p>
        )}
        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-ink">Crop
            <select required name="crop" value={form.crop} onChange={change}
              className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-leaf">
              <option value="">Select a crop</option>{crops.map((crop) => <option key={crop._id} value={crop._id}>{crop.name} ({crop.cropCode})</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-ink">Procurement season
            <select required name="season" value={form.season} onChange={change}
              className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-leaf">
              <option value="">Select a season</option>{seasons.map((season) => <option key={season._id} value={season._id}>{season.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-ink">Procurement rate (₹ / quintal)
            <input required type="number" min="0.01" step="0.0001" name="procurementRate" value={form.procurementRate} onChange={change}
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf" />
          </label>
          <label className="text-sm font-medium text-ink">MSP (₹ / quintal)
            <input required type="number" min="0.01" step="0.0001" name="msp" value={form.msp} onChange={change}
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf" />
          </label>
          <label className="text-sm font-medium text-ink">Rate valid from
            <input required type="date" name="effectiveFrom" value={form.effectiveFrom} onChange={change}
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf" />
          </label>
          <label className="text-sm font-medium text-ink">Rate valid to (optional)
            <input type="date" name="effectiveTo" value={form.effectiveTo} onChange={change}
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf" />
          </label>
          <label className="text-sm font-medium text-ink sm:col-span-2">Official source / reference
            <input required maxLength="240" name="officialSource" value={form.officialSource} onChange={change}
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf" />
          </label>
          {error && <p className="sm:col-span-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
          {success && <p className="sm:col-span-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{success}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button disabled={saving || !crops.length || !seasons.length} className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70">
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add rate'}
            </button>
            {editingId && <button type="button" onClick={cancelEdit} className="rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-ink">Cancel</button>}
          </div>
        </form>
      </section>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-forest">Existing rates ({visibleRates.length})</h2>
          <input aria-label="Search crop rates" placeholder="Search rates…" value={search} onChange={(event) => setSearch(event.target.value)}
            className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm outline-none focus:border-leaf" />
        </div>
        {loading ? <p className="mt-5 text-sm text-muted" role="status">Loading crop rates…</p> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                <tr>{['Crop / season', 'Procurement rate', 'MSP', 'Validity', 'Status', 'Actions'].map((head) => <th key={head} className="px-3 py-3">{head}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visibleRates.map((rate) => <tr key={rate._id}>
                  <td className="px-3 py-4 font-medium text-forest">{rate.crop?.name || 'Unknown crop'}<p className="mt-1 text-xs font-normal text-muted">{rate.season?.name || 'Unknown season'}</p></td>
                  <td className="px-3 py-4 font-semibold">{formatRate(rate.procurementRate?.$numberDecimal || rate.procurementRate)}</td>
                  <td className="px-3 py-4">{formatRate(rate.msp?.$numberDecimal || rate.msp)}</td>
                  <td className="px-3 py-4">{dateInput(rate.effectiveFrom)}{rate.effectiveTo ? ` – ${dateInput(rate.effectiveTo)}` : ' onward'}</td>
                  <td className="px-3 py-4"><span className={rate.isActive ? 'text-emerald-700' : 'text-stone-500'}>{rate.isActive ? 'Active' : 'Inactive'}</span></td>
                  <td className="whitespace-nowrap px-3 py-4">
                    <button type="button" onClick={() => edit(rate)} className="font-semibold text-leaf hover:underline">Edit</button>
                    {rate.isActive && <button type="button" onClick={() => deactivate(rate)} className="ml-3 font-semibold text-red-700 hover:underline">Deactivate</button>}
                  </td>
                </tr>)}
                {!visibleRates.length && <tr><td colSpan="6" className="px-3 py-8 text-center text-muted">No crop rates found.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
