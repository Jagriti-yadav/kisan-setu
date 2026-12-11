import { useEffect, useState } from 'react';
import DashboardLayout from '../components/DashboardLayout';
import api from '../services/api';

const stats = [
  { label: 'Upcoming visits', value: '0', icon: 'CalendarDays' },
  { label: 'Deliveries completed', value: '0', icon: 'Leaf' },
  { label: 'Profile status', value: 'In progress', icon: 'ShieldCheck' },
];

function messageFrom(error) {
  return error.response?.data?.message || 'Could not load your profile. Please try again.';
}

export default function FarmerDashboard() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ fatherOrSpouseName: '', village: '', district: '', state: '', pinCode: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/api/v1/farmer/profile')
      .then(({ data }) => {
        if (!active) return;
        setProfile(data.profile);
        setForm({
          fatherOrSpouseName: data.profile.personal?.fatherOrSpouseName || '',
          village: data.profile.address?.village || '',
          district: data.profile.address?.district || '',
          state: data.profile.address?.state || '',
          pinCode: data.profile.address?.pinCode || '',
        });
      })
      .catch((requestError) => {
        if (active) setError(messageFrom(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  function change(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const { data } = await api.patch('/api/v1/farmer/profile', {
        personal: {
          ...profile.personal,
          fatherOrSpouseName: form.fatherOrSpouseName,
        },
        address: {
          ...profile.address,
          village: form.village,
          district: form.district,
          state: form.state,
          pinCode: form.pinCode,
        },
      });
      setProfile(data.profile);
      setSuccess('Your profile has been saved.');
    } catch (requestError) {
      setError(messageFrom(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardLayout stats={stats}>
      <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5">
          <h2 className="text-xl font-semibold text-forest">Farmer profile</h2>
          <p className="mt-1 text-sm text-muted">Add a few details to complete your profile.</p>
        </div>
        {loading ? <p className="text-sm text-muted" role="status">Loading your profile…</p> : (
          <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
            {[
              ['fatherOrSpouseName', 'Father or spouse name'],
              ['village', 'Village'],
              ['district', 'District'],
              ['state', 'State'],
              ['pinCode', 'PIN code'],
            ].map(([name, label]) => (
              <label key={name} className="text-sm font-medium text-ink">
                {label}
                <input name={name} value={form[name]} onChange={change}
                  maxLength={name === 'pinCode' ? 6 : 120}
                  className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
              </label>
            ))}
            {error ? <p className="sm:col-span-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p> : null}
            {success ? <p className="sm:col-span-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{success}</p> : null}
            <div className="sm:col-span-2">
              <button disabled={saving}
                className="rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-70">
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        )}
      </section>
    </DashboardLayout>
  );
}
