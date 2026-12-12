import { useEffect, useMemo, useState } from 'react';
import { MapPinned, Phone } from 'lucide-react';
import api from '../services/api';

export default function FarmerCentresPage() {
  const [centres, setCentres] = useState([]);
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/api/v1/farmer/centres')
      .then(({ data }) => { if (active) setCentres(data.centres); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load procurement centres.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const districts = useMemo(
    () => [...new Set(centres.map((centre) => centre.district).filter(Boolean))].sort(),
    [centres],
  );
  const visibleCentres = useMemo(() => centres.filter((centre) =>
    centre.name.toLowerCase().includes(search.toLowerCase()) &&
    (!district || centre.district === district)), [centres, district, search]);

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">Find a location</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">Procurement Centres</h1>
      <p className="mt-2 text-sm text-muted">Browse active procurement centres near your district.</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label className="text-sm font-medium text-ink">Search by centre name
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search centres…"
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf" />
          </label>
          <label className="text-sm font-medium text-ink">Filter by district
            <select value={district} onChange={(event) => setDistrict(event.target.value)}
              className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-leaf">
              <option value="">All districts</option>
              {districts.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
      </section>
      {loading ? <p className="mt-6 text-sm text-muted" role="status">Loading procurement centres…</p> : centres.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <MapPinned className="mx-auto text-leaf" size={30} />
          <h2 className="mt-3 font-semibold text-forest">No active centres available</h2>
          <p className="mt-1 text-sm text-muted">Please check again later.</p>
        </section>
      ) : visibleCentres.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white p-8 text-center text-sm text-muted">No centres match your search.</p>
      ) : (
        <section className="mt-6 grid gap-4 md:grid-cols-2">
          {visibleCentres.map((centre) => (
            <article key={centre._id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-leaf"><MapPinned size={21} /></span>
                <div className="min-w-0">
                  <h2 className="font-semibold text-forest">{centre.name}</h2>
                  <p className="mt-1 text-xs font-medium uppercase tracking-wide text-muted">Centre code: {centre.centreCode}</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-ink">
                {[centre.address?.line1, centre.address?.village, centre.district, centre.state, centre.address?.pinCode]
                  .filter(Boolean).join(', ')}
              </p>
              {centre.contactNumber ? (
                <a href={`tel:${centre.contactNumber}`} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-leaf hover:underline">
                  <Phone size={16} /> {centre.contactNumber}
                </a>
              ) : <p className="mt-4 text-sm text-muted">Contact number not provided</p>}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
