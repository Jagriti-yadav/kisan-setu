import { useEffect, useRef, useState } from 'react';
import { Building2, CalendarDays, CalendarPlus, ClipboardList, Compass, Leaf, MapPinned, Sprout, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { dateKey } from '../utils/bookings';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedName } from '../utils/localizedNames';

function rateValue(value) {
  return value?.$numberDecimal ?? value ?? '';
}

export default function FarmerDashboard() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const copy = t.farmer.dashboard;
  const copyRef = useRef({ language, copy });
  useEffect(() => { copyRef.current = { language, copy }; }, [language, copy]);
  const currency = new Intl.NumberFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  });
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/api/v1/farmer/profile'),
      api.get('/api/v1/farmer/centres'),
      api.get('/api/v1/farmer/crops'),
      api.get('/api/v1/farmer/crop-rates'),
      api.get('/api/v1/bookings/mine'),
    ]).then(([profileResponse, centresResponse, cropsResponse, ratesResponse, bookingsResponse]) => {
      if (active) {
        setDashboard({
          completion: profileResponse.data.completion,
          centres: centresResponse.data.centres,
          crops: cropsResponse.data.crops,
          rates: ratesResponse.data.cropRates,
          bookings: bookingsResponse.data.bookings,
          today: new Date().toISOString().slice(0, 10),
        });
      }
    }).catch((requestError) => {
      if (active) setError(translateApiMessage(
        requestError.response?.data?.message,
        copyRef.current.language,
        copyRef.current.copy.loadError,
      ));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const activeBookings = dashboard?.bookings.filter((booking) => (
    !['cancelled', 'procured', 'rejected'].includes(booking.status)
  )) || [];
  const stats = dashboard ? [
    { key: 'profileCompletion', value: `${dashboard.completion.percent}%`, icon: Leaf },
    { key: 'upcomingVisits', value: String(activeBookings.filter((booking) => dateKey(booking.procurementDate) >= dashboard.today).length), icon: CalendarDays },
    { key: 'completedDeliveries', value: String(dashboard.bookings.filter((booking) => booking.status === 'procured').length), icon: Truck },
    { key: 'availableCentres', value: String(dashboard.centres.length), icon: Building2 },
    { key: 'availableCrops', value: String(dashboard.crops.length), icon: Sprout },
    { key: 'currentRates', value: String(dashboard.rates.length), icon: MapPinned },
  ] : [];
  const profileStatus = copy.profileStatuses[dashboard?.completion.status] || dashboard?.completion.status;

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{copy.title}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{copy.welcome} {user.name}</h1>
      <p className="mt-2 text-sm text-muted">{copy.intro}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to="/dashboard/farmer/book" className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-leaf">
          <CalendarPlus size={17} /> {copy.bookSlot}
        </Link>
        <Link to="/dashboard/farmer/recommend-centres" className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50">
          <Compass size={17} /> {copy.recommend}
        </Link>
        <Link to="/dashboard/farmer/bookings" className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50">
          <ClipboardList size={17} /> {copy.myBookings}
        </Link>
      </div>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, copy.loadError)}
      </p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">{copy.loading}</p> : dashboard && (
        <>
          <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {stats.map(({ key, value, icon: Icon }) => (
              <article key={key} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-leaf"><Icon size={21} /></span>
                <p className="mt-4 text-sm text-muted">{copy[key]}</p>
                <p className="mt-1 text-2xl font-semibold capitalize text-forest">{value}</p>
                {key === 'profileCompletion' && (
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100" role="progressbar"
                    aria-label={copy.profileCompletion} aria-valuenow={dashboard.completion.percent} aria-valuemin="0" aria-valuemax="100">
                    <div className="h-full rounded-full bg-leaf" style={{ width: `${dashboard.completion.percent}%` }} />
                  </div>
                )}
              </article>
            ))}
          </section>
          <p className="mt-4 text-xs text-muted">
            {copy.totalsNote} {copy.profileStatus}{' '}
            <span className="font-semibold capitalize">{profileStatus}</span>.
          </p>
          <div className="mt-8 grid gap-5 xl:grid-cols-2">
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-forest">{copy.centresHeading}</h2>
                <Link to="/dashboard/farmer/centres" className="text-sm font-semibold text-leaf hover:underline">{copy.viewAll}</Link>
              </div>
              {dashboard.centres.length ? (
                <ul className="mt-4 divide-y divide-stone-100">
                  {dashboard.centres.slice(0, 3).map((centre) => (
                    <li key={centre._id} className="py-3">
                      <p className="font-medium text-ink">{localizedName(centre, language)}</p>
                      <p className="mt-1 text-sm text-muted">{centre.address?.village}, {centre.district}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-4 text-sm text-muted">{copy.noCentres}</p>}
            </section>
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-forest">{copy.ratesHeading}</h2>
                <Link to="/dashboard/farmer/rates" className="text-sm font-semibold text-leaf hover:underline">{copy.viewRates}</Link>
              </div>
              {dashboard.rates.length ? (
                <ul className="mt-4 divide-y divide-stone-100">
                  {dashboard.rates.slice(0, 3).map((rate) => (
                    <li key={rate._id} className="flex items-center justify-between gap-3 py-3">
                      <span className="font-medium text-ink">{localizedName(rate.crop, language)}</span>
                      <span className="text-right text-sm font-semibold text-forest">
                        {currency.format(Number(rateValue(rate.procurementRate)))} {copy.perQuintal}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-4 text-sm text-muted">{copy.noRates}</p>}
            </section>
          </div>
          <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-forest">{copy.availableCrops}</h2>
              <Link to="/dashboard/farmer/rates" className="text-sm font-semibold text-leaf hover:underline">{copy.cropDetails}</Link>
            </div>
            {dashboard.crops.length ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {dashboard.crops.slice(0, 8).map((crop) => (
                  <span key={crop._id} className="rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-medium text-forest">
                    {localizedName(crop, language)}
                  </span>
                ))}
              </div>
            ) : <p className="mt-4 text-sm text-muted">{copy.noCrops}</p>}
          </section>
        </>
      )}
    </div>
  );
}
