import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileUp, Upload } from 'lucide-react';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedName, searchableNameText } from '../utils/localizedNames';

const maxImportBytes = 2 * 1024 * 1024;
const templateHeaders = [
  'Centre Name', 'Centre Name (Hindi)', 'Centre Code', 'Village', 'District', 'State', 'PIN Code', 'Address',
  'Contact Number', 'Latitude', 'Longitude', 'Status', 'Operating Hours Start', 'Operating Hours End',
];
const emptyForm = {
  centreCode: '', name: '', nameHi: '', village: '', district: '', state: '', pinCode: '',
  address: '', contactNumber: '', longitude: '', latitude: '', openingTime: '09:00',
  closingTime: '17:00', isActive: true,
};
const fields = [
  ['centreCode', 'Centre code'], ['name', 'Centre name'], ['nameHi', 'Hindi name'], ['village', 'Village'],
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
    nameHi: centre.nameHi || '',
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

function SummaryCard({ label, value }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-forest">{value}</p>
    </div>
  );
}

export default function AdminCentresPage() {
  const { language, translate } = useLanguage();
  const fileInputRef = useRef(null);
  const [centres, setCentres] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [importSummary, setImportSummary] = useState(null);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState('');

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
    searchableNameText(centre, centre.centreCode, centre.address?.village, centre.district)
      .includes(search.toLowerCase())), [centres, search]);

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
      if (editingId) await api.patch(`/api/v1/admin/centres/${editingId}`, body);
      else await api.post('/api/v1/admin/centres', body);
      setSuccess('Centre changes saved.');
      cancelEdit();
      await loadCentres();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save this centre.');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(centre) {
    if (!window.confirm(translate('Deactivate {name}?').replace('{name}', localizedName(centre, language)))) return;
    setError('');
    setSuccess('');
    try {
      await api.delete(`/api/v1/admin/centres/${centre._id}`);
      setSuccess('Centre deactivated.');
      await loadCentres();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not deactivate this centre.');
    }
  }

  function downloadTemplate() {
    const csv = `${templateHeaders.map((header) => `"${header}"`).join(',')}\r\n`;
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kisansetu-procurement-centres-template.csv';
    link.click();
    window.URL.revokeObjectURL(url);
  }

  function openImport() {
    setImportFile(null);
    setPreview(null);
    setImportSummary(null);
    setImportError('');
    setImportOpen(true);
  }

  function closeImport() {
    if (importLoading) return;
    setImportOpen(false);
    setImportFile(null);
    setPreview(null);
    setImportSummary(null);
    setImportError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function uploadHeaders(file) {
    const contentType = file.name.toLowerCase().endsWith('.xlsx')
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'text/csv';
    return {
      'Content-Type': file.type || contentType,
      'X-File-Name': encodeURIComponent(file.name),
    };
  }

  async function selectImportFile(event) {
    const file = event.target.files?.[0];
    setImportFile(file || null);
    setPreview(null);
    setImportSummary(null);
    setImportError('');
    if (!file) return;
    if (!/\.(csv|xlsx)$/i.test(file.name)) {
      setImportError('Choose a CSV or XLSX file.');
      return;
    }
    if (file.size === 0) {
      setImportError('The selected file is empty.');
      return;
    }
    if (file.size > maxImportBytes) {
      setImportError('File size must not exceed 2 MB.');
      return;
    }

    setImportLoading(true);
    try {
      const { data } = await api.post('/api/v1/admin/centres/import/preview', file, {
        headers: uploadHeaders(file),
      });
      setPreview(data);
    } catch (requestError) {
      setImportError(requestError.response?.data?.message || 'Could not preview this file.');
    } finally {
      setImportLoading(false);
    }
  }

  async function importPreviewedFile() {
    if (!importFile || !preview || importLoading || importSummary) return;
    setImportError('');
    setImportLoading(true);
    try {
      const { data } = await api.post('/api/v1/admin/centres/import', importFile, {
        headers: uploadHeaders(importFile),
      });
      setImportSummary(data.summary);
      setPreview((current) => ({ ...current, rows: data.rows }));
      setSuccess('Centre import completed.');
      try {
        await loadCentres();
      } catch {
        setImportError('Import completed, but the centre list could not be refreshed.');
      }
    } catch (requestError) {
      setImportError(requestError.response?.data?.message || 'Could not import this file.');
    } finally {
      setImportLoading(false);
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-forest">{translate('Manage Centres')}</h1>
          <p className="mt-2 text-sm text-muted">{translate('Maintain centre locations, contact details and activity.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={downloadTemplate}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50">
            <Download size={17} /> {translate('Download Sample Template')}
          </button>
          <button type="button" onClick={openImport}
            className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-leaf">
            <FileUp size={17} /> {translate('Import Centres')}
          </button>
        </div>
      </div>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-forest">{translate(editingId ? 'Edit centre' : 'Add a centre')}</h2>
        <p className="mt-1 text-xs leading-5 text-muted">{translate('Location coordinates and operating hours are stored by the existing centre model.')}</p>
        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(([name, label]) => (
            <label key={name} className="text-sm font-medium text-ink">
              {translate(label)}
              <input required={name !== 'nameHi' || !editingId} name={name} value={form[name]} onChange={change}
                type={['openingTime', 'closingTime'].includes(name) ? 'time' : 'text'}
                maxLength={name === 'address' ? 200 : name === 'pinCode' ? 6 : undefined}
                className="mt-2 w-full rounded-xl border border-stone-300 px-3 py-2.5 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
            </label>
          ))}
          {editingId && <label className="flex items-center gap-3 text-sm font-medium text-ink">
            <input type="checkbox" name="isActive" checked={form.isActive} onChange={change} className="h-4 w-4 accent-emerald-700" />
            {translate('Active centre')}
          </label>}
          {error && <p className="sm:col-span-2 lg:col-span-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            {translateApiMessage(error, language, translate('Could not complete the request.'))}
          </p>}
          {success && <p className="sm:col-span-2 lg:col-span-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
            {translateApiMessage(success, language, translate('Centre changes saved.'))}
          </p>}
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
            <button disabled={saving} className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70">
              {translate(saving ? 'Saving…' : editingId ? 'Save changes' : 'Add centre')}
            </button>
            {editingId && <button type="button" onClick={cancelEdit} className="rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-ink">{translate('Cancel')}</button>}
          </div>
        </form>
      </section>
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-forest">{translate('All centres ({count})').replace('{count}', visibleCentres.length)}</h2>
          <input aria-label={translate('Search centres')} placeholder={translate('Search centres…')} value={search} onChange={(event) => setSearch(event.target.value)}
            className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm outline-none focus:border-leaf" />
        </div>
        {loading ? <p className="mt-5 text-sm text-muted" role="status">{translate('Loading centres…')}</p> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                <tr>{['Centre', 'Code', 'Village / District', 'Contact', 'Status', 'Actions'].map((head) => <th key={head} className="px-3 py-3">{translate(head)}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visibleCentres.map((centre) => <tr key={centre._id}>
                  <td className="px-3 py-4 font-medium text-forest">
                    {localizedName(centre, language)}
                    <p className="mt-1 text-xs font-normal text-muted">
                      {language === 'hi' ? centre.name : centre.nameHi || '—'}{centre.address?.line1 ? ` · ${centre.address.line1}` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-4">{centre.centreCode}</td>
                  <td className="px-3 py-4">{centre.address?.village} / {centre.district}</td>
                  <td className="px-3 py-4">{centre.contactNumber}</td>
                  <td className="px-3 py-4"><span className={centre.isActive ? 'text-emerald-700' : 'text-stone-500'}>{translate(centre.isActive ? 'Active' : 'Inactive')}</span></td>
                  <td className="whitespace-nowrap px-3 py-4">
                    <button type="button" onClick={() => edit(centre)} className="font-semibold text-leaf hover:underline">{translate('Edit')}</button>
                    {centre.isActive && <button type="button" onClick={() => deactivate(centre)} className="ml-3 font-semibold text-red-700 hover:underline">{translate('Deactivate')}</button>}
                  </td>
                </tr>)}
                {!visibleCentres.length && <tr><td colSpan="6" className="px-3 py-8 text-center text-muted">{translate('No centres found.')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-3 sm:p-6">
          <section role="dialog" aria-modal="true" aria-labelledby="centre-import-title"
            className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="centre-import-title" className="text-2xl font-semibold text-forest">{translate('Import Centres')}</h2>
                <p className="mt-1 text-sm leading-6 text-muted">{translate('Upload a CSV or XLSX file, review every row, then import valid records.')}</p>
                <p className="mt-1 text-xs text-muted">{translate('Maximum 2 MB and 500 records. Operating-hour columns are included because they are required by the centre model.')}</p>
              </div>
              <button type="button" onClick={closeImport} disabled={importLoading}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:bg-stone-100 disabled:opacity-50">{translate('Close')}</button>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex-1 text-sm font-medium text-ink">
                {translate('CSV or XLSX file')}
                <input ref={fileInputRef} type="file" accept=".csv,.xlsx" onChange={selectImportFile}
                  disabled={importLoading}
                  className="mt-2 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:font-semibold file:text-forest" />
              </label>
              {importLoading && <p className="text-sm font-medium text-leaf" role="status">
                {translate(importSummary ? 'Importing records…' : preview ? 'Importing records…' : 'Reading and validating file…')}
              </p>}
            </div>
            {importFile && <p className="mt-2 text-xs text-muted">{translate('Selected:')} {importFile.name}</p>}
            {importError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
              {translateApiMessage(importError, language, translate('Could not complete the request.'))}
            </p>}

            {preview && !importSummary && (
              <div className="mt-5 grid gap-3 sm:grid-cols-4">
                <SummaryCard label={translate('Total Records')} value={preview.summary.totalRecords} />
                <SummaryCard label={translate('Ready to Import')} value={preview.summary.readyToImport} />
                <SummaryCard label={translate('Duplicate Records Skipped')} value={preview.summary.duplicateRecordsSkipped} />
                <SummaryCard label={translate('Invalid Records')} value={preview.summary.invalidRecords} />
              </div>
            )}
            {importSummary && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <SummaryCard label={translate('Total Records')} value={importSummary.totalRecords} />
                <SummaryCard label={translate('Successfully Imported')} value={importSummary.successfullyImported} />
                <SummaryCard label={translate('Duplicate Records Skipped')} value={importSummary.duplicateRecordsSkipped} />
                <SummaryCard label={translate('Invalid Records')} value={importSummary.invalidRecords} />
                <SummaryCard label={translate('Failed Records')} value={importSummary.failedRecords} />
              </div>
            )}
            {preview?.rows?.length > 0 && (
              <div className="mt-5 overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-stone-50 text-xs uppercase tracking-wide text-muted">
                    <tr>{['Row', 'Centre Name', 'Centre Code', 'Village / District', 'State', 'PIN', 'Status', 'Result / Reason'].map((head) => (
                      <th key={head} className="px-3 py-3">{translate(head)}</th>
                    ))}</tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {preview.rows.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="px-3 py-3">{row.rowNumber}</td>
                        <td className="px-3 py-3">
                          {row.centreName || '—'}
                          {row.centreNameHi && <p className="mt-1 text-xs text-muted">{row.centreNameHi}</p>}
                        </td>
                        <td className="px-3 py-3">{row.centreCode || '—'}</td>
                        <td className="px-3 py-3">{[row.village, row.district].filter(Boolean).join(' / ') || '—'}</td>
                        <td className="px-3 py-3">{row.state || '—'}</td>
                        <td className="px-3 py-3">{row.pinCode || '—'}</td>
                        <td className="px-3 py-3">
                          <span className={row.outcome === 'ready' || row.outcome === 'imported'
                            ? 'font-medium text-emerald-700'
                            : row.outcome === 'duplicate' ? 'font-medium text-amber-700' : 'font-medium text-red-700'}>
                            {translate(({ ready: 'Ready to import', duplicate: 'Duplicate skipped', invalid: 'Invalid', imported: 'Imported', failed: 'Failed' })[row.outcome] || row.outcome)}
                          </span>
                        </td>
                        <td className="max-w-sm px-3 py-3 text-muted">{translateApiMessage(row.reason, language, translate('All checks passed'))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={closeImport} disabled={importLoading}
                className="rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-ink disabled:opacity-50">{translate('Cancel')}</button>
              {preview && !importSummary && (
                <button type="button" onClick={importPreviewedFile}
                  disabled={importLoading || preview.summary.readyToImport === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:cursor-not-allowed disabled:opacity-60">
                  <Upload size={17} /> {importLoading ? translate('Importing…') : translate('Import {count} Valid Records').replace('{count}', preview.summary.readyToImport)}
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
