import { Leaf, Sprout } from 'lucide-react';
import LanguageSelector from './LanguageSelector';
import { useLanguage } from '../context/LanguageContext';

export default function AuthLayout({ title, subtitle, children }) {
  const { t } = useLanguage();
  const copy = t.auth;

  return (
    <main className="relative min-h-screen bg-gradient-to-br from-emerald-50 via-[#f7f8f2] to-amber-50 px-4 py-8 sm:px-8">
      <div className="absolute right-4 top-4 z-10 sm:right-8 sm:top-8">
        <LanguageSelector className="text-stone-600 sm:text-sm" />
      </div>
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl overflow-hidden rounded-[2rem] bg-white shadow-xl shadow-emerald-950/10 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-forest p-12 text-white lg:flex">
          <div className="absolute -right-20 -top-20 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -bottom-28 -left-20 h-96 w-96 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
              <Leaf size={26} />
            </span>
            <div>
              <p className="text-xl font-bold">KisanSetu</p>
              <p className="text-sm text-emerald-100">{copy.growingTogether}</p>
            </div>
          </div>
          <div className="relative max-w-md">
            <Sprout className="mb-6 text-emerald-200" size={40} />
            <h1 className="text-4xl font-semibold leading-tight">
              {copy.clearerPath}
            </h1>
            <p className="mt-5 text-base leading-7 text-emerald-100">
              {copy.onePlace}
            </p>
          </div>
          <p className="relative text-sm text-emerald-200">{copy.secureAccess}</p>
        </section>

        <section className="flex items-center justify-center p-6 sm:p-10 lg:p-14">
          <div className="w-full max-w-md">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-forest">
                <Leaf size={24} />
              </span>
              <span className="text-xl font-bold text-forest">KisanSetu</span>
            </div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-leaf">{copy.welcome}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted">{subtitle}</p>
            <div className="mt-8">{children}</div>
          </div>
        </section>
      </div>
    </main>
  );
}
