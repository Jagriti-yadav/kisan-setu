import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { dashboardPath } from '../utils/auth';

function requestMessage(error) {
  return error.response?.data?.message ||
    (error.code === 'ROLE_MISMATCH' ? error.message : 'Unable to sign in. Please try again.');
}

export default function LoginPage() {
  const { login } = useAuth();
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
      setError(requestMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Sign in to your account" subtitle="Use your registered phone number or email address.">
      {location.state?.notice ? (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          {location.state.notice}
        </p>
      ) : null}
      <form className="space-y-5" onSubmit={submit}>
        <label className="block text-sm font-medium text-ink">
          Sign in as
          <select
            value={selectedRole}
            onChange={(event) => setSelectedRole(event.target.value)}
            className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none transition focus:border-leaf focus:ring-4 focus:ring-emerald-100"
          >
            <option value="farmer">Farmer</option>
            <option value="operator">Operator</option>
            <option value="super_admin">Admin</option>
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          Phone or email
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
          Password
          <input
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none transition focus:border-leaf focus:ring-4 focus:ring-emerald-100"
            placeholder="Enter your password"
          />
        </label>
        {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p> : null}
        <button
          disabled={loading}
          className="w-full rounded-xl bg-forest px-5 py-3.5 font-semibold text-white transition hover:bg-leaf disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        New to KisanSetu?{' '}
        <Link className="font-semibold text-leaf hover:underline" to="/register">
          Create a farmer account
        </Link>
      </p>
    </AuthLayout>
  );
}
