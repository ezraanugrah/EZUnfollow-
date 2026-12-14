import { expect, type Page, type Request, test } from '@playwright/test';
import { accountList, id, importFiles, openEmptyApp, openNav, ROUTES, startsWith, ZIP_B } from './helpers';

/** Jenis permintaan yang bisa membawa data keluar dari halaman. */
const DATA_CHANNELS = new Set(['xhr', 'fetch', 'websocket', 'eventsource', 'ping', 'beacon']);

test('tidak ada permintaan jaringan ke pihak lain, dan tidak ada data yang dikirim', async ({ page, context, baseURL }) => {
  const requests: Request[] = [];
  context.on('request', (request) => requests.push(request));

  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  await openNav(page, id.nav.notFollowingBack);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: `${id.lists.exportList}: CSV` }).click(),
  ]);
  expect(download.url()).toMatch(/^blob:/);

  const origin = new URL(baseURL as string).origin;
  const external = requests.filter((request) => {
    const url = request.url();
    return !url.startsWith(origin) && !url.startsWith('blob:') && !url.startsWith('data:');
  });
  expect(external.map((request) => request.url())).toEqual([]);
  expect(requests.filter((request) => DATA_CHANNELS.has(request.resourceType())).map((request) => request.url())).toEqual([]);
  expect(requests.filter((request) => request.method() !== 'GET').map((request) => request.url())).toEqual([]);
});

test('build produksi memblokir koneksi keluar lewat CSP', async ({ page }) => {
  await openEmptyApp(page);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("connect-src 'none'");
  expect(csp).toContain("script-src 'self'");
  expect(csp).toContain("form-action 'none'");
  expect(csp).not.toContain('unsafe-eval');

  // Host `.invalid` tidak pernah bisa dijangkau, jadi tes ini pun tidak mengirim apa-apa ke luar;
  // yang dibuktikan adalah bahwa CSP-lah yang menolak setiap percobaan (lewat event pelanggaran).
  const { outcomes, violations } = await page.evaluate(async () => {
    const violations: string[] = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      violations.push(`${event.effectiveDirective} ${event.blockedURI}`);
    });
    const attempt = async (run: () => Promise<unknown> | unknown) => {
      try {
        await run();
        return 'allowed';
      } catch {
        return 'blocked';
      }
    };
    const outcomes = {
      sameOriginFetch: await attempt(() => fetch('/favicon.svg')),
      externalFetch: await attempt(() => fetch('https://collector.invalid/fetch', { method: 'POST', body: 'x' })),
      webSocket: await attempt(
        () =>
          new Promise((resolve, reject) => {
            const socket = new WebSocket('wss://collector.invalid/socket');
            socket.onopen = resolve;
            socket.onerror = reject;
          }),
      ),
    };
    navigator.sendBeacon('https://collector.invalid/beacon', 'x');
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { outcomes, violations };
  });

  expect(outcomes).toEqual({ sameOriginFetch: 'blocked', externalFetch: 'blocked', webSocket: 'blocked' });
  const blocked = violations.filter((entry) => entry.startsWith('connect-src '));
  expect(blocked.some((entry) => entry.includes('/favicon.svg'))).toBe(true);
  expect(blocked.some((entry) => entry.includes('collector.invalid/fetch'))).toBe(true);
  expect(blocked.some((entry) => entry.includes('collector.invalid/beacon'))).toBe(true);
  expect(blocked.some((entry) => entry.includes('collector.invalid') && entry.includes('socket'))).toBe(true);
});

test('tidak ada cookie, pelacak, maupun kolom password; penyimpanan hanya di perangkat', async ({ page, context }) => {
  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);

  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await expect(page.locator('form')).toHaveCount(0);
    // Tidak ada skrip, gambar, font, atau bingkai dari domain lain (termasuk foto profil).
    const foreign = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('script[src], img[src], iframe[src], link[href]'))
        .map((node) => node.getAttribute('src') ?? node.getAttribute('href') ?? '')
        .filter((url) => /^(https?:)?\/\//.test(url) && !url.startsWith(window.location.origin)),
    );
    expect(foreign, route).toEqual([]);
  }

  expect(await context.cookies()).toEqual([]);
  const storage = await page.evaluate(() => ({
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
  }));
  expect(storage.local.every((key) => key === 'ezunfollow.lang')).toBe(true);
  expect(storage.session).toEqual([]);
});

/** Halaman resmi Instagram tempat pengguna meminta ekspor datanya sendiri. */
const ACCOUNTS_CENTER = 'https://accountscenter.instagram.com/info_and_permissions/';
const PROFILE_URL = /^https:\/\/www\.instagram\.com\/[a-z0-9._]+\/$/;

const externalLinks = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))
      .filter((anchor) => anchor.origin !== window.location.origin && !anchor.href.startsWith('blob:'))
      .map((anchor) => ({ href: anchor.href, target: anchor.target, rel: anchor.rel })),
  );

test('tautan keluar hanya ke Instagram resmi (profil dan Accounts Center), dibuka aman di tab baru', async ({ page }) => {
  await openEmptyApp(page);

  // Import Data sebelum ada data: satu-satunya tautan keluar adalah Accounts Center resmi.
  await page.goto('/import');
  const step = page.getByRole('region', { name: id.importPage.connectTitle });
  await expect(step.getByRole('link', { name: startsWith(id.importPage.connectAction) })).toBeVisible();
  expect((await externalLinks(page)).map((link) => link.href)).toEqual([ACCOUNTS_CENTER]);

  await importFiles(page, [ZIP_B]);
  await openNav(page, id.nav.notFollowingBack);
  await expect(accountList(page).getByRole('listitem').first()).toBeVisible();
  expect((await externalLinks(page)).length).toBeGreaterThan(0);

  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const link of await externalLinks(page)) {
      expect(link.href === ACCOUNTS_CENTER || PROFILE_URL.test(link.href), `${route}: ${link.href}`).toBe(true);
      expect(link.target, link.href).toBe('_blank');
      expect(link.rel, link.href).toContain('noopener');
      expect(link.rel, link.href).toContain('noreferrer');
    }
  }
});

test('membuka Accounts Center: tab terpisah tanpa opener dan tanpa referrer, tanpa data yang ikut terkirim', async ({
  page,
  context,
}) => {
  // Instagram tidak sungguh dihubungi: permintaan dicatat lalu dijawab halaman tiruan.
  const seen: Array<{ url: string; method: string; referer: string | undefined; body: string | null }> = [];
  await context.route('https://accountscenter.instagram.com/**', async (route) => {
    const request = route.request();
    seen.push({
      url: request.url(),
      method: request.method(),
      referer: request.headers().referer,
      body: request.postData(),
    });
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' });
  });

  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);
  await page.goto('/import');
  const link = page
    .getByRole('region', { name: id.importPage.connectTitle })
    .getByRole('link', { name: startsWith(id.importPage.connectAction) });
  const [popup] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await popup.waitForLoadState();
  expect(popup.url()).toBe(ACCOUNTS_CENTER);
  expect(await popup.evaluate(() => window.opener)).toBeNull();
  await popup.close();

  // Alamatnya polos: tidak ada username, token, atau parameter apa pun yang dititipkan.
  expect(seen).toEqual([{ url: ACCOUNTS_CENTER, method: 'GET', referer: undefined, body: null }]);
});

test('halaman menyatakan batasannya: tidak berafiliasi dan tidak ada tindakan otomatis', async ({ page }) => {
  await openEmptyApp(page);
  await expect(page.getByText(id.app.notAffiliated).first()).toBeVisible();
  await expect(page.getByText(id.common.manualNote).first()).toBeVisible();
  await openNav(page, id.nav.settings);
  await expect(page.getByRole('heading', { name: id.settings.privacyTitle })).toBeVisible();
  await expect(page.getByRole('heading', { name: id.settings.disclaimerTitle })).toBeVisible();
  await expect(page.getByText(id.settings.privacyItems[5] as string)).toBeVisible();
});
