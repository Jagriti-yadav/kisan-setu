import { Database, Leaf, Server } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { fetchHealth } from '../services/api';

function StatusCard({ icon, label, value, detail }) {
  return (
    <article className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-forest">
        {icon}
      </div>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold text-ink">{value}</p>
      {detail ? <p className="mt-1 text-sm text-leaf">{detail}</p> : null}
    </article>
  );
}

export default function PhaseZeroPage() {
  const { language, setLanguage, t } = useLanguage();
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onCheck() {
    setLoading(true);
    setError('');
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch (requestError) {
      setHealth(null);
      setError(requestError?.message || t.unreachable);
    } finally {
      setLoading(false);
    }
  }

  const apiValue = loading ? t.checking : health ? t.reachable : error ? t.unreachable : t.waiting;
  const databaseValue = health?.database?.name || '—';
  const replicaValue = health?.database?.replicaSet || '—';
  const replicaDetail = health
    ? health.database.writablePrimary
      ? t.primary
      : t.notPrimary
    : '';

  return (
    <div className="min-h-screen">
      <header className="border-b border-emerald-900/10 bg-forest text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
              <Leaf aria-hidden="true" size={22} />
            </span>
            <div>
              <p className="text-lg font-semibold leading-tight">{t.brand}</p>
              <p className="text-sm text-emerald-100">{t.tagline}</p>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span>{t.language}</span>
            <select
              className="rounded-lg bg-white px-3 py-2 text-ink"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="en">{t.english}</option>
              <option value="hi">{t.hindi}</option>
            </select>
          </label>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <p className="mb-3 inline-flex rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-900">
          {t.phase}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-forest sm:text-4xl">{t.title}</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-muted">{t.body}</p>

        <button
          type="button"
          onClick={onCheck}
          disabled={loading}
          className="mt-6 rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-leaf disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? t.checking : t.check}
        </button>

        {error ? (
          <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            {error}
          </p>
        ) : null}

        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          {loading ? (
            <>
              <div className="h-36 animate-pulse rounded-2xl bg-white" />
              <div className="h-36 animate-pulse rounded-2xl bg-white" />
              <div className="h-36 animate-pulse rounded-2xl bg-white" />
            </>
          ) : (
            <>
              <StatusCard icon={<Server size={20} />} label={t.api} value={apiValue} />
              <StatusCard icon={<Database size={20} />} label={t.database} value={databaseValue} />
              <StatusCard
                icon={<Leaf size={20} />}
                label={t.replicaSet}
                value={replicaValue}
                detail={replicaDetail}
              />
            </>
          )}
        </section>

        <p className="mt-6 text-sm text-muted">
          {t.serverTime}: {health?.timeUtc || '—'}
        </p>
      </main>
    </div>
  );
}

export function NotFoundPage() {
  const { t } = useLanguage();
  return (
    <main className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-2xl font-semibold text-forest">{t.notFound}</h1>
      <Link className="mt-4 inline-block text-leaf underline" to="/">
        {t.backHome}
      </Link>
    </main>
  );
}
