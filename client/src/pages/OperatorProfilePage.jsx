import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';

export default function OperatorProfilePage() {
  const { user } = useAuth();
  const { translate } = useLanguage();
  const details = [
    ['Name', user.name],
    ['Phone', user.phone],
    ['Email', user.email || 'Not provided'],
    ['Role', 'Operator'],
  ];
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{translate('Operator account')}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{translate('My Profile')}</h1>
      <p className="mt-2 text-sm text-muted">{translate('Account details associated with your signed-in operator account.')}</p>
      <section className="mt-6 grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:grid-cols-2 sm:p-7">
        {details.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-canvas p-4">
            <p className="text-xs uppercase tracking-wide text-muted">{translate(label)}</p>
            <p className="mt-1 break-words font-medium text-forest">{label === 'Role' ? translate(value) : value}</p>
          </div>
        ))}
      </section>
      <p className="mt-4 text-xs leading-5 text-muted">
        {translate('Operator account details are managed by the system administrator. This page does not change account or centre assignments.')}
      </p>
    </div>
  );
}
