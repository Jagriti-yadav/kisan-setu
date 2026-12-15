import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPinned, Phone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedName, searchableNameText } from '../utils/localizedNames';
import api from '../services/api';

export default function FarmerCentresPage() {
  const { language, t } = useLanguage();
  const copy = t.farmer.centres;
  const copyRef = useRef({ language, copy });
  useEffect(() => { copyRef.current = { language, copy }; }, [language, copy]);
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
        if (active) setError(translateApiMessage(
          requestError.response?.data?.message,
          copyRef.current.language,
          copyRef.current.copy.loadError,
        ));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const districts = useMemo(
    () => [...new Set(centres.map((centre) => centre.district).filter(Boolean))].sort(),
    [centres],
  );
  const visibleCentres = useMemo(() => centres.filter((centre) =>
    searchableNameText(centre, centre.centreCode, centre.address?.village, centre.district)
      .includes(search.toLowerCase()) &&
    (!district || centre.district === district)), [centres, district, search]);

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{t.farmer.findLocation}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{copy.title}</h1>
      <p className="mt-2 text-sm text-muted">{copy.intro}</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, copy.loadError)}
      </p>}
      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label className="text-sm font-medium text-ink">{copy.search}
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.searchPlaceholder}
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf" />
          </label>
          <label className="text-sm font-medium text-ink">{copy.districtFilter}
            <select value={district} onChange={(event) => setDistrict(event.target.value)}
              className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-leaf">
              <option value="">{copy.allDistricts}</option>
              {districts.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
      </section>
      {loading ? <p className="mt-6 text-sm text-muted" role="status">{copy.loading}</p> : centres.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <MapPinned className="mx-auto text-leaf" size={30} />
          <h2 className="mt-3 font-semibold text-forest">{copy.emptyTitle}</h2>
          <p className="mt-1 text-sm text-muted">{copy.emptyHelp}</p>
        </section>
      ) : visibleCentres.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white p-8 text-center text-sm text-muted">{copy.noMatches}</p>
      ) : (
        <section className="mt-6 grid gap-4 md:grid-cols-2">
          {visibleCentres.map((centre) => (
            <article key={centre._id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-leaf"><MapPinned size={21} /></span>
                <div className="min-w-0">
                  <h2 className="font-semibold text-forest">{localizedName(centre, language)}</h2>
                  <p className="mt-1 text-xs font-medium uppercase tracking-wide text-muted">{copy.centreCode} {centre.centreCode}</p>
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
              ) : <p className="mt-4 text-sm text-muted">{copy.noContact}</p>}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
