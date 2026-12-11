import DashboardLayout from '../components/DashboardLayout';

const stats = [
  { label: "Today's bookings", value: '0', icon: 'CalendarDays' },
  { label: 'Farmers waiting', value: '0', icon: 'Users' },
  { label: 'Centre status', value: 'Ready', icon: 'Tractor' },
];

export default function OperatorDashboard() {
  return (
    <DashboardLayout stats={stats}>
      <p className="mt-8 rounded-2xl border border-emerald-100 bg-emerald-50 p-5 text-sm leading-6 text-emerald-950">
        Your operator dashboard is ready. Booking and procurement tools will be added in a later phase.
      </p>
    </DashboardLayout>
  );
}
