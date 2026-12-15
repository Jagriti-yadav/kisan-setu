import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import api from '../services/api';
import { formatBookingDate } from '../utils/bookings';
import { localizedName } from '../utils/localizedNames';

const districts = ['Meerut', 'Muzaffarnagar', 'Baghpat', 'Ghaziabad', 'Hapur'];

function price(value) {
  return value?.$numberDecimal ?? value ?? '—';
}

export default function MarketPriceComparisonPage() {
  const { language, t } = useLanguage();
  const copy = t.farmer.marketPrices;
  const copyRef = useRef({ language, copy });
  useEffect(() => { copyRef.current = { language, copy }; }, [language, copy]);
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const [crops, setCrops] = useState([]);
  const [cropId, setCropId] = useState('');
  const [district, setDistrict] = useState('Meerut');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('desc');
  const [includeNearby, setIncludeNearby] = useState(true);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/v1/farmer/crops')
      .then(({ data }) => setCrops(data.crops))
      .catch((requestError) => setError(translateApiMessage(
        requestError.response?.data?.message,
        copyRef.current.language,
        copyRef.current.copy.loadCropsError,
      )))
      .finally(() => setLoading(false));
  }, []);

  async function search(event) {
    event.preventDefault();
    setError('');
    setSearching(true);
    try {
      const { data } = await api.get('/api/v1/farmer/market-prices', {
        params: {
          cropId,
          district,
          arrivalDateFrom: from || undefined,
          arrivalDateTo: to || undefined,
          sort,
          includeNearby,
        },
      });
      setResult(data);
    } catch (requestError) {
      setResult(null);
      setError(translateApiMessage(
        requestError.response?.data?.message,
        copyRef.current.language,
        copyRef.current.copy.loadPricesError,
      ));
    } finally {
      setSearching(false);
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{t.farmer.farmerServices}</p>
      <h1 className="mt-2 text-3xl font-semibold text-forest">{copy.title}</h1>
      <p className="mt-2 text-sm leading-6 text-muted">{copy.intro}</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, copy.loadPricesError)}
      </p>}

      <form onSubmit={search} className="mt-6 grid gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm font-medium text-ink">{copy.crop}
          <select required value={cropId} onChange={(event) => setCropId(event.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5">
            <option value="">{copy.selectCrop}</option>
            {crops.map((crop) => <option key={crop._id} value={crop._id}>{localizedName(crop, language)}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-ink">{copy.district}
          <select required value={district} onChange={(event) => setDistrict(event.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5">
            {districts.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-ink">{copy.arrivalFrom}
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5" />
        </label>
        <label className="text-sm font-medium text-ink">{copy.arrivalTo}
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5" />
        </label>
        <label className="text-sm font-medium text-ink">{copy.sortBy}
          <select value={sort} onChange={(event) => setSort(event.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5">
            <option value="desc">{copy.highest}</option>
            <option value="asc">{copy.lowest}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
          <input type="checkbox" checked={includeNearby} onChange={(event) => setIncludeNearby(event.target.checked)} />
          {copy.includeNearby}
        </label>
        <button disabled={loading || searching || !crops.length} className="self-end rounded-lg bg-forest px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {searching ? copy.searching : copy.viewPrices}
        </button>
      </form>

      {result && (
        <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <h2 className="font-semibold text-forest">{localizedName(result.crop, language)} {copy.mandiRecords}</h2>
              <p className="mt-1 text-sm text-muted">
                {copy.districts} {result.districts.join(', ')} · {copy.source} {result.source}
              </p>
            </div>
            <p className="text-right text-xs text-muted">
              {copy.latestArrival} {result.latestArrivalDate ? formatBookingDate(result.latestArrivalDate, locale) : '—'}<br />
              {copy.latestImport} {result.latestImportDate ? new Date(result.latestImportDate).toLocaleString(locale) : '—'}
            </p>
          </div>

          {result.governmentRate && (
            <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">
              <p>{copy.governmentRate} <b>₹{price(result.governmentRate.amount)} {copy.perQuintal}</b> ({result.governmentRate.season})</p>
              <p className="mt-1">{copy.unitWarning}</p>
            </div>
          )}
          {!result.governmentRate && (
            <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
              {copy.noGovernmentRate}
            </p>
          )}

          {!result.recentRecordsAvailable && (
            <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950" role="status">
              {copy.noRecentRecords}
            </p>
          )}
          <p className="mt-3 text-xs leading-5 text-muted">
            {copy.priceUnit} {result.mandiPriceUnit.label}. {copy.sourceDate}
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                <tr>{[copy.market, copy.district, copy.variety, copy.minPrice, copy.maxPrice, copy.modalPrice, copy.arrivalDate, copy.source].map((head) => <th key={head} className="px-3 py-3">{head}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {result.records.map((record) => (
                  <tr key={record._id}>
                    <td className="px-3 py-3 font-medium text-forest">{record.market}</td>
                    <td className="px-3 py-3">{record.district}</td>
                    <td className="px-3 py-3">{record.variety || '—'}</td>
                    <td className="px-3 py-3">{price(record.minPrice)}</td>
                    <td className="px-3 py-3">{price(record.maxPrice)}</td>
                    <td className="px-3 py-3 font-semibold">{price(record.modalPrice)}</td>
                    <td className="px-3 py-3">{formatBookingDate(record.arrivalDate, locale)}</td>
                    <td className="px-3 py-3">{record.source}</td>
                  </tr>
                ))}
                {!result.records.length && <tr><td colSpan="8" className="px-3 py-8 text-center text-muted">{copy.noMatches}</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
