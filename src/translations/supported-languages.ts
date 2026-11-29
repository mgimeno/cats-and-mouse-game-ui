export const supportedLanguages = ['en', 'es', 'de', 'fr', 'it', 'pt'] as const;

export type SupportedLanguage = (typeof supportedLanguages)[number];

export interface LanguageOption {
  readonly code: SupportedLanguage;
  readonly name: string;
}

export const languageOptions: readonly LanguageOption[] = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'it', name: 'Italiano' },
  { code: 'pt', name: 'Português' }
];

export const localeByLanguage: Record<SupportedLanguage, string> = {
  en: 'en_GB',
  es: 'es_ES',
  de: 'de_DE',
  fr: 'fr_FR',
  it: 'it_IT',
  pt: 'pt_PT'
};

export function getSupportedLanguage(language: string | null | undefined): SupportedLanguage | null {
  const languageCode = language?.toLowerCase().split('-')[0];
  return supportedLanguages.find(supportedLanguage => supportedLanguage === languageCode) ?? null;
}
