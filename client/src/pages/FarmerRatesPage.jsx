import { useEffect, useRef, useState } from 'react';
import { Leaf, Sprout } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedName } from '../utils/localizedNames';
import api from '../services/api';

function decimalValue(value) {
  return value?.$numberDecimal ?? value ?? '';
}

function formatDate(value, locale) {
  return value ? new Date(value).toLocaleDateString(locale, { timeZone: 'UTC' }) : '';
}

function formatRate(value, locale, perQuintal) {
  const amount = Number(decimalValue(value));
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
  return Number.isFinite(amount) ? `${currency.format(amount)} ${perQuintal}` : '—';
}

export default function FarmerRatesPage() {
  const { language, t } = useLanguage();
  const copy = t.farmer.rates;
  const copyRef = useRef({ language, copy });
  useEffect(() => { copyRef.current = { language, copy }; }, [language, copy]);
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const [crops, setCrops] = useState([]);
  const [cropRates, setCropRates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/api/v1/farmer/crops'),
      api.get('/api/v1/farmer/crop-rates'),
    ]).then(([cropResponse, rateResponse]) => {
      if (!active) return;
      setCrops(cropResponse.data.crops);
      setCropRates(rateResponse.data.cropRates);
    }).catch((requestError) => {
      if (active) setError(translateApiMessage(
        requestError.response?.data?.message,
        copyRef.current.language,
        copyRef.current.copy.loadError,
      ));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{t.farmer.marketInformation}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{copy.title}</h1>
      <p className="mt-2 text-sm text-muted">{copy.intro}</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, copy.loadError)}
      </p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">{copy.loading}</p> : (
        <>
          <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2">
              <Sprout className="text-leaf" size={21} />
              <h2 className="text-lg font-semibold text-forest">{copy.crops}</h2>
            </div>
            {crops.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {crops.map((crop) => (
                  <article key={crop._id} className="rounded-xl border border-stone-200 bg-canvas p-4">
                    <h3 className="font-semibold text-forest">{localizedName(crop, language)}</h3>
                    <p className="mt-1 text-sm text-muted">{crop.category || copy.categoryFallback} · {crop.unit}</p>
                    {crop.description && <p className="mt-2 text-sm leading-5 text-ink">{crop.description}</p>}
                  </article>
                ))}
              </div>
            ) : <p className="mt-4 text-sm text-muted">{copy.emptyCrops}</p>}
          </section>
          <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2">
              <Leaf className="text-leaf" size={21} />
              <h2 className="text-lg font-semibold text-forest">{copy.rates}</h2>
            </div>
            {cropRates.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                    <tr>{[copy.crop, copy.season, copy.procurementRate, copy.msp, copy.validDates].map((head) => <th key={head} className="px-3 py-3">{head}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {cropRates.map((rate) => (
                      <tr key={rate._id}>
                        <td className="px-3 py-4 font-medium text-forest">
                          {localizedName(rate.crop, language) || copy.cropFallback}
                          {rate.crop?.category && <p className="mt-1 text-xs font-normal text-muted">{rate.crop.category}</p>}
                        </td>
                        <td className="px-3 py-4">{rate.season?.name || '—'}</td>
                        <td className="px-3 py-4 font-semibold text-forest">{formatRate(rate.procurementRate, locale, copy.perQuintal)}</td>
                        <td className="px-3 py-4">{formatRate(rate.msp, locale, copy.perQuintal)}</td>
                        <td className="px-3 py-4">{formatDate(rate.effectiveFrom, locale)}{rate.effectiveTo ? ` – ${formatDate(rate.effectiveTo, locale)}` : copy.onward}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{copy.emptyRates}</p>}
          </section>
        </>
      )}
    </div>
  );
}
