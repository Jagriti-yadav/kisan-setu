import { useEffect, useState } from 'react';
import { Building2, CalendarDays, CalendarPlus, ClipboardList, Compass, Leaf, MapPinned, Sprout, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { dateKey } from '../utils/bookings';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

function rateValue(value) {
  return value?.$numberDecimal ?? value ?? '';
}

export default function FarmerDashboard() {
  const { user } = useAuth();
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
      if (active) setError(requestError.response?.data?.message || 'Could not load your dashboard. Please try again.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const activeBookings = dashboard?.bookings.filter((booking) => (
    !['cancelled', 'procured', 'rejected'].includes(booking.status)
  )) || [];
  const stats = dashboard ? [
    { label: 'Profile completion', value: `${dashboard.completion.percent}%`, icon: Leaf },
    { label: 'Upcoming visits', value: String(activeBookings.filter((booking) => dateKey(booking.procurementDate) >= dashboard.today).length), icon: CalendarDays },
    { label: 'Completed deliveries', value: String(dashboard.bookings.filter((booking) => booking.status === 'procured').length), icon: Truck },
    { label: 'Available centres', value: String(dashboard.centres.length), icon: Building2 },
    { label: 'Available crops', value: String(dashboard.crops.length), icon: Sprout },
    { label: 'Current crop rates', value: String(dashboard.rates.length), icon: MapPinned },
  ] : [];

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">Farmer dashboard</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">Welcome, {user.name}</h1>
      <p className="mt-2 text-sm text-muted">Explore procurement centres, current rates and your upcoming bookings.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to="/dashboard/farmer/book" className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-leaf">
          <CalendarPlus size={17} /> Book a Slot
        </Link>
        <Link to="/dashboard/farmer/recommend-centres" className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50">
          <Compass size={17} /> Smart Centre Recommendation
        </Link>
        <Link to="/dashboard/farmer/bookings" className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-emerald-50">
          <ClipboardList size={17} /> My Bookings
        </Link>
      </div>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">Loading your dashboard…</p> : dashboard && (
        <>
          <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {stats.map(({ label, value, icon: Icon }) => (
              <article key={label} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-leaf"><Icon size={21} /></span>
                <p className="mt-4 text-sm text-muted">{label}</p>
                <p className="mt-1 text-2xl font-semibold capitalize text-forest">{value}</p>
                {label === 'Profile completion' && (
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100" role="progressbar"
                    aria-label="Profile completion" aria-valuenow={dashboard.completion.percent} aria-valuemin="0" aria-valuemax="100">
                    <div className="h-full rounded-full bg-leaf" style={{ width: `${dashboard.completion.percent}%` }} />
                  </div>
                )}
              </article>
            ))}
          </section>
          <p className="mt-4 text-xs text-muted">
            Visit totals use active bookings; completed delivery totals use the existing Completed booking status.
            Profile status: <span className="font-semibold capitalize">{dashboard.completion.status}</span>.
          </p>
          <div className="mt-8 grid gap-5 xl:grid-cols-2">
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-forest">Available procurement centres</h2>
                <Link to="/dashboard/farmer/centres" className="text-sm font-semibold text-leaf hover:underline">View all</Link>
              </div>
              {dashboard.centres.length ? (
                <ul className="mt-4 divide-y divide-stone-100">
                  {dashboard.centres.slice(0, 3).map((centre) => (
                    <li key={centre._id} className="py-3">
                      <p className="font-medium text-ink">{centre.name}</p>
                      <p className="mt-1 text-sm text-muted">{centre.address?.village}, {centre.district}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-4 text-sm text-muted">No active procurement centres are available.</p>}
            </section>
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-forest">Current procurement rates</h2>
                <Link to="/dashboard/farmer/rates" className="text-sm font-semibold text-leaf hover:underline">View rates</Link>
              </div>
              {dashboard.rates.length ? (
                <ul className="mt-4 divide-y divide-stone-100">
                  {dashboard.rates.slice(0, 3).map((rate) => (
                    <li key={rate._id} className="flex items-center justify-between gap-3 py-3">
                      <span className="font-medium text-ink">{rate.crop?.name}</span>
                      <span className="text-right text-sm font-semibold text-forest">
                        {currency.format(Number(rateValue(rate.procurementRate)))} / quintal
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-4 text-sm text-muted">No current procurement rates are available.</p>}
            </section>
          </div>
          <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-forest">Available crops</h2>
              <Link to="/dashboard/farmer/rates" className="text-sm font-semibold text-leaf hover:underline">Crop details</Link>
            </div>
            {dashboard.crops.length ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {dashboard.crops.slice(0, 8).map((crop) => (
                  <span key={crop._id} className="rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-medium text-forest">
                    {crop.name}
                  </span>
                ))}
              </div>
            ) : <p className="mt-4 text-sm text-muted">No active crops are available.</p>}
          </section>
        </>
      )}
    </div>
  );
}
