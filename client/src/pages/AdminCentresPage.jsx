import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const emptyForm = {
  centreCode: '', name: '', village: '', district: '', state: '', pinCode: '',
  address: '', contactNumber: '', longitude: '', latitude: '', openingTime: '09:00',
  closingTime: '17:00', isActive: true,
};
const fields = [
  ['centreCode', 'Centre code'], ['name', 'Centre name'], ['village', 'Village'],
  ['district', 'District'], ['state', 'State'], ['pinCode', 'PIN code'],
  ['address', 'Address'], ['contactNumber', 'Contact number'],
  ['longitude', 'Longitude'], ['latitude', 'Latitude'],
  ['openingTime', 'Opens at'], ['closingTime', 'Closes at'],
];

function centreForm(centre) {
  return {
    ...emptyForm,
    centreCode: centre.centreCode,
    name: centre.name,
    village: centre.address?.village || '',
    district: centre.district,
    state: centre.state,
    pinCode: centre.address?.pinCode || '',
    address: centre.address?.line1 || '',
    contactNumber: centre.contactNumber || '',
    longitude: centre.location?.coordinates?.[0] ?? '',
    latitude: centre.location?.coordinates?.[1] ?? '',
    openingTime: centre.operatingHours?.start || '09:00',
    closingTime: centre.operatingHours?.end || '17:00',
    isActive: centre.isActive,
  };
}

export default function AdminCentresPage() {
  const [centres, setCentres] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadCentres() {
    const { data } = await api.get('/api/v1/admin/centres');
    setCentres(data.centres);
  }

  useEffect(() => {
    let active = true;
    api.get('/api/v1/admin/centres')
      .then(({ data }) => { if (active) setCentres(data.centres); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load centres.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const visibleCentres = useMemo(() => centres.filter((centre) =>
    [centre.name, centre.centreCode, centre.address?.village, centre.district]
      .join(' ').toLowerCase().includes(search.toLowerCase())), [centres, search]);

  function change(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  }

  function edit(centre) {
    setEditingId(centre._id);
    setForm(centreForm(centre));
    setError('');
    setSuccess('');
  }

  function cancelEdit() {
    setEditingId('');
    setForm(emptyForm);
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    const body = { ...form, longitude: Number(form.longitude), latitude: Number(form.latitude) };
    try {
      const { data } = editingId
        ? await api.patch(`/api/v1/admin/centres/${editingId}`, body)
        : await api.post('/api/v1/admin/centres', body);
      setSuccess(data.message);
      cancelEdit();
      await loadCentres();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save this centre.');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(centre) {
    if (!window.confirm(`Deactivate ${centre.name}?`)) return;
    setError('');
    setSuccess('');
    try {
      const { data } = await api.delete(`/api/v1/admin/centres/${centre._id}`);
      setSuccess(data.message);
      await loadCentres();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not deactivate this centre.');
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight text-forest">Manage Centres</h1>
      <p className="mt-2 text-sm text-muted">Maintain centre locations, contact details and activity.</p>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-forest">{editingId ? 'Edit centre' : 'Add a centre'}</h2>
        <p className="mt-1 text-xs leading-5 text-muted">Location coordinates and operating hours are stored by the existing centre model.</p>
        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(([name, label]) => (
            <label key={name} className="text-sm font-medium text-ink">
              {label}
              <input required name={name} value={form[name]} onChange={change}
                type={['openingTime', 'closingTime'].includes(name) ? 'time' : 'text'}
                maxLength={name === 'address' ? 200 : name === 'pinCode' ? 6 : undefined}
                className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>
          ))}
          {editingId && <label className="flex items-center gap-3 text-sm font-medium text-ink">
            <input type="checkbox" name="isActive" checked={form.isActive} onChange={change} className="h-4 w-4 accent-emerald-700" />
            Active centre
          </label>}
          {error && <p className="sm:col-span-2 lg:col-span-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
          {success && <p className="sm:col-span-2 lg:col-span-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{success}</p>}
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
            <button disabled={saving} className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70">
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add centre'}
            </button>
            {editingId && <button type="button" onClick={cancelEdit} className="rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-ink">Cancel</button>}
          </div>
        </form>
      </section>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-forest">All centres ({visibleCentres.length})</h2>
          <input aria-label="Search centres" placeholder="Search centres…" value={search} onChange={(event) => setSearch(event.target.value)}
            className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm outline-none focus:border-leaf" />
        </div>
        {loading ? <p className="mt-5 text-sm text-muted" role="status">Loading centres…</p> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                <tr>{['Centre', 'Code', 'Village / District', 'Contact', 'Status', 'Actions'].map((head) => <th key={head} className="px-3 py-3">{head}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visibleCentres.map((centre) => <tr key={centre._id}>
                  <td className="px-3 py-4 font-medium text-forest">{centre.name}<p className="mt-1 text-xs font-normal text-muted">{centre.address?.line1}</p></td>
                  <td className="px-3 py-4">{centre.centreCode}</td>
                  <td className="px-3 py-4">{centre.address?.village} / {centre.district}</td>
                  <td className="px-3 py-4">{centre.contactNumber}</td>
                  <td className="px-3 py-4"><span className={centre.isActive ? 'text-emerald-700' : 'text-stone-500'}>{centre.isActive ? 'Active' : 'Inactive'}</span></td>
                  <td className="whitespace-nowrap px-3 py-4">
                    <button type="button" onClick={() => edit(centre)} className="font-semibold text-leaf hover:underline">Edit</button>
                    {centre.isActive && <button type="button" onClick={() => deactivate(centre)} className="ml-3 font-semibold text-red-700 hover:underline">Deactivate</button>}
                  </td>
                </tr>)}
                {!visibleCentres.length && <tr><td colSpan="6" className="px-3 py-8 text-center text-muted">No centres found.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
