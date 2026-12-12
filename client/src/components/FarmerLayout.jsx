import { CalendarDays, CalendarPlus, CircleUserRound, ClipboardList, Compass, Leaf, LogOut, MapPinned, Sprout } from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const links = [
  { to: '/dashboard/farmer', label: 'Dashboard', icon: CalendarDays, end: true },
  { to: '/dashboard/farmer/profile', label: 'My Profile', icon: CircleUserRound },
  { to: '/dashboard/farmer/centres', label: 'Procurement Centres', icon: MapPinned },
  { to: '/dashboard/farmer/rates', label: 'Crop Rates', icon: Sprout },
  { to: '/dashboard/farmer/recommend-centres', label: 'Smart Centre Recommendation', icon: Compass },
  { to: '/dashboard/farmer/book', label: 'Book a Slot', icon: CalendarPlus },
  { to: '/dashboard/farmer/bookings', label: 'My Bookings', icon: ClipboardList },
];

export default function FarmerLayout() {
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
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10"><Leaf size={22} /></span>
            <div>
              <p className="font-bold leading-tight">KisanSetu</p>
              <p className="text-xs text-emerald-100">Farmer services</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-emerald-50 sm:inline">{user.name}</span>
            <button type="button" onClick={signOut}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm font-medium hover:bg-white/10">
              <LogOut size={17} /> <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 px-5 py-7 sm:px-8 lg:grid-cols-[245px_minmax(0,1fr)]">
        <nav aria-label="Farmer navigation"
          className="flex gap-2 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-2 shadow-sm lg:flex-col lg:self-start">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                isActive ? 'bg-emerald-50 text-forest' : 'text-muted hover:bg-stone-50 hover:text-forest'
              }`}>
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
        <section className="min-w-0"><Outlet /></section>
      </div>
    </main>
  );
}
