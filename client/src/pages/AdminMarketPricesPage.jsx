import { useEffect, useState } from 'react';
import api from '../services/api';
import { formatBookingDate } from '../utils/bookings';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';

function price(value) {
  return value?.$numberDecimal ?? value ?? '—';
}

export default function AdminMarketPricesPage() {
  const { language, t, translate } = useLanguage();
  const copy = t.uiText.admin.marketPrices;
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [summary, setSummary] = useState(null);
  const [records, setRecords] = useState([]);
  const [filters, setFilters] = useState({ state: 'Uttar Pradesh', district: '', commodity: '', arrivalDateFrom: '', arrivalDateTo: '', sort: 'desc' });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let active = true;
    const params = { state: 'Uttar Pradesh', page: 1, limit: 50, sort: 'desc' };
    Promise.all([
      api.get('/api/v1/admin/market-prices/summary'),
      api.get('/api/v1/admin/market-prices', { params }),
    ]).then(([summaryResponse, recordsResponse]) => {
      if (!active) return;
      setSummary(summaryResponse.data);
      setRecords(recordsResponse.data.records);
      setTotal(recordsResponse.data.total);
      setPage(recordsResponse.data.page);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || copy.loadError);
    });
    return () => { active = false; };
  }, []);

  async function loadSummary() {
    const { data } = await api.get('/api/v1/admin/market-prices/summary');
    setSummary(data);
  }
  async function loadRecords(nextPage = page) {
    const params = Object.fromEntries(Object.entries({ ...filters, page: nextPage, limit: 50 }).filter(([, value]) => value !== ''));
    const { data } = await api.get('/api/v1/admin/market-prices', { params });
    setRecords(data.records);
    setTotal(data.total);
    setPage(data.page);
  }
  function uploadConfig() {
    return {
      headers: {
        'Content-Type': 'text/csv',
        'X-File-Name': encodeURIComponent(file.name),
      },
    };
  }
  async function previewFile() {
    setError('');
    setNotice('');
    setPreview(null);
    if (!file) {
      setError('Select a CSV file first.');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Only CSV files are supported.');
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post('/api/v1/admin/market-prices/import/preview', file, uploadConfig());
      setPreview(data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not preview this CSV file.');
    } finally {
      setBusy(false);
    }
  }
  async function importFile() {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { data } = await api.post('/api/v1/admin/market-prices/import', file, uploadConfig());
      setPreview(data);
      setNotice({
        imported: data.summary.importedRows,
        duplicates: data.summary.duplicateRows,
      });
      await Promise.all([loadSummary(), loadRecords(1)]);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not import this CSV file.');
    } finally {
      setBusy(false);
    }
  }
  function updateFilter(event) {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
  }
  async function applyFilters(event) {
    event.preventDefault();
    setError('');
    try {
      await loadRecords(1);
    } catch (requestError) {
      setError(requestError.response?.data?.message || copy.filterError);
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{translate('Administration')}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{copy.title}</h1>
      <p className="mt-2 text-sm text-muted">{copy.intro}</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, translate('Could not complete the request.'))}
      </p>}
      {notice && <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">
        {copy.importComplete.replace('{imported}', notice.imported).replace('{duplicates}', notice.duplicates)}
      </p>}

      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-forest">{copy.summary}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Summary label={copy.importedRecords} value={summary?.importedRecordCount ?? '—'} />
          <Summary label={copy.latestArrival} value={summary?.latestArrivalDate ? formatBookingDate(summary.latestArrivalDate, language === 'hi' ? 'hi-IN' : 'en-IN') : '—'} />
          <Summary label={copy.latestImport} value={summary?.latestImportDate ? new Date(summary.latestImportDate).toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN') : '—'} />
        </div>
        <p className="mt-3 text-xs text-muted">{copy.source} {summary?.source || 'data.gov.in'}. {copy.historicalNote}</p>
      </section>

      <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-forest">{copy.upload}</h2>
        <p className="mt-1 text-sm text-muted">{copy.uploadHelp}</p>
        <p className="mt-2 break-words rounded-lg bg-stone-50 p-3 font-mono text-xs text-muted">
          State, District, Market, Commodity, Variety, Grade, Arrival_Date, Min_x0020_Price, Max_x0020_Price, Modal_x0020_Price
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input type="file" accept=".csv,text/csv" onChange={(event) => {
            setFile(event.target.files?.[0] || null);
            setPreview(null);
          }} className="max-w-full text-sm" />
          <button type="button" onClick={previewFile} disabled={busy || !file} className="rounded-lg border border-emerald-800 px-4 py-2 text-sm font-semibold text-forest disabled:opacity-60">
            {translate(busy ? 'Validating…' : 'Validate and preview')}
          </button>
          <button type="button" onClick={importFile} disabled={busy || !file || !preview?.summary?.validRows} className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {copy.importValidRows}
          </button>
        </div>
        {preview && (
          <div className="mt-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Summary label={copy.totalRows} value={preview.summary.totalRows} />
              <Summary label={preview.summary.importedRows == null ? copy.validRows : copy.importedRows} value={preview.summary.importedRows ?? preview.summary.validRows} />
              <Summary label={copy.invalidRows} value={preview.summary.invalidRows} />
              <Summary label={copy.duplicateRows} value={preview.summary.duplicateRows} />
            </div>
            <div className="mt-4 max-h-80 overflow-auto rounded-xl border border-stone-200">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="sticky top-0 bg-stone-50 text-xs uppercase text-muted"><tr><th className="px-3 py-2">{copy.row}</th><th>{copy.rowStatus}</th><th>{copy.market}</th><th>{copy.district}</th><th>{copy.errors}</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {preview.rows.filter((row) => row.errors.length > 0).map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="px-3 py-2">{row.rowNumber}</td>
                      <td className="capitalize">{translate(({ valid: 'Valid', imported: 'Imported', invalid: 'Invalid', duplicate: 'Duplicate' })[row.status] || row.status)}</td>
                      <td>{row.market || '—'}</td>
                      <td>{row.district || '—'}</td>
                      <td className="text-red-800">{row.errors.map((message) => translateApiMessage(message, language, translate('Could not complete the request.'))).join('; ') || '—'}</td>
                    </tr>
                  ))}
                  {!preview.rows.some((row) => row.errors.length > 0) && <tr><td colSpan="5" className="px-3 py-5 text-center text-muted">{copy.noInvalidRows}</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-forest">{copy.importedMarketRecords}</h2>
        <form onSubmit={applyFilters} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterInput name="state" label={copy.state} value={filters.state} onChange={updateFilter} />
          <FilterInput name="district" label={copy.district} value={filters.district} onChange={updateFilter} />
          <FilterInput name="commodity" label={copy.commodity} value={filters.commodity} onChange={updateFilter} />
          <label className="text-xs font-medium text-muted">{copy.sortModal}
            <select name="sort" value={filters.sort} onChange={updateFilter} className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-ink">
              <option value="desc">{copy.highestToLowest}</option><option value="asc">{copy.lowestToHighest}</option>
            </select>
          </label>
          <label className="text-xs font-medium text-muted">{copy.arrivalFrom}<input type="date" name="arrivalDateFrom" value={filters.arrivalDateFrom} onChange={updateFilter} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
          <label className="text-xs font-medium text-muted">{copy.arrivalTo}<input type="date" name="arrivalDateTo" value={filters.arrivalDateTo} onChange={updateFilter} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
          <button className="self-end rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white">{copy.applyFilters}</button>
        </form>
        <p className="mt-3 text-sm text-muted">{total.toLocaleString(language === 'hi' ? 'hi-IN' : 'en-IN')} {copy.matchingRecords}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="border-b border-stone-200 text-xs uppercase text-muted"><tr>{[copy.state, copy.district, copy.market, copy.commodity, copy.variety, copy.min, copy.max, copy.modal, copy.arrivalDate, copy.imported].map((head) => <th key={head} className="px-2 py-3">{head}</th>)}</tr></thead>
            <tbody className="divide-y divide-stone-100">
              {records.map((record) => <tr key={record._id}>
                <td className="px-2 py-3">{record.state}</td><td>{record.district}</td><td>{record.market}</td><td>{record.commodity}</td><td>{record.variety || '—'}</td>
                <td>{price(record.minPrice)}</td><td>{price(record.maxPrice)}</td><td>{price(record.modalPrice)}</td><td>{formatBookingDate(record.arrivalDate, language === 'hi' ? 'hi-IN' : 'en-IN')}</td><td>{new Date(record.importedAt).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN')}</td>
              </tr>)}
              {!records.length && <tr><td colSpan="10" className="px-2 py-8 text-center text-muted">{copy.noMatchingRecords}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <button type="button" disabled={page <= 1} onClick={() => loadRecords(page - 1).catch((requestError) => setError(requestError.response?.data?.message || copy.loadError))} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">{translate('Previous')}</button>
          <span className="text-sm text-muted">{translate('Page')} {page} {translate('of')} {Math.max(1, Math.ceil(total / 50))}</span>
          <button type="button" disabled={page >= Math.ceil(total / 50)} onClick={() => loadRecords(page + 1).catch((requestError) => setError(requestError.response?.data?.message || copy.loadError))} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">{translate('Next')}</button>
        </div>
      </section>
    </div>
  );
}

function Summary({ label, value }) {
  return <div className="rounded-xl bg-canvas p-4"><p className="text-xs text-muted">{label}</p><p className="mt-1 font-semibold text-forest">{value}</p></div>;
}
function FilterInput({ label, ...props }) {
  return <label className="text-xs font-medium text-muted">{label}<input {...props} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-ink" /></label>;
}
