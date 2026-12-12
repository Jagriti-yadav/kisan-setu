import { useEffect, useState } from 'react';
import { Leaf, Sprout } from 'lucide-react';
import api from '../services/api';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

function decimalValue(value) {
  return value?.$numberDecimal ?? value ?? '';
}

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString('en-IN', { timeZone: 'UTC' }) : '';
}

function formatRate(value) {
  const amount = Number(decimalValue(value));
  return Number.isFinite(amount) ? `${currency.format(amount)} / quintal` : '—';
}

export default function FarmerRatesPage() {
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
      if (active) setError(requestError.response?.data?.message || 'Could not load crop information and rates.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">Market information</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">Crops &amp; Rates</h1>
      <p className="mt-2 text-sm text-muted">Active crop information and current approved procurement rates.</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">Loading crops and rates…</p> : (
        <>
          <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2">
              <Sprout className="text-leaf" size={21} />
              <h2 className="text-lg font-semibold text-forest">Available crops</h2>
            </div>
            {crops.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {crops.map((crop) => (
                  <article key={crop._id} className="rounded-xl border border-stone-200 bg-canvas p-4">
                    <h3 className="font-semibold text-forest">{crop.name}</h3>
                    <p className="mt-1 text-sm text-muted">{crop.category || 'Crop'} · {crop.unit}</p>
                    {crop.description && <p className="mt-2 text-sm leading-5 text-ink">{crop.description}</p>}
                  </article>
                ))}
              </div>
            ) : <p className="mt-4 text-sm text-muted">No active crops are available.</p>}
          </section>
          <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2">
              <Leaf className="text-leaf" size={21} />
              <h2 className="text-lg font-semibold text-forest">Current procurement rates</h2>
            </div>
            {cropRates.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                    <tr>{['Crop', 'Season', 'Procurement rate', 'MSP', 'Valid from / to'].map((head) => <th key={head} className="px-3 py-3">{head}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {cropRates.map((rate) => (
                      <tr key={rate._id}>
                        <td className="px-3 py-4 font-medium text-forest">
                          {rate.crop?.name || 'Crop'}
                          {rate.crop?.category && <p className="mt-1 text-xs font-normal text-muted">{rate.crop.category}</p>}
                        </td>
                        <td className="px-3 py-4">{rate.season?.name || '—'}</td>
                        <td className="px-3 py-4 font-semibold text-forest">{formatRate(rate.procurementRate)}</td>
                        <td className="px-3 py-4">{formatRate(rate.msp)}</td>
                        <td className="px-3 py-4">{formatDate(rate.effectiveFrom)}{rate.effectiveTo ? ` – ${formatDate(rate.effectiveTo)}` : ' onward'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">No current procurement rates are available.</p>}
          </section>
        </>
      )}
    </div>
  );
}
