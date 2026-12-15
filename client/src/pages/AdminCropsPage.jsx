import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedName, searchableNameText } from '../utils/localizedNames';

const blankForm = { cropCode: '', name: '', nameHi: '', unit: 'quintal', description: '', isActive: true };

export default function AdminCropsPage() {
  const { language, translate } = useLanguage();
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
    searchableNameText(crop, crop.cropCode, crop.description).includes(search.toLowerCase())),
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
      nameHi: crop.nameHi || '',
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
      if (editingId) await api.patch(`/api/v1/admin/crops/${editingId}`, form);
      else await api.post('/api/v1/admin/crops', form);
      setSuccess('Crop changes saved.');
      cancelEdit();
      await loadCrops();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save this crop.');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(crop) {
    if (!window.confirm(translate('Deactivate {name}?').replace('{name}', localizedName(crop, language)))) return;
    setError('');
    setSuccess('');
    try {
      await api.delete(`/api/v1/admin/crops/${crop._id}`);
      setSuccess('Crop deactivated.');
      await loadCrops();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not deactivate this crop.');
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight text-forest">{translate('Manage Crops')}</h1>
      <p className="mt-2 text-sm text-muted">{translate('Create and maintain the crop list used across procurement records.')}</p>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-forest">{translate(editingId ? 'Edit crop' : 'Add a crop')}</h2>
        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-ink">{translate('Crop name')}
            <input required name="name" value={form.name} onChange={change} maxLength="120"
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
          </label>
          <label className="text-sm font-medium text-ink">{translate('Hindi name')}
            <input name="nameHi" value={form.nameHi} onChange={change} maxLength="120" required={!editingId}
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
          </label>
          <label className="text-sm font-medium text-ink">{translate('Crop code')}
            <input required name="cropCode" value={form.cropCode} onChange={change} maxLength="12"
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 uppercase outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
          </label>
          <label className="text-sm font-medium text-ink">{translate('Default unit')}
            <select name="unit" value={form.unit} onChange={change}
              className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100">
              <option value="quintal">{translate('Quintal')}</option><option value="kilogram">{translate('Kilogram')}</option>
            </select>
          </label>
          <label className="text-sm font-medium text-ink sm:col-span-2">{translate('Description')}
            <textarea name="description" value={form.description} onChange={change} maxLength="500" rows="3"
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
          </label>
          {editingId && <label className="flex items-center gap-3 text-sm font-medium text-ink">
            <input type="checkbox" name="isActive" checked={form.isActive} onChange={change} className="h-4 w-4 accent-emerald-700" />
            {translate('Active crop')}
          </label>}
          {error && <p className="sm:col-span-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            {translateApiMessage(error, language, translate('Could not save this crop.'))}
          </p>}
          {success && <p className="sm:col-span-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
            {translateApiMessage(success, language, translate('Crop changes saved.'))}
          </p>}
          <div className="flex gap-2 sm:col-span-2">
            <button disabled={saving} className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70">
              {translate(saving ? 'Saving…' : editingId ? 'Save changes' : 'Add crop')}
            </button>
            {editingId && <button type="button" onClick={cancelEdit} className="rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-ink">{translate('Cancel')}</button>}
          </div>
        </form>
      </section>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-forest">{translate('All crops ({count})').replace('{count}', visibleCrops.length)}</h2>
          <input aria-label={translate('Search crops')} placeholder={translate('Search crops…')} value={search} onChange={(event) => setSearch(event.target.value)}
            className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm outline-none focus:border-leaf" />
        </div>
        {loading ? <p className="mt-5 text-sm text-muted" role="status">{translate('Loading crops…')}</p> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                <tr>{['Crop', 'Code', 'Default unit', 'Status', 'Actions'].map((head) => <th key={head} className="px-3 py-3">{translate(head)}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visibleCrops.map((crop) => <tr key={crop._id}>
                  <td className="px-3 py-4 font-medium text-forest">
                    {localizedName(crop, language)}
                    <p className="mt-1 text-xs font-normal text-muted">
                      {language === 'hi' ? crop.name : crop.nameHi || '—'}{crop.description ? ` · ${crop.description}` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-4">{crop.cropCode}</td>
                  <td className="px-3 py-4">{crop.unit === 'quintal' ? translate('Quintal') : crop.unit === 'kilogram' ? translate('Kilogram') : crop.unit}</td>
                  <td className="px-3 py-4"><span className={crop.isActive ? 'text-emerald-700' : 'text-stone-500'}>{translate(crop.isActive ? 'Active' : 'Inactive')}</span></td>
                  <td className="whitespace-nowrap px-3 py-4">
                    <button type="button" onClick={() => edit(crop)} className="font-semibold text-leaf hover:underline">{translate('Edit')}</button>
                    {crop.isActive && <button type="button" onClick={() => deactivate(crop)} className="ml-3 font-semibold text-red-700 hover:underline">{translate('Deactivate')}</button>}
                  </td>
                </tr>)}
                {!visibleCrops.length && <tr><td colSpan="5" className="px-3 py-8 text-center text-muted">{translate('No crops found.')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
