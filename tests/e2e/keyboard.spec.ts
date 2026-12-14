import { expect, test } from '@playwright/test';
import { id, openEmptyApp, openNav, startsWith } from './helpers';

test('tautan "lewati ke konten" adalah perhentian Tab pertama', async ({ page }) => {
  await openEmptyApp(page);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: id.app.skipToContent });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});

test('tab bisa dijalankan dengan tombol panah', async ({ page }) => {
  await openEmptyApp(page);
  await page.getByRole('button', { name: id.common.useDemo }).click();
  await openNav(page, id.nav.cleanup);

  const recommendations = page.getByRole('tab', { name: startsWith(id.cleanup.tabRecommendations) });
  const queue = page.getByRole('tab', { name: startsWith(id.cleanup.tabQueue) });
  const history = page.getByRole('tab', { name: startsWith(id.cleanup.tabHistory) });
  await recommendations.focus();
  await page.keyboard.press('ArrowRight');
  await expect(queue).toBeFocused();
  await expect(queue).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText(id.cleanup.queueEmptyTitle);
  await page.keyboard.press('End');
  await expect(history).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(recommendations).toHaveAttribute('aria-selected', 'true');
});

test('dialog menjebak fokus dan mengembalikannya saat ditutup', async ({ page }) => {
  await openEmptyApp(page);
  await page.getByRole('button', { name: id.common.useDemo }).click();
  await openNav(page, id.nav.settings);

  const trigger = page.getByRole('button', { name: id.settings.dangerAction });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: id.settings.confirmClearTitle });
  await expect(dialog).toBeVisible();

  // Fokus tetap di dalam dialog walau Tab ditekan berkali-kali.
  for (let step = 0; step < 6; step += 1) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  // Tidak ada yang terhapus karena dialog dibatalkan.
  await expect(page.getByText(id.app.demoBanner)).toBeVisible();
});

test('fokus keyboard selalu terlihat', async ({ page }) => {
  await openEmptyApp(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const outline = await page.evaluate(() => {
    const style = window.getComputedStyle(document.activeElement as Element);
    return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) };
  });
  expect(outline.style).not.toBe('none');
  expect(outline.width).toBeGreaterThanOrEqual(2);
});
