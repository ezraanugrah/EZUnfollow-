import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, id, openEmptyApp, openNav, ROUTES } from './helpers';

/** Di bawah 1024px navigasi pindah ke laci; di atasnya sidebar tetap. */
const DESKTOP_MIN_WIDTH = 1024;

test.beforeEach(async ({ page }) => {
  await openEmptyApp(page);
  await page.getByRole('button', { name: id.common.useDemo }).click();
  await expect(page.getByText(id.app.demoBanner)).toBeVisible();
});

test('semua halaman tampil tanpa gulir horizontal', async ({ page }) => {
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    // Gulir ke bawah juga tidak boleh memunculkan elemen yang melebar.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expectNoHorizontalOverflow(page);
  }
});

test('halaman tanpa data juga rapi', async ({ page }) => {
  await openNav(page, id.nav.settings);
  await page.getByRole('button', { name: id.settings.dangerAction }).click();
  await page.getByRole('dialog').getByRole('button', { name: id.settings.confirmClearAction }).click();
  await expect(page.getByText(id.settings.cleared)).toBeVisible();

  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }
});

test('navigasi sesuai lebar layar: sidebar di desktop, laci di tablet dan mobile', async ({ page }) => {
  const width = page.viewportSize()?.width ?? 0;
  const menuButton = page.getByRole('button', { name: id.app.openMenu });
  const sidebar = page.getByRole('complementary');

  if (width >= DESKTOP_MIN_WIDTH) {
    await expect(sidebar).toBeVisible();
    await expect(menuButton).toBeHidden();
    await sidebar.getByRole('link', { name: id.nav.settings }).click();
    await expect(page.getByRole('heading', { level: 1, name: id.settings.title })).toBeVisible();
    return;
  }

  await expect(sidebar).toBeHidden();
  await expect(menuButton).toBeVisible();

  // Escape menutup laci dan mengembalikan fokus ke tombol menu.
  await menuButton.click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('navigation', { name: id.app.mainNav })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(menuButton).toBeFocused();

  await menuButton.click();
  await drawer.getByRole('link', { name: id.nav.history }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: id.history.title })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('dialog konfirmasi muat di layar dan tombolnya bisa dijangkau', async ({ page }) => {
  await openNav(page, id.nav.cleanup);
  await page.getByRole('button', { name: new RegExp(`^${id.cleanup.addToQueue}: @`) }).first().click();
  await page.getByRole('tab', { name: new RegExp(`^${id.cleanup.tabQueue}`) }).click();
  await page.getByRole('button', { name: new RegExp(`^${id.cleanup.markUnfollowed}: @`) }).first().click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  if (box && viewport) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  }
  await expect(dialog.getByRole('button', { name: id.cleanup.confirmUnfollowAction })).toBeInViewport();
  await dialog.getByRole('button', { name: id.common.cancel }).click();
  await expect(dialog).toBeHidden();
});
