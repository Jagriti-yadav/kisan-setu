import { useEffect, useState } from 'react';
import api from '../services/api';
import { decimalString, formatBookingDate } from '../utils/bookings';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedName } from '../utils/localizedNames';

export default function OperatorProcurementHistoryPage() {
  const { language, t, translate } = useLanguage();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      try {
        const { data } = await api.get('/api/v1/bookings', { params: { status: 'procured' } });
        const details = await Promise.all(data.bookings.map(async (booking) => {
          const journey = await api.get(`/api/v1/procurement/journey/${booking._id}`);
          return journey.data;
        }));
        if (active) setRecords(details);
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Could not load procurement history.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadHistory();
    return () => { active = false; };
  }, []);

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{translate('Assigned centres')}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-forest">{translate('Procurement History')}</h1>
      <p className="mt-2 text-sm text-muted">{translate('Completed procurement for bookings at your assigned centres.')}</p>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, translate('Could not load procurement history.'))}
      </p>}
      <section className="mt-6 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        {loading ? <p className="p-5 text-sm text-muted" role="status">{translate('Loading completed bookings…')}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-muted">
                <tr>{['Farmer', 'Token', 'Crop', 'Accepted quantity', 'Procurement amount', 'Payment status', 'Procurement date'].map((head) => (
                  <th key={head} className="px-4 py-3">{translate(head)}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {records.map(({ booking, quality, payment }) => (
                  <tr key={booking._id}>
                    <td className="px-4 py-4">{booking.farmer?.name || '—'}</td>
                    <td className="px-4 py-4 font-semibold text-forest">{booking.token}</td>
                    <td className="px-4 py-4">{localizedName(booking.crop, language) || '—'}</td>
                    <td className="px-4 py-4">{quality ? `${decimalString(quality.acceptedQuantity)} q` : '—'}</td>
                    <td className="px-4 py-4">{payment ? `₹${decimalString(payment.netPayableAmount)}` : '—'}</td>
                    <td className="px-4 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${payment?.status === 'paid' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                        {payment
                          ? payment.status === 'paid' ? t.uiText.operator.statuses.paid
                            : payment.status === 'processing' ? t.uiText.operator.statuses.processing
                              : t.uiText.operator.statuses.pending
                          : translate('No payment record')}
                      </span>
                    </td>
                    <td className="px-4 py-4">{formatBookingDate(booking.procurementDate, language === 'hi' ? 'hi-IN' : 'en-IN')}</td>
                  </tr>
                ))}
                {!records.length && <tr><td colSpan="7" className="px-4 py-10 text-center text-muted">{translate('No completed procurements are available for your assigned centres.')}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
