import { useLanguage } from '../context/LanguageContext';

export default function LanguageSelector({ className = 'text-emerald-50 sm:text-sm' }) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <label className={`flex items-center gap-2 text-xs ${className}`}>
      <span className="sr-only">{t.language}</span>
      <select
        aria-label={t.language}
        className="rounded-lg bg-white px-2 py-1.5 text-ink"
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
      >
        <option value="en">{t.english}</option>
        <option value="hi">{t.hindi}</option>
      </select>
    </label>
  );
}
