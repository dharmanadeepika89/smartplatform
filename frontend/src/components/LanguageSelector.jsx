import { Globe } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function LanguageSelector({ compact = false }) {
  const { lang, setLang, languages } = useLanguage();
  return (
    <div className="lang-select-wrap" title="Switch language anytime">
      <Globe size={15} color="#23364D" />
      <select
        className="lang-select"
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        aria-label="Select display language"
      >
        {languages.map((l) => (
          <option key={l.code} value={l.code}>
            {compact ? l.native_name : `${l.native_name} (${l.name})`}
          </option>
        ))}
      </select>
    </div>
  );
}
