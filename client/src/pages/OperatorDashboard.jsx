import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ClipboardList, CreditCard, ListOrdered, RefreshCw, Scale, Users, Wheat } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';

const actions = [
  { label: "View today's bookings", detail: 'Find and update assigned-centre bookings.', to: '/dashboard/operator/bookings', icon: ClipboardList },
  { label: 'Manage queue', detail: 'Review waiting farmers and current processing.', to: '/dashboard/operator/queue', icon: ListOrdered },
  { label: 'Record weighment', detail: 'Open the weighment and quality workflow.', to: '/dashboard/operator/procurement', icon: Scale },
  { label: 'Perform quality assessment', detail: 'Assess an arrived booking after weighment.', to: '/dashboard/operator/procurement', icon: Wheat },
  { label: 'Record payment', detail: 'Record an explicitly manual/demo payment.', to: '/dashboard/operator/payments', icon: CreditCard },
];

export default function OperatorDashboard() {
  const { language, translate } = useLanguage();
  const [queues, setQueues] = useState(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    api.get('/api/v1/queue/operator')
      .then(({ data }) => {
        if (!Array.isArray(data.queues)) throw new Error('The queue service returned an unexpected response.');
        if (active) {
          setQueues(data.queues);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || requestError.message || 'Could not load today’s operator statistics.');
      });
    return () => { active = false; };
  }, [refresh]);

  const metrics = useMemo(() => {
    if (!queues) return null;
    return queues.flatMap((centre) => centre.queues).reduce((summary, queue) => ({
      bookings: summary.bookings + queue.totalBookings,
      waiting: summary.waiting + queue.waitingBookings.length,
      processing: summary.processing + queue.processingBookings.length,
      completed: summary.completed + queue.completedBookings.length,
    }), { bookings: 0, waiting: 0, processing: 0, completed: 0 });
  }, [queues]);

  const cards = [
    { title: "Today's Bookings", value: metrics?.bookings, note: 'Across assigned centres', icon: ClipboardList },
    { title: 'Farmers Waiting', value: metrics?.waiting, note: 'Marked arrived and in queue', icon: Users },
    { title: 'Currently Processing', value: metrics?.processing, note: 'Active procurement workflow', icon: Scale },
    { title: 'Completed Today', value: metrics?.completed, note: 'Procured today', icon: Wheat },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{translate('Operator dashboard')}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{translate('Centre overview')}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{translate('Today’s activity across procurement centres assigned to your operator account.')}</p>
        </div>
        <button type="button" onClick={() => setRefresh((current) => current + 1)}
          className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-forest shadow-sm hover:bg-stone-50">
          <RefreshCw size={16} /> {translate('Refresh')}
        </button>
      </div>

      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, translate('Could not load today’s operator statistics.'))}
      </p>}
      <section aria-label={translate("Today's procurement statistics")} className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ title, value, note, icon: Icon }) => (
          <article key={title} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-muted">{translate(title)}</p>
                <p className="mt-3 text-3xl font-semibold tracking-tight text-forest" aria-live="polite">
                  {metrics ? value : '—'}
                </p>
              </div>
              <span className="rounded-xl bg-emerald-50 p-3 text-leaf"><Icon size={20} /></span>
            </div>
            <p className="mt-3 text-xs text-muted">{translate(note)}</p>
          </article>
        ))}
      </section>

      {queues && queues.length === 0 && (
        <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {translate('No active procurement-centre assignment is available for this account.')}
        </p>
      )}

      <section className="mt-8">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-forest">{translate('Quick actions')}</h2>
            <p className="mt-1 text-sm text-muted">{translate('Jump directly to a common operator task.')}</p>
          </div>
          <Link to="/dashboard/operator/history" className="hidden items-center gap-1 text-sm font-semibold text-leaf hover:underline sm:inline-flex">
            {translate('Procurement history')} <ArrowRight size={16} />
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {actions.map(({ label, detail, to, icon: Icon }) => (
            <Link key={label} to={to}
              className="group flex min-h-32 items-start justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md">
              <div>
                <span className="inline-flex rounded-xl bg-emerald-50 p-2.5 text-leaf"><Icon size={19} /></span>
                <h3 className="mt-3 font-semibold text-forest">{translate(label)}</h3>
                <p className="mt-1 text-sm leading-5 text-muted">{translate(detail)}</p>
              </div>
              <ArrowRight size={18} className="mt-2 shrink-0 text-leaf transition group-hover:translate-x-1" />
            </Link>
          ))}
        </div>
      </section>
      <p className="mt-5 text-xs leading-5 text-muted">
        {translate('Counts are based on today’s booking and queue records from the existing operator queue service; they are not manually estimated.')}
      </p>
    </div>
  );
}
