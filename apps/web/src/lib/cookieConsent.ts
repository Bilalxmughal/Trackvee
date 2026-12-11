export const COOKIE_CONSENT_KEY = 'tv_cookie_consent';
export const COOKIE_CONSENT_EVENT = 'trackvee:cookie-consent-change';

export function readOptionalAnalyticsConsent() {
  try {
    return window.localStorage.getItem(COOKIE_CONSENT_KEY) === 'accepted';
  } catch {
    return false;
  }
}

export function announceCookieConsentChange() {
  window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
}
