import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { dashboardPath } from '../utils/auth';

export default function LoginPage() {
  const { login } = useAuth();
  const { language, t } = useLanguage();
  const copy = t.auth;
  const navigate = useNavigate();
  const location = useLocation();
  const [selectedRole, setSelectedRole] = useState('farmer');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(identifier, password, selectedRole);
      const returnTo = location.state?.from?.pathname;
      navigate(returnTo || dashboardPath(user.role), { replace: true });
    } catch (requestError) {
      const message = requestError.response?.data?.message ||
        (requestError.code === 'ROLE_MISMATCH' ? requestError.message : null);
      setError(translateApiMessage(message, language, copy.signInError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title={copy.signInTitle} subtitle={copy.signInSubtitle}>
      {location.state?.notice ? (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          {translateApiMessage(location.state.notice, language, location.state.notice)}
        </p>
      ) : null}
      <form className="space-y-5" onSubmit={submit}>
        <label className="block text-sm font-medium text-ink">
          {copy.signInAs}
          <select
            value={selectedRole}
            onChange={(event) => setSelectedRole(event.target.value)}
            className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none transition focus:border-leaf focus:ring-4 focus:ring-emerald-100"
          >
            <option value="farmer">{copy.farmer}</option>
            <option value="operator">{copy.operator}</option>
            <option value="super_admin">{copy.admin}</option>
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          {copy.phoneOrEmail}
          <input
            required
            autoComplete="username"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none transition focus:border-leaf focus:ring-4 focus:ring-emerald-100"
            placeholder="e.g. 9876543210"
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          {copy.password}
          <input
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none transition focus:border-leaf focus:ring-4 focus:ring-emerald-100"
            placeholder={copy.enterPassword}
          />
        </label>
        {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p> : null}
        <button
          disabled={loading}
          className="w-full rounded-xl bg-forest px-5 py-3.5 font-semibold text-white transition hover:bg-leaf disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? copy.signingIn : copy.signIn}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {copy.newToKisanSetu}{' '}
        <Link className="font-semibold text-leaf hover:underline" to="/register">
          {copy.createFarmerAccount}
        </Link>
      </p>
    </AuthLayout>
  );
}
