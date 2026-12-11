import { CalendarDays, Leaf, LogOut, ShieldCheck, Tractor, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const roleLabels = {
  farmer: 'Farmer',
  operator: 'Operator',
  super_admin: 'Super Admin',
};

const icons = {
  CalendarDays,
  Leaf,
  ShieldCheck,
  Tractor,
  Users,
};

function StatCard({ stat }) {
  const Icon = icons[stat.icon] || Leaf;
  return (
    <article className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-leaf">
        <Icon size={21} />
      </span>
      <p className="mt-4 text-sm text-muted">{stat.label}</p>
      <p className="mt-1 text-2xl font-semibold text-forest">{stat.value}</p>
    </article>
  );
}

export default function DashboardLayout({ stats, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function signOut() {
    let notice;
    try {
      await logout();
    } catch (error) {
      notice = error.response?.data?.message || 'You were signed out on this device.';
    }
    navigate('/login', { replace: true, state: notice ? { notice } : undefined });
  }

  return (
    <main className="min-h-screen bg-canvas">
      <header className="bg-forest text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
              <Leaf size={22} />
            </span>
            <div>
              <p className="font-bold leading-tight">KisanSetu</p>
              <p className="text-xs text-emerald-100">Smart agricultural procurement</p>
            </div>
          </div>
          <button type="button" onClick={signOut}
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm font-medium hover:bg-white/10">
            <LogOut size={17} /> <span className="hidden sm:inline">Log out</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">
            {roleLabels[user.role]} dashboard
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
            Welcome, {user.name}
          </h1>
          <p className="mt-2 text-sm text-muted">Signed in as {user.role.replace('_', ' ')}.</p>
        </div>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stats.map((stat) => <StatCard key={stat.label} stat={stat} />)}
        </section>
        {children}
        <footer className="mt-10 border-t border-stone-200 pt-5 text-xs text-muted">
          KisanSetu · Phase 2 authentication
        </footer>
      </div>
    </main>
  );
}
