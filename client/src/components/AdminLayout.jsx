import { CalendarDays, IndianRupee, LayoutDashboard, Leaf, LogOut, MapPinned, Store, Wheat } from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import LanguageSelector from './LanguageSelector';

const links = [
  { to: '/dashboard/super-admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/dashboard/super-admin/centres', label: 'Manage Centres', icon: MapPinned },
  { to: '/dashboard/super-admin/crops', label: 'Manage Crops', icon: Wheat },
  { to: '/dashboard/super-admin/rates', label: 'Manage Crop Rates', icon: Leaf },
  { to: '/dashboard/super-admin/bookings', label: 'Manage Bookings', icon: CalendarDays },
  { to: '/dashboard/super-admin/financial', label: 'Financial Overview', icon: IndianRupee },
  { to: '/dashboard/super-admin/market-prices', label: 'Manage Market Prices', icon: Store },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const { language, translate } = useLanguage();
  const navigate = useNavigate();

  async function signOut() {
    let notice;
    try {
      await logout();
    } catch (error) {
      notice = translateApiMessage(error.response?.data?.message, language, translate('You were signed out on this device.'));
    }
    navigate('/login', { replace: true, state: notice ? { notice } : undefined });
  }

  return (
    <main className="min-h-screen bg-canvas">
      <header className="bg-forest text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10"><Leaf size={22} /></span>
            <div>
              <p className="font-bold leading-tight">KisanSetu</p>
              <p className="text-xs text-emerald-100">{translate('Super Admin')}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSelector />
            <span className="hidden text-sm text-emerald-50 sm:inline">{user.name}</span>
            <button type="button" onClick={signOut}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm font-medium hover:bg-white/10">
              <LogOut size={17} /> <span className="hidden sm:inline">{translate('Logout')}</span>
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 px-5 py-7 sm:px-8 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label={translate('Admin navigation')}
          className="flex gap-2 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-2 shadow-sm lg:flex-col lg:self-start">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                isActive ? 'bg-emerald-50 text-forest' : 'text-muted hover:bg-stone-50 hover:text-forest'
              }`}>
              <Icon size={18} /> {translate(label)}
            </NavLink>
          ))}
        </nav>
        <section className="min-w-0"><Outlet /></section>
      </div>
    </main>
  );
}
