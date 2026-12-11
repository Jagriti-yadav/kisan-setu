import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { dashboardPath } from '../utils/auth';

function requestMessage(error) {
  return error.response?.data?.message || 'Unable to create your account. Please try again.';
}

export default function FarmerRegistrationPage() {
  const { registerFarmer } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await registerFarmer({ ...form, email: form.email || undefined });
      navigate(dashboardPath(user.role), { replace: true });
    } catch (requestError) {
      setError(requestMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Create a farmer account" subtitle="Join KisanSetu with your name and mobile number.">
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm font-medium text-ink">
          Full name
          <input name="name" required maxLength={120} autoComplete="name" value={form.name} onChange={update}
            className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
        </label>
        <label className="block text-sm font-medium text-ink">
          Mobile number
          <input name="phone" required type="tel" autoComplete="tel" value={form.phone} onChange={update}
            className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100"
            placeholder="10-digit Indian mobile number" />
        </label>
        <label className="block text-sm font-medium text-ink">
          Email <span className="font-normal text-muted">(optional)</span>
          <input name="email" type="email" autoComplete="email" value={form.email} onChange={update}
            className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
        </label>
        <label className="block text-sm font-medium text-ink">
          Password
          <input name="password" required type="password" minLength={8} maxLength={72} autoComplete="new-password"
            value={form.password} onChange={update}
            className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100"
            placeholder="At least 8 characters" />
        </label>
        {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p> : null}
        <button disabled={loading}
          className="w-full rounded-xl bg-forest px-5 py-3.5 font-semibold text-white transition hover:bg-leaf disabled:cursor-wait disabled:opacity-70">
          {loading ? 'Creating account…' : 'Create farmer account'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Already registered? <Link className="font-semibold text-leaf hover:underline" to="/login">Sign in</Link>
      </p>
      <p className="mt-4 text-center text-xs text-muted">Operator and super admin accounts are created by an administrator.</p>
    </AuthLayout>
  );
}
