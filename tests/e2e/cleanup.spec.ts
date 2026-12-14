import { expect, test } from '@playwright/test';
import { accountList, fill, id, importFiles, manifest, openEmptyApp, openNav, startsWith, ZIP_A, ZIP_B } from './helpers';

test('alur cleanup manual: antre → buka profil → konfirmasi → verifikasi lewat impor berikutnya', async ({
  page,
  context,
}) => {
  // Tidak boleh ada tab atau permintaan ke Instagram yang dibuat oleh aplikasi sendiri.
  const instagramRequests: string[] = [];
  context.on('request', (request) => {
    if (request.url().includes('instagram.com')) instagramRequests.push(request.url());
  });

  await openEmptyApp(page);
  await importFiles(page, [ZIP_A]);

  // Akun ini diikuti pada ekspor A dan sudah tidak diikuti pada ekspor B.
  const target = manifest.diff.removedFollowing[0] as string;
  await openNav(page, id.nav.following);
  await page.getByRole('searchbox', { name: id.lists.searchLabel }).fill(target);
  await expect(accountList(page).getByRole('listitem')).toHaveCount(1);
  await page.getByRole('checkbox', { name: fill(id.common.selectAccount, { username: target }) }).check();
  await page
    .getByRole('region', { name: id.lists.bulkLabel })
    .getByRole('button', { name: id.lists.bulkQueue })
    .click();
  await expect(page.getByText(fill(id.lists.toastQueued, { count: 1 }))).toBeVisible();

  await openNav(page, id.nav.cleanup);
  await page.getByRole('tab', { name: startsWith(id.cleanup.tabQueue) }).click();
  const queue = page.getByRole('list', { name: id.cleanup.tabQueue });
  await expect(queue.getByRole('listitem')).toHaveCount(1);

  // "Buka Profil Instagram" hanyalah tautan biasa ke tab baru, tanpa referrer.
  const profile = queue.getByRole('link', { name: fill(id.common.openProfileOf, { username: target }) });
  await expect(profile).toHaveAttribute('href', `https://www.instagram.com/${target}/`);
  await expect(profile).toHaveAttribute('target', '_blank');
  await expect(profile).toHaveAttribute('rel', /noopener/);
  await expect(profile).toHaveAttribute('rel', /noreferrer/);

  await queue.getByRole('button', { name: `${id.cleanup.markReviewed}: @${target}` }).click();
  await expect(queue.getByText(id.status.reviewed)).toBeVisible();

  // Escape membatalkan: tidak ada yang ditandai tanpa konfirmasi eksplisit.
  const markButton = queue.getByRole('button', { name: `${id.cleanup.markUnfollowed}: @${target}` });
  await markButton.click();
  const dialog = page.getByRole('dialog', { name: fill(id.cleanup.confirmUnfollowTitle, { username: target }) });
  await expect(dialog.getByText(id.cleanup.confirmUnfollowBody)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(markButton).toBeFocused();
  await expect(queue.getByRole('listitem')).toHaveCount(1);

  await markButton.click();
  await dialog.getByRole('button', { name: id.cleanup.confirmUnfollowAction }).click();
  await expect(page.getByText(fill(id.cleanup.toastUnfollowed, { username: target }))).toBeVisible();

  await page.getByRole('tab', { name: startsWith(id.cleanup.tabHistory) }).click();
  const history = page.getByRole('list', { name: id.cleanup.tabHistory });
  await expect(history.getByText(`@${target}`)).toBeVisible();
  await expect(history.getByText(id.cleanup.pendingVerification)).toBeVisible();

  // Impor berikutnya memverifikasi secara pasif.
  await importFiles(page, [ZIP_B]);
  await openNav(page, id.nav.cleanup);
  await page.getByRole('tab', { name: startsWith(id.cleanup.tabHistory) }).click();
  await expect(history.getByText(id.status.verified)).toBeVisible();
  await expect(history.getByText(id.cleanup.pendingVerification)).toBeHidden();

  await openNav(page, id.nav.history);
  await expect(page.getByText(fill(id.activity.unfollowed.one, { username: target }), { exact: true })).toBeVisible();
  expect(instagramRequests).toEqual([]);
});

test('rekomendasi punya alasan yang bisa diperiksa dan bisa dipilih massal', async ({ page }) => {
  await openEmptyApp(page);
  await importFiles(page, [ZIP_B]);
  await openNav(page, id.nav.cleanup);

  const total = manifest.exportB.stats.notFollowingBack;
  await expect(page.getByRole('tab', { name: startsWith(id.cleanup.tabRecommendations) })).toContainText(`${total}`);
  const recommendations = page.getByRole('list', { name: id.cleanup.tabRecommendations });
  await expect(recommendations.getByText(id.cleanup.reasons.not_following_back).first()).toBeVisible();

  await page.getByRole('button', { name: id.common.selectAll, exact: true }).click();
  await expect(page.getByText(fill(id.common.selectedCount, { count: total }))).toBeVisible();
  await page.getByRole('button', { name: id.cleanup.addSelected }).click();
  await expect(page.getByText(fill(id.cleanup.toastQueued, { count: total }))).toBeVisible();
  await expect(page.getByText(id.cleanup.recommendationsEmptyTitle)).toBeVisible();

  // "Pertahankan" mengeluarkan akun dari antrean dan menyimpannya di daftar Pertahankan.
  await page.getByRole('tab', { name: startsWith(id.cleanup.tabQueue) }).click();
  const queue = page.getByRole('list', { name: id.cleanup.tabQueue });
  const first = (await queue.getByRole('listitem').first().locator('p').first().innerText()).replace('@', '');
  await queue.getByRole('button', { name: `${id.cleanup.keep}: @${first}` }).click();
  await expect(page.getByText(fill(id.cleanup.toastKept, { username: first }))).toBeVisible();
  await expect(page.getByRole('tab', { name: startsWith(id.cleanup.tabQueue) })).toContainText(`${total - 1}`);

  await openNav(page, id.nav.feed);
  await page.getByRole('tab', { name: startsWith(id.feed.tabKeep) }).click();
  await expect(page.getByRole('list', { name: id.feed.tabKeep }).getByText(`@${first}`)).toBeVisible();
});
