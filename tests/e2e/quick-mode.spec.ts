import { expect, test } from '@playwright/test';
import {
  expectNoHorizontalOverflow,
  fill,
  id,
  importFiles,
  manifest,
  openEmptyApp,
  openNav,
  startsWith,
  ZIP_B,
} from './helpers';

const profileOf = (username: string) => `https://www.instagram.com/${username}/`;

test('mode unfollow cepat: semua masuk antrean, profil dibuka di tab terisolasi, pengguna yang menandai', async ({
  page,
  context,
}) => {
  // Instagram tidak pernah sungguh dihubungi: setiap permintaan dijawab halaman tiruan dan dicatat.
  const instagram: Array<{ url: string; method: string; type: string; referer: string | undefined }> = [];
  await context.route('https://www.instagram.com/**', async (route) => {
    const request = route.request();
    instagram.push({
      url: request.url(),
      method: request.method(),
      type: request.resourceType(),
      referer: request.headers().referer,
    });
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' });
  });

  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);
  const total = manifest.exportB.notFollowingBack.length;

  await openNav(page, id.nav.notFollowingBack);
  await page.getByRole('main').getByRole('link', { name: id.quick.entry }).click();
  await expect(page.getByRole('heading', { level: 1, name: id.quick.title })).toBeVisible();
  await expect(page).toHaveURL(/\/cleanup\/quick$/);
  await expect(page.getByText(id.quick.noConfirmNote)).toBeVisible();

  await page.getByRole('button', { name: fill(id.quick.startAll, { count: total }) }).click();
  const card = page.getByRole('region', { name: id.quick.currentLabel });
  const heading = card.getByRole('heading');
  await expect(heading).toBeFocused();
  const first = ((await heading.textContent()) ?? '').slice(1);
  expect(manifest.exportB.notFollowingBack).toContain(first);
  const upNext = (await card.getByText(startsWith(fill(id.quick.upNext, { username: '' }))).textContent()) ?? '';
  const second = upNext.split('@')[1] as string;
  expect(manifest.exportB.notFollowingBack).toContain(second);
  await expect(page.getByText(fill(id.quick.progress, { done: 0, left: total }))).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // Memulai sesi tidak membuka apa pun, dan "Sudah di-unfollow" masih terkunci.
  expect(instagram).toEqual([]);
  expect(context.pages()).toHaveLength(1);
  const mark = card.getByRole('button', { name: startsWith(id.quick.markUnfollowed) });
  await expect(mark).toBeDisabled();

  // Pengguna membuka profil: tab baru tanpa opener dan tanpa referrer.
  const [firstProfile] = await Promise.all([context.waitForEvent('page'), card.getByRole('link').click()]);
  await firstProfile.waitForLoadState();
  expect(firstProfile.url()).toBe(profileOf(first));
  expect(await firstProfile.evaluate(() => window.opener)).toBeNull();
  await firstProfile.close();
  await expect(mark).toBeEnabled();

  // Menandai mencatat akun ini dan langsung membuka profil akun berikutnya.
  const [secondProfile] = await Promise.all([context.waitForEvent('page'), mark.click()]);
  await secondProfile.waitForLoadState();
  expect(secondProfile.url()).toBe(profileOf(second));
  expect(await secondProfile.evaluate(() => window.opener)).toBeNull();
  await secondProfile.close();
  await expect(page.getByText(fill(id.cleanup.toastUnfollowed, { username: first }))).toBeVisible();
  await expect(heading).toHaveText(`@${second}`);
  await expect(page.getByText(fill(id.quick.progress, { done: 1, left: total - 1 }))).toBeVisible();

  // Dengan buka-otomatis dimatikan, melewati akun tidak membuka tab apa pun
  // dan akun berikutnya kembali terkunci sampai profilnya dibuka.
  await page.getByRole('checkbox', { name: id.quick.autoOpen }).uncheck();
  await card.getByRole('button', { name: `${id.quick.skip}: @${second}` }).click();
  await expect(page.getByText(fill(id.quick.toastSkipped, { username: second }))).toBeVisible();
  await expect(heading).not.toHaveText(`@${second}`);
  await expect(mark).toBeDisabled();
  expect(context.pages()).toHaveLength(1);

  // Hanya dua navigasi biasa ke profil, tanpa referrer; tidak ada permintaan data ke Instagram.
  expect(instagram).toEqual([
    { url: profileOf(first), method: 'GET', type: 'document', referer: undefined },
    { url: profileOf(second), method: 'GET', type: 'document', referer: undefined },
  ]);

  // Antrean tersimpan di perangkat: setelah muat ulang, sisanya masih ada.
  await page.reload();
  await expect(page.getByRole('button', { name: fill(id.quick.startQueue, { count: total - 1 }) })).toBeVisible();

  // Riwayat cleanup memuat akun yang ditandai, menunggu verifikasi impor berikutnya.
  await page.getByRole('main').getByRole('link', { name: id.quick.backToCleanup }).click();
  await page.getByRole('tab', { name: startsWith(id.cleanup.tabHistory) }).click();
  const history = page.getByRole('list', { name: id.cleanup.tabHistory });
  await expect(history.getByRole('listitem')).toHaveCount(1);
  await expect(history.getByText(`@${first}`)).toBeVisible();
  await expect(history.getByText(id.cleanup.pendingVerification)).toBeVisible();
});

test('mode unfollow cepat bisa dijalankan sepenuhnya dengan keyboard', async ({ page, context }) => {
  await context.route('https://www.instagram.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' }),
  );
  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);
  await page.goto('/cleanup/quick');

  const total = manifest.exportB.notFollowingBack.length;
  const start = page.getByRole('button', { name: fill(id.quick.startAll, { count: total }) });
  await start.focus();
  await page.keyboard.press('Enter');

  const card = page.getByRole('region', { name: id.quick.currentLabel });
  const heading = card.getByRole('heading');
  await expect(heading).toBeFocused();
  const first = ((await heading.textContent()) ?? '').slice(1);

  // Dari nama akun, Tab pertama jatuh ke tautan profil; Enter membukanya.
  await page.keyboard.press('Tab');
  await expect(card.getByRole('link')).toBeFocused();
  const [profile] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Enter')]);
  await profile.close();

  // Tab berikutnya: "Sudah di-unfollow". Setelah ditandai, fokus pindah ke akun baru.
  await page.bringToFront();
  await page.keyboard.press('Tab');
  await expect(card.getByRole('button', { name: startsWith(id.quick.markUnfollowed) })).toBeFocused();
  const [next] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Enter')]);
  await next.close();
  await expect(page.getByText(fill(id.cleanup.toastUnfollowed, { username: first }))).toBeVisible();
  await expect(heading).not.toHaveText(`@${first}`);
  await expect(heading).toBeFocused();
});
