import { useEffect, useState } from 'react';
import { Building2, Leaf, Sprout, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';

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
];

export default function SuperAdminDashboard() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">Administration</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">Dashboard</h1>
      <p className="mt-2 text-sm text-muted">A quick overview of KisanSetu procurement setup.</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {loading ? <p className="mt-6 text-sm text-muted" role="status">Loading dashboard…</p> : (
        <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map(({ key, label, icon: Icon }) => (
            <article key={key} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-leaf"><Icon size={21} /></span>
              <p className="mt-4 text-sm text-muted">{label}</p>
              <p className="mt-1 text-2xl font-semibold text-forest">{summary?.[key] ?? 0}</p>
            </article>
          ))}
        </section>
      )}
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-forest">Management</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {shortcuts.map((item) => (
            <Link key={item.to} to={item.to}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300">
              <h3 className="font-semibold text-forest">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{item.description}</p>
              <span className="mt-4 inline-block text-sm font-semibold text-leaf">Open module →</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
