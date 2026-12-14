import { expect, test } from '@playwright/test';
import { accountList, fill, id, importFiles, manifest, openEmptyApp, openNav, readDownload, startsWith, ZIP_B } from './helpers';

// Urutan yang sama dengan aplikasi (localeCompare), bukan urutan kode karakter.
const expected = manifest.exportB.notFollowingBack.slice().sort((a, b) => a.localeCompare(b));
const total = expected.length;

test.beforeEach(async ({ page }) => {
  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);
  await openNav(page, id.nav.notFollowingBack);
  await expect(page.getByRole('heading', { level: 1, name: id.lists.notFollowingBackTitle })).toBeVisible();
});

test('mencari, mengurutkan, dan berpindah halaman', async ({ page }) => {
  const rows = accountList(page).getByRole('listitem');
  await expect(rows).toHaveCount(25);
  await expect(page.getByText(fill(id.lists.resultCount, { count: total }))).toBeVisible();

  await page.getByRole('combobox', { name: id.lists.sortLabel }).selectOption({ label: id.lists.sortUsernameAsc });
  await expect(rows.first()).toContainText(`@${expected[0]}`);
  await page.getByRole('combobox', { name: id.lists.sortLabel }).selectOption({ label: id.lists.sortUsernameDesc });
  await expect(rows.first()).toContainText(`@${expected[total - 1]}`);

  await page.getByRole('button', { name: id.common.next }).click();
  await expect(rows).toHaveCount(total - 25);
  await expect(page.getByText(fill(id.common.showing, { from: 26, to: total, total }))).toBeVisible();

  await page.getByRole('combobox', { name: id.common.perPage }).selectOption('50');
  await expect(rows).toHaveCount(total);

  const target = expected[3] as string;
  await page.getByRole('searchbox', { name: id.lists.searchLabel }).fill(`@${target.toUpperCase()}`);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(`@${target}`);
  await expect(page.getByText(fill(id.lists.resultFiltered, { count: 1, total }))).toBeVisible();

  await page.getByRole('button', { name: id.common.clearSearch }).click();
  await expect(rows).toHaveCount(total);
});

test('ekspor CSV dan JSON dibuat di perangkat dan isinya benar', async ({ page }) => {
  const exportGroup = page.getByRole('group', { name: id.lists.exportList });

  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    exportGroup.getByRole('button', { name: `${id.lists.exportList}: CSV` }).click(),
  ]);
  expect(csvDownload.suggestedFilename()).toMatch(/^ezunfollow-not-following-back-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await readDownload(csvDownload);
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  const lines = csv.slice(1).trim().split('\r\n');
  expect(lines[0]).toBe(
    '"username","profile_url","date","follows_you","you_follow","favorite","whitelist","cleanup_status","feed_list"',
  );
  expect(lines).toHaveLength(total + 1);
  const usernames = lines.slice(1).map((line) => line.split(',')[0]?.replace(/"/g, ''));
  expect(usernames.slice().sort()).toEqual(expected.slice().sort());
  expect(lines[1]).toContain('"https://www.instagram.com/');
  expect(lines.slice(1).every((line) => line.includes(',"no","yes",'))).toBe(true);

  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    exportGroup.getByRole('button', { name: `${id.lists.exportList}: JSON` }).click(),
  ]);
  const json = JSON.parse(await readDownload(jsonDownload)) as {
    app: string;
    list: string;
    count: number;
    accounts: Array<{ username: string; followsYou: boolean; youFollow: boolean }>;
  };
  expect(json.app).toBe('EZUnfollow');
  expect(json.list).toBe('not-following-back');
  expect(json.count).toBe(total);
  expect(json.accounts.map((account) => account.username).sort()).toEqual(expected.slice().sort());
  expect(json.accounts.every((account) => account.youFollow && !account.followsYou)).toBe(true);
});

test('pilihan ganda: pilih semua hasil, whitelist massal, lalu rekomendasi kosong', async ({ page }) => {
  await page.getByRole('checkbox', { name: id.lists.selectPage }).check();
  const bulk = page.getByRole('region', { name: id.lists.bulkLabel });
  await expect(bulk.getByText(fill(id.common.selectedCount, { count: 25 }))).toBeVisible();

  await page.getByRole('button', { name: fill(id.lists.selectAllResults, { count: total }) }).click();
  await expect(bulk.getByText(fill(id.common.selectedCount, { count: total }))).toBeVisible();

  await bulk.getByRole('button', { name: id.lists.bulkWhitelist }).click();
  await expect(page.getByText(fill(id.lists.toastWhitelist, { count: total }))).toBeVisible();

  // Semua akun terlindungi: tidak ada yang bisa masuk antrean maupun rekomendasi.
  await page.getByRole('checkbox', { name: id.lists.selectPage }).check();
  await bulk.getByRole('button', { name: id.lists.bulkQueue }).click();
  await expect(page.getByText(id.lists.toastQueueNone)).toBeVisible();

  await openNav(page, id.nav.cleanup);
  await expect(page.getByRole('tab', { name: startsWith(id.cleanup.tabRecommendations) })).toContainText('0');
  await expect(page.getByText(id.cleanup.recommendationsEmptyTitle)).toBeVisible();
});

test('favorit tersimpan dan muncul di Feed Manager', async ({ page }) => {
  const target = expected[0] as string;
  await page.getByRole('searchbox', { name: id.lists.searchLabel }).fill(target);
  await page.getByRole('button', { name: fill(id.common.addFavoriteOf, { username: target }) }).click();
  await expect(page.getByRole('button', { name: fill(id.common.removeFavoriteOf, { username: target }) })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.reload();
  await openNav(page, id.nav.feed);
  await page.getByRole('tab', { name: startsWith(id.feed.tabFavorite) }).click();
  await expect(page.getByRole('list', { name: id.feed.tabFavorite }).getByRole('listitem')).toHaveText([
    new RegExp(`@${target.replace('.', '\\.')}`),
  ]);
});
