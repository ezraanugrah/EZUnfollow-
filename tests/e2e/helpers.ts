import { readFileSync } from 'node:fs';
import { expect, type Download, type Locator, type Page } from '@playwright/test';
import { en } from '../../src/i18n/en';
import { id } from '../../src/i18n/id';
import { fixturePath, manifest } from '../helpers/fixtures';

export { en, fixturePath, id, manifest };

export const ZIP_A = 'zip/instagram-export-a.zip';
export const ZIP_B = 'zip/instagram-export-b.zip';
export const ZIP_B_HTML = 'zip/instagram-export-b-html.zip';
export const EXPORT_B_JSON = [
  'export-b/followers_1.json',
  'export-b/followers_2.json',
  'export-b/following.json',
  'export-b/liked_posts.json',
  'export-b/story_likes.json',
  'export-b/post_comments_1.json',
  'export-b/reels_comments.json',
];

export const ROUTES = [
  '/',
  '/import',
  '/followers',
  '/following',
  '/not-following-back',
  '/mutual',
  '/interactions',
  '/cleanup',
  '/cleanup/quick',
  '/feed',
  '/history',
  '/settings',
] as const;

/** Mengisi `{nama}` pada templat kamus. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));
}

export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const startsWith = (text: string) => new RegExp(`^${escapeRegExp(text)}`);

/** Membuka aplikasi dalam keadaan kosong (setiap tes punya IndexedDB sendiri). */
export async function openEmptyApp(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: id.noData.title })).toBeVisible();
}

/** Pindah halaman lewat menu: sidebar di desktop, laci di tablet/mobile. */
export async function openNav(page: Page, label: string): Promise<void> {
  const menuButton = page.getByRole('button', { name: id.app.openMenu });
  let scope: Locator;
  if (await menuButton.isVisible()) {
    await menuButton.click();
    scope = page.getByRole('dialog');
  } else {
    scope = page.getByRole('navigation', { name: id.app.mainNav });
  }
  await scope.getByRole('link', { name: startsWith(label) }).click();
}

export async function uploadFiles(page: Page, relatives: readonly string[]): Promise<Locator> {
  await page.getByLabel(id.importPage.inputLabel).setInputFiles(relatives.map(fixturePath));
  const preview = page.getByRole('region', { name: id.importPage.previewTitle });
  await expect(preview).toBeVisible();
  return preview;
}

/** Impor lewat halaman Import Data sampai tersimpan. */
export async function importFiles(page: Page, relatives: readonly string[]): Promise<void> {
  await openNav(page, id.nav.import);
  const again = page.getByRole('button', { name: id.importPage.importMore });
  if (await again.isVisible()) await again.click();
  const preview = await uploadFiles(page, relatives);
  await preview.getByRole('button', { name: id.importPage.save }).click();
  await expect(page.getByRole('heading', { name: id.importPage.savedTitle })).toBeVisible();
}

/** Kartu statistik di Dashboard. */
export function statCard(page: Page, label: string): Locator {
  return page.getByRole('main').getByRole('link', { name: startsWith(label) });
}

export function accountList(page: Page): Locator {
  return page.getByRole('list', { name: id.lists.listLabel });
}

export async function readDownload(download: Download): Promise<string> {
  const path = await download.path();
  return readFileSync(path, 'utf8');
}

/** Tidak boleh ada gulir horizontal di lebar layar mana pun. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `gulir horizontal di ${page.url()}`).toBeLessThanOrEqual(0);
}
