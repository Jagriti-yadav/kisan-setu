import { useEffect, useState } from 'react';
import { Building2, Leaf, Sprout, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedField } from '../utils/localizedNames';

const statCards = [
  { key: 'totalFarmers', label: 'Total farmers', icon: Users },
  { key: 'totalCentres', label: 'Procurement centres', icon: Building2 },
  { key: 'totalCrops', label: 'Total crops', icon: Sprout },
  { key: 'activeCropRates', label: 'Active crop rates', icon: Leaf },
];

const shortcuts = [
  { to: '/dashboard/super-admin/centres', title: 'Manage Centres', description: 'Add and update procurement centre details.' },
  { to: '/dashboard/super-admin/crops', title: 'Manage Crops', description: 'Maintain the crops available for procurement.' },
  { to: '/dashboard/super-admin/rates', title: 'Manage Crop Rates', description: 'Set crop procurement rates per quintal.' },
  { to: '/dashboard/super-admin/bookings', title: 'Manage Bookings', description: 'Search bookings and update their status.' },
];

export default function SuperAdminDashboard() {
  const { language, translate } = useLanguage();
  const [summary, setSummary] = useState(null);
  const [queueOverview, setQueueOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [queueLoading, setQueueLoading] = useState(true);
  const [error, setError] = useState('');
  const [queueError, setQueueError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/api/v1/admin/dashboard')
      .then(({ data }) => { if (active) setSummary(data.summary); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Could not load dashboard details.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/api/v1/queue/admin-overview')
      .then(({ data }) => { if (active) setQueueOverview(data.overview); })
      .catch((requestError) => {
        if (active) setQueueError(requestError.response?.data?.message || 'Could not load queue overview.');
      })
      .finally(() => { if (active) setQueueLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{translate('Administration')}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{translate('Dashboard')}</h1>
      <p className="mt-2 text-sm text-muted">{translate('A quick overview of KisanSetu procurement setup.')}</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, translate('Could not load dashboard details.'))}
      </p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">{translate('Loading dashboard…')}</p> : (
        <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map(({ key, label, icon: Icon }) => (
            <article key={key} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-leaf"><Icon size={21} /></span>
              <p className="mt-4 text-sm text-muted">{translate(label)}</p>
              <p className="mt-1 text-2xl font-semibold text-forest">{summary?.[key] ?? 0}</p>
            </article>
          ))}
        </section>
      )}
      <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-forest">{translate('Today’s queue overview')}</h2>
        <p className="mt-1 text-sm text-muted">{translate('Counts use each centre’s local procurement date.')}</p>
        {queueError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {translateApiMessage(queueError, language, translate('Could not load queue overview.'))}
        </p>}
        {queueLoading ? <p className="mt-4 text-sm text-muted" role="status">{translate('Loading queue overview…')}</p> : queueOverview && (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <QueueStat label={translate('Waiting bookings')} value={queueOverview.waitingBookings} />
              <QueueStat label={translate('Currently processing')} value={queueOverview.processingBookings} />
              <QueueStat label={translate('Completed today')} value={queueOverview.completedBookingsToday} />
            </div>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-muted">
                  <tr>{['Centre', 'Date', 'Waiting', 'Processing', 'Completed'].map((heading) => (
                    <th key={heading} className="px-3 py-3">{translate(heading)}</th>
                  ))}</tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {queueOverview.centres.map((centre) => (
                    <tr key={centre.centreId}>
                      <td className="px-3 py-3 font-medium text-forest">{localizedField(centre.centreName, centre.centreNameHi, language)} <span className="text-xs text-muted">({centre.centreCode})</span></td>
                      <td className="px-3 py-3">{centre.date}</td>
                      <td className="px-3 py-3">{centre.waitingBookings}</td>
                      <td className="px-3 py-3">{centre.processingBookings}</td>
                      <td className="px-3 py-3">{centre.completedBookings}</td>
                    </tr>
                  ))}
                  {!queueOverview.centres.length && <tr><td colSpan="5" className="px-3 py-6 text-center text-muted">{translate('No procurement centres.')}</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-forest">{translate('Management')}</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {shortcuts.map((item) => (
            <Link key={item.to} to={item.to}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300">
              <h3 className="font-semibold text-forest">{translate(item.title)}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{translate(item.description)}</p>
              <span className="mt-4 inline-block text-sm font-semibold text-leaf">{translate('Open module →')}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function QueueStat({ label, value }) {
  return (
    <article className="rounded-xl bg-canvas p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-forest">{value ?? 0}</p>
    </article>
  );
}
