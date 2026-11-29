/** Google refuses OAuth inside embedded webviews (error 403 disallowed_useragent).
 * Visitors from Instagram, TikTok or Facebook links land in exactly those, so
 * the login screen detects them and sends the person to a real browser. */
const APPS: [string, RegExp][] = [
  ['Instagram', /Instagram/i],
  ['Facebook', /FBAN|FBAV|FB_IAB|FBIOS/i],
  ['TikTok', /musical_ly|BytedanceWebview|TikTok|trill_/i],
  ['Messenger', /Messenger/i],
  ['Snapchat', /Snapchat/i],
  ['LinkedIn', /LinkedInApp/i],
  ['Line', /\bLine\//i],
  ['Kwai', /Kwai/i],
];

export function detectInAppBrowser(ua: string): string | null {
  for (const [name, re] of APPS) if (re.test(ua)) return name;
  return null;
}

export function isAndroid(ua: string): boolean { return /Android/i.test(ua); }

/** Android intent that opens the same page in Chrome (falls back to the URL). */
export function chromeIntentUrl(href: string): string | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const fallback = encodeURIComponent(u.href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.slice(0, -1)};package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
}
