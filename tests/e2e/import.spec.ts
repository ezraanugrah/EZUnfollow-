import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  EXPORT_B_JSON,
  fill,
  fixturePath,
  id,
  manifest,
  openEmptyApp,
  openNav,
  statCard,
  uploadFiles,
  ZIP_B,
  ZIP_B_HTML,
} from './helpers';

const { stats, duplicatesRemoved, invalidEntries } = manifest.exportB;
const jsonSummary = [
  `${stats.followers}`,
  `${stats.following}`,
  `${duplicatesRemoved}`,
  `${invalidEntries}`,
  `${manifest.interactions.likes}`,
  `${manifest.interactions.comments}`,
];

test.beforeEach(async ({ page }) => {
  await openEmptyApp(page);
  await openNav(page, id.nav.import);
  await expect(page.getByRole('heading', { level: 1, name: id.importPage.title })).toBeVisible();
});

test('impor ZIP: pratinjau, simpan, Dashboard terisi, dan data bertahan setelah muat ulang', async ({ page }) => {
  const preview = await uploadFiles(page, [ZIP_B]);
  await expect(preview.getByRole('definition')).toHaveText(jsonSummary);
  await expect(
    preview.getByText(fill(id.importPage.skippedInZip, { count: manifest.zips['instagram-export-b.zip'].skipped })),
  ).toBeVisible();

  await preview.getByRole('button', { name: id.importPage.save }).click();
  await expect(
    page.getByText(fill(id.importPage.savedSnapshot, { followers: stats.followers, following: stats.following })),
  ).toBeVisible();

  await page.getByRole('link', { name: id.importPage.goDashboard }).click();
  await expect(statCard(page, id.dashboard.followers)).toContainText(`${stats.followers}`);
  await expect(statCard(page, id.dashboard.following)).toContainText(`${stats.following}`);
  await expect(statCard(page, id.dashboard.mutual)).toContainText(`${stats.mutual}`);
  await expect(statCard(page, id.dashboard.notFollowingBack)).toContainText(`${stats.notFollowingBack}`);
  await expect(statCard(page, id.dashboard.notFollowedBack)).toContainText(`${stats.notFollowedBack}`);

  await page.reload();
  await expect(statCard(page, id.dashboard.notFollowingBack)).toContainText(`${stats.notFollowingBack}`);
});

test('impor beberapa file JSON lepas menghasilkan angka yang sama dengan ZIP', async ({ page }) => {
  const preview = await uploadFiles(page, EXPORT_B_JSON);
  await expect(preview.getByRole('definition')).toHaveText(jsonSummary);
  await expect(preview.getByRole('button', { name: id.importPage.save })).toBeEnabled();
});

test('impor ekspor berformat HTML', async ({ page }) => {
  const { liked_posts: likes, post_comments_1: comments } = manifest.interactions.files;
  const preview = await uploadFiles(page, [ZIP_B_HTML]);
  await expect(preview.getByRole('definition')).toHaveText([
    `${stats.followers}`,
    `${stats.following}`,
    `${duplicatesRemoved}`,
    `${invalidEntries}`,
    `${likes.events}`,
    `${comments.events}`,
  ]);
  await preview.getByRole('button', { name: id.importPage.save }).click();
  await expect(page.getByRole('heading', { name: id.importPage.savedTitle })).toBeVisible();
});

test('seret dan lepas file ke area impor', async ({ page }) => {
  const bytes = Array.from(readFileSync(fixturePath(ZIP_B)));
  const dataTransfer = await page.evaluateHandle((data) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(data)], 'instagram-export-b.zip', { type: 'application/zip' }));
    return transfer;
  }, bytes);

  const dropzone = page.getByTestId('dropzone');
  await dropzone.dispatchEvent('dragover', { dataTransfer });
  await expect(page.getByRole('heading', { name: id.importPage.dropActive })).toBeVisible();
  await dropzone.dispatchEvent('drop', { dataTransfer });

  const preview = page.getByRole('region', { name: id.importPage.previewTitle });
  await expect(preview.getByRole('definition')).toHaveText(jsonSummary);
});

test('file yang salah ditolak dengan alasan yang jelas', async ({ page }) => {
  const preview = await uploadFiles(page, ['invalid/fake.zip', 'invalid/broken.json', 'invalid/notes.txt']);
  await expect(preview.getByText(id.importPage.issues.zip_not_zip).first()).toBeVisible();
  await expect(preview.getByText(id.importPage.issues.invalid_json).first()).toBeVisible();
  await expect(preview.getByText(id.importPage.issues.unsupported_type).first()).toBeVisible();
  await expect(preview.getByText(id.importPage.nothingToSave)).toBeVisible();
  await expect(preview.getByRole('button', { name: id.importPage.save })).toBeDisabled();

  await preview.getByRole('button', { name: id.importPage.discard }).click();
  await expect(page.getByTestId('dropzone')).toBeVisible();
});

test('konten berbahaya di dalam file tidak pernah dijalankan', async ({ page }) => {
  const dialogs: string[] = [];
  const outside: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1')) outside.push(request.url());
  });

  const preview = await uploadFiles(page, ['invalid/malicious.html', 'invalid/followers_hostile.json']);
  // Hanya entri yang benar-benar berupa profil Instagram yang terbaca sebagai akun.
  const legit = manifest.invalid.maliciousHtml.usernames.length + manifest.invalid.hostileJson.usernames.length;
  await expect(preview.getByRole('definition').first()).toHaveText(`${legit}`);
  expect(dialogs).toEqual([]);
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).__ezfx_pwned)).toBeUndefined();
  await expect(page).toHaveTitle(new RegExp(`^${id.nav.import}`));
  // Tidak ada markup dari file yang ikut dirender.
  await expect(preview.locator('script, iframe, img, object, embed')).toHaveCount(0);
});

test('ZIP contoh bisa diunduh lalu diimpor', async ({ page }, testInfo) => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: id.importPage.sampleDownload }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('ezunfollow-sample-export.zip');
  // Simpan dengan nama aslinya: jenis file dikenali dari nama, seperti di perangkat pengguna.
  const path = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(path);

  await page.getByLabel(id.importPage.inputLabel).setInputFiles(path);
  const preview = page.getByRole('region', { name: id.importPage.previewTitle });
  await expect(preview.getByRole('definition')).toHaveText(jsonSummary);
});

test('data contoh diberi label dan digantikan oleh impor asli', async ({ page }) => {
  await page.getByRole('button', { name: id.common.useDemo }).click();
  await expect(page.getByText(id.app.demoBanner)).toBeVisible();

  const preview = await uploadFiles(page, [ZIP_B]);
  await preview.getByRole('button', { name: id.importPage.save }).click();
  await expect(page.getByText(id.importPage.replacedDemo)).toBeVisible();
  await expect(page.getByText(id.app.demoBanner)).toBeHidden();
});
