import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { decimalString } from '../utils/bookings';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedName } from '../utils/localizedNames';

export default function PaymentHistoryPage() {
  const { language, t } = useLanguage();
  const copy = t.farmer.payments;
  const copyRef = useRef({ language, copy });
  useEffect(() => { copyRef.current = { language, copy }; }, [language, copy]);
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/api/v1/procurement/payments/mine')
      .then(({ data }) => setPayments(data.payments))
      .catch((requestError) => setError(translateApiMessage(
        requestError.response?.data?.message,
        copyRef.current.language,
        copyRef.current.copy.loadError,
      )))
      .finally(() => setLoading(false));
  }, []);
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{t.farmer.farmerServices}</p>
      <h1 className="mt-2 text-3xl font-semibold text-forest">{copy.title}</h1>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
        {translateApiMessage(error, language, copy.loadError)}
      </p>}
      {loading ? <p className="mt-5 text-sm text-muted">{copy.loading}</p> : (
        <div className="mt-6 grid gap-4">
          {payments.map((row) => (
            <article key={row.booking._id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap justify-between gap-3">
                <div><h2 className="font-semibold text-forest">{localizedName(row.booking.crop, language)}</h2><p className="text-sm text-muted">{localizedName(row.booking.centre, language)} · {row.booking.token}</p></div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">{row.paymentStatus === 'paid' ? copy.paymentCompleted : row.paymentStatus === 'processing' ? copy.partiallyPaid : copy.paymentPending}</span>
              </div>
              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <Detail label={copy.acceptedQuantity} value={`${decimalString(row.acceptedQuantity)} ${copy.quintals}`} />
                <Detail label={copy.applicableRate} value={`₹${decimalString(row.applicableRate)} ${copy.perQuintal}`} />
                <Detail label={copy.grossAmount} value={`₹${decimalString(row.grossAmount)}`} />
                <Detail label={copy.deductions} value={`₹${decimalString(row.deductions)}`} />
                <Detail label={copy.netPayable} value={`₹${decimalString(row.netPayableAmount)}`} />
                <Detail label={copy.amountPaid} value={`₹${decimalString(row.amountPaid)}`} />
                <Detail label={copy.remaining} value={`₹${decimalString(row.remainingAmount)}`} />
              </div>
              <h3 className="mt-5 font-semibold text-forest">{copy.transactions}</h3>
              <div className="mt-2 space-y-2">
                {(row.transactions || []).map((transaction, index) => (
                  <p key={`${transaction.referenceNumber}-${index}`} className="rounded-lg bg-stone-50 px-3 py-2 text-sm">
                    ₹{decimalString(transaction.amount)} · {copy.reference} {transaction.referenceNumber} · {new Date(transaction.paymentDate).toLocaleDateString(locale)} · {copy.manualRecord}
                  </p>
                ))}
                {!row.transactions?.length && <p className="text-sm text-muted">{copy.noTransactions}</p>}
              </div>
            </article>
          ))}
          {!payments.length && <p className="rounded-xl border border-stone-200 bg-white p-5 text-sm text-muted">{copy.noPayments}</p>}
        </div>
      )}
    </div>
  );
}
function Detail({ label, value }) { return <div className="rounded-lg bg-canvas p-3"><p className="text-xs text-muted">{label}</p><p className="mt-1 font-medium text-forest">{value}</p></div>; }
