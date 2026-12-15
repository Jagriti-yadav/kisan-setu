import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { dashboardPath } from '../utils/auth';

export default function FarmerRegistrationPage() {
  const { registerFarmer } = useAuth();
  const { language, t } = useLanguage();
  const copy = t.auth;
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
      setError(translateApiMessage(requestError.response?.data?.message, language, copy.registerError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title={copy.registerTitle} subtitle={copy.registerSubtitle}>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm font-medium text-ink">
          {copy.fullName}
          <input name="name" required maxLength={120} autoComplete="name" value={form.name} onChange={update}
            className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
        </label>
        <label className="block text-sm font-medium text-ink">
          {copy.mobileNumber}
          <input name="phone" required type="tel" autoComplete="tel" value={form.phone} onChange={update}
            className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100"
            placeholder={copy.phonePlaceholder} />
        </label>
        <label className="block text-sm font-medium text-ink">
          {copy.email} <span className="font-normal text-muted">{copy.optional}</span>
          <input name="email" type="email" autoComplete="email" value={form.email} onChange={update}
            className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100" />
        </label>
        <label className="block text-sm font-medium text-ink">
          {copy.password}
          <input name="password" required type="password" minLength={8} maxLength={72} autoComplete="new-password"
            value={form.password} onChange={update}
            className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-leaf focus:ring-4 focus:ring-emerald-100"
            placeholder={copy.passwordPlaceholder} />
        </label>
        {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p> : null}
        <button disabled={loading}
          className="w-full rounded-xl bg-forest px-5 py-3.5 font-semibold text-white transition hover:bg-leaf disabled:cursor-wait disabled:opacity-70">
          {loading ? copy.creatingAccount : copy.createAccount}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {copy.alreadyRegistered} <Link className="font-semibold text-leaf hover:underline" to="/login">{copy.signIn}</Link>
      </p>
      <p className="mt-4 text-center text-xs text-muted">{copy.adminAccountsNote}</p>
    </AuthLayout>
  );
}
