import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const blankForm = { cropCode: '', name: '', unit: 'quintal', description: '', isActive: true };

export default function AdminCropsPage() {
  const [crops, setCrops] = useState([]);
  const [form, setForm] = useState(blankForm);
  const [editingId, setEditingId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadCrops() {
    const { data } = await api.get('/api/v1/admin/crops');
    setCrops(data.crops);
  }

  useEffect(() => {
    let active = true;
    api.get('/api/v1/admin/crops')
      .then(({ data }) => { if (active) setCrops(data.crops); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load crops.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const visibleCrops = useMemo(() => crops.filter((crop) =>
    [crop.name, crop.cropCode, crop.description].join(' ').toLowerCase().includes(search.toLowerCase())),
  [crops, search]);

  function change(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  }

  function edit(crop) {
    setEditingId(crop._id);
    setForm({
      cropCode: crop.cropCode,
      name: crop.name,
      unit: crop.unit,
      description: crop.description || '',
      isActive: crop.isActive,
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
        ? await api.patch(`/api/v1/admin/crops/${editingId}`, form)
        : await api.post('/api/v1/admin/crops', form);
      setSuccess(data.message);
      cancelEdit();
      await loadCrops();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save this crop.');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(crop) {
    if (!window.confirm(`Deactivate ${crop.name}?`)) return;
    setError('');
    setSuccess('');
    try {
      const { data } = await api.delete(`/api/v1/admin/crops/${crop._id}`);
      setSuccess(data.message);
      await loadCrops();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not deactivate this crop.');
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight text-forest">Manage Crops</h1>
      <p className="mt-2 text-sm text-muted">Create and maintain the crop list used across procurement records.</p>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-forest">{editingId ? 'Edit crop' : 'Add a crop'}</h2>
        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-ink">Crop name
            <input required name="name" value={form.name} onChange={change} maxLength="120"
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
          </label>
          <label className="text-sm font-medium text-ink">Crop code
            <input required name="cropCode" value={form.cropCode} onChange={change} maxLength="12"
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 uppercase outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
          </label>
          <label className="text-sm font-medium text-ink">Default unit
            <select name="unit" value={form.unit} onChange={change}
              className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100">
              <option value="quintal">Quintal</option><option value="kilogram">Kilogram</option>
            </select>
          </label>
          <label className="text-sm font-medium text-ink sm:col-span-2">Description
            <textarea name="description" value={form.description} onChange={change} maxLength="500" rows="3"
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
          </label>
          {editingId && <label className="flex items-center gap-3 text-sm font-medium text-ink">
            <input type="checkbox" name="isActive" checked={form.isActive} onChange={change} className="h-4 w-4 accent-emerald-700" />
            Active crop
          </label>}
          {error && <p className="sm:col-span-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
          {success && <p className="sm:col-span-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{success}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button disabled={saving} className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70">
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add crop'}
            </button>
            {editingId && <button type="button" onClick={cancelEdit} className="rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-ink">Cancel</button>}
          </div>
        </form>
      </section>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-forest">All crops ({visibleCrops.length})</h2>
          <input aria-label="Search crops" placeholder="Search crops…" value={search} onChange={(event) => setSearch(event.target.value)}
            className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm outline-none focus:border-leaf" />
        </div>
        {loading ? <p className="mt-5 text-sm text-muted" role="status">Loading crops…</p> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                <tr>{['Crop', 'Code', 'Default unit', 'Status', 'Actions'].map((head) => <th key={head} className="px-3 py-3">{head}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visibleCrops.map((crop) => <tr key={crop._id}>
                  <td className="px-3 py-4 font-medium text-forest">{crop.name}<p className="mt-1 text-xs font-normal text-muted">{crop.description}</p></td>
                  <td className="px-3 py-4">{crop.cropCode}</td>
                  <td className="px-3 py-4 capitalize">{crop.unit}</td>
                  <td className="px-3 py-4"><span className={crop.isActive ? 'text-emerald-700' : 'text-stone-500'}>{crop.isActive ? 'Active' : 'Inactive'}</span></td>
                  <td className="whitespace-nowrap px-3 py-4">
                    <button type="button" onClick={() => edit(crop)} className="font-semibold text-leaf hover:underline">Edit</button>
                    {crop.isActive && <button type="button" onClick={() => deactivate(crop)} className="ml-3 font-semibold text-red-700 hover:underline">Deactivate</button>}
                  </td>
                </tr>)}
                {!visibleCrops.length && <tr><td colSpan="5" className="px-3 py-8 text-center text-muted">No crops found.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
