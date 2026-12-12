import DashboardLayout from '../components/DashboardLayout';
import { Link } from 'react-router-dom';

const stats = [
  { label: "Today's bookings", value: '0', icon: 'CalendarDays' },
  { label: 'Farmers waiting', value: '0', icon: 'Users' },
  { label: 'Centre status', value: 'Ready', icon: 'Tractor' },
];

export default function OperatorDashboard() {
  return (
    <DashboardLayout stats={stats}>
      <section className="mt-8 rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
        <h2 className="font-semibold text-forest">Assigned centre bookings</h2>
        <p className="mt-2 text-sm leading-6 text-emerald-950">View bookings for centres assigned to your operator account and update their status.</p>
        <Link to="/dashboard/operator/bookings" className="mt-4 inline-block rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-leaf">
          Open bookings
        </Link>
      </section>
    </DashboardLayout>
  );
}
