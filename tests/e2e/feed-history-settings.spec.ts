import { expect, test } from '@playwright/test';
import {
  en,
  fill,
  id,
  importFiles,
  manifest,
  openEmptyApp,
  openNav,
  readDownload,
  startsWith,
  ZIP_A,
  ZIP_B,
} from './helpers';

const sorted = (values: readonly string[]) => values.slice().sort();

test('Feed Manager: susun daftar, tandai mute, dan kirim rencana unfollow ke Cleanup Manager', async ({ page }) => {
  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);
  await openNav(page, id.nav.feed);
  await expect(page.getByRole('heading', { level: 1, name: id.feed.title })).toBeVisible();

  const review = page.getByRole('list', { name: id.feed.tabReview });
  await expect(page.getByRole('tab', { name: startsWith(id.feed.tabReview) })).toContainText(
    `${manifest.exportB.stats.following}`,
  );
  const usernameOf = async (index: number) =>
    (await review.getByRole('listitem').nth(index).locator('p').first().innerText()).replace('@', '');

  const toUnfollow = await usernameOf(0);
  await review.getByRole('button', { name: `${id.feed.actionUnfollow}: @${toUnfollow}` }).click();
  await expect(page.getByText(fill(id.feed.toastMoved, { username: toUnfollow, list: id.feed.tabUnfollow }))).toBeVisible();

  const toMute = await usernameOf(0);
  expect(toMute).not.toBe(toUnfollow);
  await review.getByRole('button', { name: `${id.feed.actionMute}: @${toMute}` }).click();

  const toKeep = await usernameOf(0);
  await review.getByRole('button', { name: `${id.feed.actionKeep}: @${toKeep}` }).click();
  await expect(page.getByRole('tab', { name: startsWith(id.feed.tabReview) })).toContainText(
    `${manifest.exportB.stats.following - 3}`,
  );

  await page.getByRole('tab', { name: startsWith(id.feed.tabMute) }).click();
  const muteList = page.getByRole('list', { name: id.feed.tabMute });
  await muteList.getByRole('button', { name: `${id.feed.markMuted}: @${toMute}` }).click();
  await expect(muteList.getByText(id.feed.muted)).toBeVisible();

  await page.getByRole('tab', { name: startsWith(id.feed.tabUnfollow) }).click();
  await page.getByRole('button', { name: id.feed.sendAllToCleanup }).click();
  await expect(page.getByText(fill(id.feed.toastSent, { count: 1 }))).toBeVisible();
  await expect(page.getByRole('list', { name: id.feed.tabUnfollow }).getByText(id.status.queued)).toBeVisible();

  await expect(page.getByRole('heading', { name: id.feed.guideTitle })).toBeVisible();
  await expect(page.getByText(id.feed.guideIntro)).toBeVisible();

  // Semuanya bertahan setelah muat ulang, dan antrean cleanup menerima akunnya.
  await page.reload();
  await openNav(page, id.nav.cleanup);
  await page.getByRole('tab', { name: startsWith(id.cleanup.tabQueue) }).click();
  await expect(page.getByRole('list', { name: id.cleanup.tabQueue }).getByText(`@${toUnfollow}`)).toBeVisible();
});

test('History: grafik, perbandingan snapshot, ekspor selisih, dan hapus riwayat', async ({ page }) => {
  await openEmptyApp(page);
  await importFiles(page, [ZIP_A]);
  await importFiles(page, [ZIP_B]);

  // Dashboard ikut menampilkan perubahan sejak impor sebelumnya.
  await openNav(page, id.nav.dashboard);
  await expect(page.getByRole('main').getByRole('link', { name: startsWith(id.dashboard.recentUnfollowers) })).toContainText(
    `${manifest.diff.lostFollowers.length}`,
  );
  await expect(page.getByRole('main').getByRole('link', { name: startsWith(id.dashboard.newFollowers) })).toContainText(
    `${manifest.diff.newFollowers.length}`,
  );

  await openNav(page, id.nav.history);
  await expect(page.getByRole('heading', { level: 1, name: id.history.title })).toBeVisible();
  await expect(page.getByRole('group', { name: id.chart.ariaLabel })).toBeVisible();

  const snapshots = page.getByRole('region', { name: id.history.snapshotsTitle });
  await expect(snapshots.getByRole('row')).toHaveCount(3);

  const usernames = async (title: string) =>
    (await page.getByRole('list', { name: title }).getByRole('listitem').allInnerTexts())
      .map((text) => text.trim().replace('@', ''))
      .sort();
  expect(await usernames(id.history.newFollowers)).toEqual(sorted(manifest.diff.newFollowers));
  expect(await usernames(id.history.lostFollowers)).toEqual(sorted(manifest.diff.lostFollowers));
  expect(await usernames(id.history.newFollowing)).toEqual(sorted(manifest.diff.newFollowing));
  expect(await usernames(id.history.removedFollowing)).toEqual(sorted(manifest.diff.removedFollowing));

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: `${id.common.exportLabel} — ${id.history.lostFollowers}: CSV` }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^ezunfollow-lost-followers-.*\.csv$/);
  const rows = (await readDownload(download)).slice(1).trim().split('\r\n');
  expect(rows).toHaveLength(manifest.diff.lostFollowers.length + 1);

  // Membalik arah perbandingan menukar "baru" dan "hilang".
  const fromSelect = page.getByRole('combobox', { name: id.history.compareFrom });
  const toSelect = page.getByRole('combobox', { name: id.history.compareTo });
  const [newerId, olderId] = await fromSelect.locator('option').evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value),
  );
  await fromSelect.selectOption(newerId as string);
  await expect(page.getByText(id.history.compareSame)).toBeVisible();
  await toSelect.selectOption(olderId as string);
  expect(await usernames(id.history.newFollowers)).toEqual(sorted(manifest.diff.lostFollowers));

  await page.getByRole('button', { name: id.history.clearAction }).click();
  const dialog = page.getByRole('dialog', { name: id.history.confirmClearTitle });
  await dialog.getByRole('button', { name: id.history.clearAction }).click();
  await expect(page.getByText(id.history.toastCleared)).toBeVisible();
  await expect(snapshots.getByRole('row')).toHaveCount(2);
  await expect(page.getByText(id.history.compareNeedTwo)).toBeVisible();
  await expect(page.getByText(id.history.activityEmpty)).toBeVisible();
});

test('Interaction Analyzer: periode, akun teratas, dan batasan data', async ({ page }) => {
  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);
  await openNav(page, id.nav.interactions);

  await expect(page.getByText(id.interactions.limitBody)).toBeVisible();
  await page.getByRole('radio', { name: id.interactions.periodAll }).click();
  await expect(page.getByText(fill(id.interactions.totalLikes, { count: manifest.interactions.likes })).first()).toBeVisible();

  for (const [title, top, template] of [
    [id.interactions.topLikedTitle, manifest.interactions.topLiked, id.interactions.totalLikes],
    [id.interactions.topCommentedTitle, manifest.interactions.topCommented, id.interactions.totalComments],
  ] as const) {
    const card = page.locator('section', { has: page.getByRole('heading', { name: title }) });
    const items = card.getByRole('listitem');
    for (const [index, account] of top.slice(0, 3).entries()) {
      await expect(items.nth(index)).toContainText(`@${account.username}`);
      await expect(items.nth(index)).toContainText(fill(template, { count: account.count }));
    }
  }

  // Tanpa file like/komentar, halaman berkata jujur alih-alih menampilkan nol.
  await importFiles(page, [ZIP_A]);
  await openNav(page, id.nav.settings);
  await page.getByRole('button', { name: id.settings.dangerAction }).click();
  await page.getByRole('dialog').getByRole('button', { name: id.settings.confirmClearAction }).click();
  await importFiles(page, [ZIP_A]);
  await openNav(page, id.nav.interactions);
  await expect(page.getByText(id.common.dataUnavailable)).toBeVisible();
  await expect(page.getByText(id.interactions.unavailableBody)).toBeVisible();
});

test('Settings: bahasa tersimpan, cadangan bisa diunduh, dan semua data bisa dihapus', async ({ page }) => {
  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);
  await openNav(page, id.nav.settings);

  await page.getByRole('radio', { name: id.settings.languageEn }).click();
  await expect(page.getByText(en.settings.subtitle)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.reload();
  await expect(page.getByText(en.settings.subtitle)).toBeVisible();
  await expect(page.getByText(en.app.notAffiliated).first()).toBeVisible();
  await page.getByRole('radio', { name: en.settings.languageId }).click();
  await expect(page.getByText(id.settings.subtitle)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: id.settings.backupAction }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^ezunfollow-backup-.*\.json$/);
  const backup = JSON.parse(await readDownload(download)) as {
    app: string;
    snapshots: Array<{ stats: unknown }>;
    interactions: { events: unknown[] };
  };
  expect(backup.app).toBe('EZUnfollow');
  expect(backup.snapshots).toHaveLength(1);
  expect(backup.snapshots[0]?.stats).toEqual(manifest.exportB.stats);
  expect(backup.interactions.events).toHaveLength(manifest.interactions.likes + manifest.interactions.comments);

  await page.getByRole('button', { name: id.settings.dangerAction }).click();
  const dialog = page.getByRole('dialog', { name: id.settings.confirmClearTitle });
  await expect(dialog.getByText(id.settings.confirmClearBody)).toBeVisible();
  await dialog.getByRole('button', { name: id.settings.confirmClearAction }).click();
  await expect(page.getByText(id.settings.cleared)).toBeVisible();

  await page.reload();
  await openNav(page, id.nav.dashboard);
  await expect(page.getByRole('heading', { name: id.noData.title })).toBeVisible();
  const databases = await page.evaluate(async () => {
    const open = indexedDB.open('ezunfollow');
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const counts: Record<string, number> = {};
    for (const name of Array.from(database.objectStoreNames)) {
      counts[name] = await new Promise<number>((resolve, reject) => {
        const request = database.transaction(name).objectStore(name).count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    database.close();
    return counts;
  });
  expect(Object.values(databases).every((count) => count === 0)).toBe(true);
});
