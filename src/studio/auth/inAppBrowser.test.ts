import { describe, expect, it } from 'vitest';
import { chromeIntentUrl, detectInAppBrowser, isAndroid } from './inAppBrowser';

const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const INSTAGRAM = 'Mozilla/5.0 (Linux; Android 13; SM-A546E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 330.0.0.40.101 Android';
const FACEBOOK = 'Mozilla/5.0 (Linux; Android 12; moto g) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/470.0.0.40.109;]';
const TIKTOK = 'Mozilla/5.0 (Linux; Android 13; SM-S911B; wv) AppleWebKit/537.36 Version/4.0 Chrome/129.0 Mobile Safari/537.36 BytedanceWebview/d8a21c6';

describe('in-app browser detection', () => {
  it('lets a normal Android Chrome through', () => {
    expect(detectInAppBrowser(ANDROID_CHROME)).toBeNull();
    expect(isAndroid(ANDROID_CHROME)).toBe(true);
  });
  it('recognises the social apps that block Google login', () => {
    expect(detectInAppBrowser(INSTAGRAM)).toBe('Instagram');
    expect(detectInAppBrowser(FACEBOOK)).toBe('Facebook');
    expect(detectInAppBrowser(TIKTOK)).toBe('TikTok');
  });
  it('does not flag desktop browsers', () => {
    expect(detectInAppBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36')).toBeNull();
    expect(isAndroid('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe(false);
  });
  it('builds a Chrome intent with the page as fallback', () => {
    const url = chromeIntentUrl('https://crieseuvideo.com/estudio?x=1');
    expect(url).toBe('intent://crieseuvideo.com/estudio?x=1#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fcrieseuvideo.com%2Festudio%3Fx%3D1;end');
  });
  it('refuses non-web addresses', () => {
    expect(chromeIntentUrl('javascript:alert(1)')).toBeNull();
    expect(chromeIntentUrl('not a url')).toBeNull();
  });
});
