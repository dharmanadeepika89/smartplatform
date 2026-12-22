import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { UI_TRANSLATIONS } from '../i18n/translations';

const LANG_KEY = 'oh_selected_lang';
const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem(LANG_KEY) || 'en');
  const [languages, setLanguages] = useState([
    { code: 'en', name: 'English', native_name: 'English', enabled: true },
    { code: 'te', name: 'Telugu', native_name: 'తెలుగు', enabled: true },
    { code: 'hi', name: 'Hindi', native_name: 'हिन्दी', enabled: true },
    { code: 'ta', name: 'Tamil', native_name: 'தமிழ்', enabled: true },
    { code: 'kn', name: 'Kannada', native_name: 'ಕನ್ನಡ', enabled: true },
  ]);
  const [translationEngine, setTranslationEngine] = useState(null);

  const refreshLanguages = useCallback(async () => {
    try {
      const res = await api.getLanguages();
      if (res.languages?.length) setLanguages(res.languages);
      setTranslationEngine(res.translation_engine || null);
    } catch {
      // keep defaults
    }
  }, []);

  useEffect(() => {
    refreshLanguages();
  }, [refreshLanguages]);

  const setLang = useCallback((code) => {
    const clean = (code || 'en').toLowerCase();
    setLangState(clean);
    localStorage.setItem(LANG_KEY, clean);
  }, []);

  const t = useCallback((key) => {
    const dict = UI_TRANSLATIONS[lang] || UI_TRANSLATIONS.en;
    return dict[key] || UI_TRANSLATIONS.en[key] || key;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, languages, refreshLanguages, translationEngine, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
