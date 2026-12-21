import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Lang, T } from '../types'
import nav from './en.json'
import text from './en-US.json'
void i18n.use(initReactI18next).init({
  lng: 'en-US',
  fallbackLng: 'en-US',
  ns: ['nav', 'copy'],
  defaultNS: 'nav',
  resources: { 'en-US': { nav, copy: text } },
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  initAsync: false,
})
// Use the English source string as a stable gettext-style message identifier.
export const translate =
  (_locale: Lang): T =>
  (message) =>
    i18n.t(message, { ns: 'copy', defaultValue: message })
export default i18n
