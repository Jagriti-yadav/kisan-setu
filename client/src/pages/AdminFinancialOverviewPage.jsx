import { useEffect, useState } from 'react';
import api from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { translateApiMessage } from '../i18n/messages';
import { localizedName } from '../utils/localizedNames';

export default function AdminFinancialOverviewPage() {
  const { language, translate } = useLanguage();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/api/v1/procurement/payments/overview')
      .then(({ data: response }) => setData(response))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Could not load financial overview'));
  }, []);
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-leaf">{translate('Administration')}</p>
      <h1 className="mt-2 text-3xl font-semibold text-forest">{translate('Financial Overview')}</h1>
      {error && <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
        {translateApiMessage(error, language, translate('Could not load financial overview'))}
      </p>}
      {!data ? <p className="mt-5 text-sm text-muted">{translate('Loading financial overview…')}</p> : (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[['Total procurement quantity', `${data.totalProcurementQuantity || 0} ${translate('quintals')}`], ['Total payable', `₹${data.totalPayableAmount}`], ['Total paid (demo/manual)', `₹${data.totalPaidAmount}`], ['Total pending', `₹${data.totalPendingAmount}`]].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-stone-200 bg-white p-4"><p className="text-xs text-muted">{translate(label)}</p><p className="mt-2 text-xl font-semibold text-forest">{value}</p></div>
            ))}
          </div>
          <section className="mt-5 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="font-semibold text-forest">{translate('Centre-wise summary')}</h2>
            <table className="mt-4 w-full min-w-[700px] text-left text-sm">
              <thead className="border-b text-xs uppercase text-muted"><tr><th className="py-3">{translate('Centre')}</th><th>{translate('Quantity')}</th><th>{translate('Payable')}</th><th>{translate('Paid')}</th><th>{translate('Pending')}</th></tr></thead>
              <tbody>{data.centreSummary.map((row) => <tr key={row.centre._id} className="border-b"><td className="py-3">{localizedName(row.centre, language)}</td><td>{row.acceptedQuantity} q</td><td>₹{row.payableAmount}</td><td>₹{row.paidAmount}</td><td>₹{row.pendingAmount}</td></tr>)}</tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
