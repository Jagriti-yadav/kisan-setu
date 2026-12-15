import {
  ClipboardList,
  CreditCard,
  History,
  LayoutDashboard,
  Leaf,
  ListOrdered,
  LogOut,
  Scale,
  UserRound,
} from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import LanguageSelector from './LanguageSelector';

const links = [
  { to: '/dashboard/operator', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/dashboard/operator/bookings', label: 'Booking Management', icon: ClipboardList },
  { to: '/dashboard/operator/queue', label: 'Queue Management', icon: ListOrdered },
  { to: '/dashboard/operator/procurement', label: 'Weighment & Quality', icon: Scale },
  { to: '/dashboard/operator/payments', label: 'Payment Management', icon: CreditCard },
  { to: '/dashboard/operator/history', label: 'Procurement History', icon: History },
  { to: '/dashboard/operator/profile', label: 'My Profile', icon: UserRound },
];

export default function OperatorLayout() {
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
              <p className="text-xs text-emerald-100">{translate('Operator workspace')}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSelector />
            <span className="hidden text-sm text-emerald-50 sm:inline">{user.name}</span>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 px-5 py-6 sm:px-8 lg:grid-cols-[250px_minmax(0,1fr)] lg:py-8">
        <nav aria-label={translate('Operator navigation')}
          className="flex gap-2 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-2 shadow-sm lg:flex-col lg:self-start">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                isActive ? 'bg-emerald-50 text-forest ring-1 ring-emerald-100' : 'text-muted hover:bg-stone-50 hover:text-forest'
              }`}>
              <Icon size={18} /> {translate(label)}
            </NavLink>
          ))}
          <button type="button" onClick={signOut}
            className="flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium text-muted transition hover:bg-red-50 hover:text-red-800 lg:mt-2">
            <LogOut size={18} /> {translate('Logout')}
          </button>
        </nav>
        <section className="min-w-0"><Outlet /></section>
      </div>
    </main>
  );
}
