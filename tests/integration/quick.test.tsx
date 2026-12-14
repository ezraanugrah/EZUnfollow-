/**
 * Tes integrasi Mode Unfollow Cepat: aplikasi utuh di jsdom dengan IndexedDB tiruan.
 * Tidak ada tab yang sungguh dibuka — `window.open` dimata-matai dan klik tautan
 * profil dicegah berpindah halaman.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { App } from '../../src/App';
import { id } from '../../src/i18n/id';
import * as db from '../../src/lib/db';
import type { AccountTag, CleanupItem } from '../../src/types';
import { resetDatabase } from '../helpers/db';
import { fixtureFile, manifest, ZIP_B } from '../helpers/fixtures';

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));

const profileOf = (username: string) => `https://www.instagram.com/${username}/`;
/** Urutan antrean saat semua akun masuk bersamaan: menurut username. */
const sorted = (usernames: readonly string[]) => usernames.slice().sort((a, b) => a.localeCompare(b));

let open: MockInstance<typeof window.open>;
/** Tautan profil yang diklik pengguna (navigasinya dicegah). */
let clickedProfiles: string[];
const blockNavigation = (event: MouseEvent) => {
  const anchor = event.target instanceof Element ? event.target.closest('a[target="_blank"]') : null;
  if (!anchor) return;
  event.preventDefault();
  clickedProfiles.push(anchor.getAttribute('href') ?? '');
};

beforeEach(async () => {
  await resetDatabase();
  window.localStorage.clear();
  clickedProfiles = [];
  open = vi.spyOn(window, 'open').mockReturnValue(null);
  document.addEventListener('click', blockNavigation, true);
});

afterEach(() => {
  document.removeEventListener('click', blockNavigation, true);
});

async function importExportB(user: UserEvent) {
  window.history.replaceState(null, '', '/');
  render(<App initialLang="id" />);
  await screen.findByRole('heading', { name: id.noData.title });
  await user.click(screen.getByRole('link', { name: id.nav.import }));
  await user.upload(screen.getByLabelText(id.importPage.inputLabel), fixtureFile(ZIP_B));
  const preview = await screen.findByRole('region', { name: id.importPage.previewTitle }, { timeout: 5000 });
  await user.click(within(preview).getByRole('button', { name: id.importPage.save }));
  await screen.findByRole('heading', { name: id.importPage.savedTitle });
}

async function openNav(user: UserEvent, label: string, heading: string) {
  const nav = screen.getByRole('navigation', { name: id.app.mainNav });
  await user.click(within(nav).getByRole('link', { name: new RegExp(`^${label}`) }));
  await screen.findByRole('heading', { level: 1, name: heading });
}

const currentCard = () => screen.getByRole('region', { name: id.quick.currentLabel });
const markButton = () => within(currentCard()).getByRole('button', { name: new RegExp(`^${id.quick.markUnfollowed}`) });
const profileLink = () => within(currentCard()).getByRole('link');
const cleanupItems = () => db.getAll<CleanupItem>('cleanup');
const statusOf = async (username: string) => (await cleanupItems()).find((item) => item.username === username)?.status;

/** Menunggu sampai akun tertentu menjadi akun saat ini dan mendapat fokus. */
async function expectCurrent(username: string) {
  const card = await screen.findByRole('region', { name: id.quick.currentLabel });
  const heading = await within(card).findByRole('heading', { name: `@${username}` });
  await waitFor(() => expect(heading).toHaveFocus());
}

describe('mode unfollow cepat', () => {
  it('memasukkan semua yang tidak follow back, lalu memandu satu per satu tanpa pernah menandai sendiri', async () => {
    const user = userEvent.setup();
    await importExportB(user);
    const order = sorted(manifest.exportB.notFollowingBack);
    const [first, second, third] = order as [string, string, string];

    await openNav(user, id.nav.notFollowingBack, id.lists.notFollowingBackTitle);
    await user.click(screen.getByRole('link', { name: id.quick.entry }));
    await screen.findByRole('heading', { level: 1, name: id.quick.title });
    expect(window.location.pathname).toBe('/cleanup/quick');
    expect(document.title).toBe(`${id.nav.quick} — EZUnfollow`);
    // Menu induk tetap menyala di sub-halaman.
    const nav = screen.getByRole('navigation', { name: id.app.mainNav });
    expect(within(nav).getByRole('link', { name: new RegExp(`^${id.nav.cleanup}`) })).toHaveAttribute('aria-current', 'true');

    // Penjelasan dulu: belum ada yang masuk antrean sebelum pengguna menekan tombol.
    expect(screen.getByText(id.quick.noConfirmNote)).toBeInTheDocument();
    expect(screen.getByText(id.quick.paceNote)).toBeInTheDocument();
    expect(await cleanupItems()).toEqual([]);

    await user.click(screen.getByRole('button', { name: fill(id.quick.startAll, { count: order.length }) }));
    expect(await screen.findByText(fill(id.cleanup.toastQueued, { count: order.length }))).toBeInTheDocument();
    await expectCurrent(first);
    expect((await cleanupItems()).map((item) => item.username).sort()).toEqual(order.slice().sort());
    expect(open).not.toHaveBeenCalled();

    // "Sudah di-unfollow" terkunci sampai profil akun itu dibuka.
    expect(markButton()).toBeDisabled();
    expect(screen.getByText(id.quick.markHint)).toBeInTheDocument();
    const link = profileLink();
    expect(link).toHaveAttribute('href', profileOf(first));
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link.getAttribute('rel')).toContain('noreferrer');
    expect(link).toHaveAccessibleName(`${id.common.openInstagramProfile}: @${first} (${id.common.newTab})`);

    await user.click(link);
    expect(clickedProfiles).toEqual([profileOf(first)]);
    expect(markButton()).toBeEnabled();
    expect(await statusOf(first)).toBe('queued');

    // Menandai → tercatat, dan profil berikutnya dibuka otomatis di tab baru yang terisolasi.
    await user.click(markButton());
    expect(await screen.findByText(fill(id.cleanup.toastUnfollowed, { username: first }))).toBeInTheDocument();
    await expectCurrent(second);
    expect(await statusOf(first)).toBe('unfollowed');
    expect(await statusOf(second)).toBe('queued');
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenLastCalledWith(profileOf(second), '_blank', 'noopener,noreferrer');
    expect(
      screen.getByText(fill(id.quick.progress, { done: 1, left: order.length - 1 })),
    ).toBeInTheDocument();
    expect(screen.getByText(fill(id.quick.upNext, { username: third }))).toBeInTheDocument();

    // Setelah jeda singkat, akun berikutnya bisa langsung ditandai karena profilnya sudah terbuka.
    await waitFor(() => expect(markButton()).toBeEnabled());

    // Tanpa buka-otomatis, akun sesudahnya kembali terkunci sampai profilnya dibuka.
    await user.click(screen.getByRole('checkbox', { name: id.quick.autoOpen }));
    await user.click(markButton());
    await expectCurrent(third);
    expect(await statusOf(second)).toBe('unfollowed');
    expect(open).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(within(currentCard()).getByRole('button', { name: `${id.quick.skip}: @${third}` })).toBeEnabled());
    expect(markButton()).toBeDisabled();
    expect(await statusOf(third)).toBe('queued');
  });

  it('lewati, pertahankan, dan urungkan bekerja tanpa menyentuh akun lain', async () => {
    const user = userEvent.setup();
    await importExportB(user);
    const order = sorted(manifest.exportB.notFollowingBack);
    const [first, second, third] = order as [string, string, string];

    await openNav(user, id.nav.cleanup, id.cleanup.title);
    await user.click(screen.getByRole('link', { name: id.quick.entry }));
    await user.click(await screen.findByRole('button', { name: fill(id.quick.startAll, { count: order.length }) }));
    await expectCurrent(first);
    const card = () => within(currentCard());

    // Lewati: akun tetap di antrean, hanya pindah ke belakang; tidak ada tab yang dibuka.
    await user.click(card().getByRole('button', { name: `${id.quick.skip}: @${first}` }));
    expect(await screen.findByText(fill(id.quick.toastSkipped, { username: first }))).toBeInTheDocument();
    await expectCurrent(second);
    expect(await statusOf(first)).toBe('queued');
    expect(open).not.toHaveBeenCalled();

    // Pertahankan: keluar dari antrean dan masuk daftar "Pertahankan".
    await user.click(card().getByRole('button', { name: `${id.quick.keep}: @${second}` }));
    expect(await screen.findByText(fill(id.cleanup.toastKept, { username: second }))).toBeInTheDocument();
    await expectCurrent(third);
    expect(await statusOf(second)).toBeUndefined();
    expect((await db.getAll<AccountTag>('tags')).find((tag) => tag.username === second)?.feed).toBe('keep');
    expect(screen.getByText(fill(id.quick.progress, { done: 1, left: order.length - 1 }))).toBeInTheDocument();

    // Urungkan "pertahankan": kembali ke antrean, tampil lagi paling depan, tandanya dicabut.
    await user.click(card().getByRole('button', { name: id.quick.undo }));
    expect(await screen.findByText(fill(id.quick.toastUndone, { username: second }))).toBeInTheDocument();
    await expectCurrent(second);
    expect(await statusOf(second)).toBe('queued');
    expect((await db.getAll<AccountTag>('tags')).find((tag) => tag.username === second)).toBeUndefined();
    expect(screen.getByText(fill(id.quick.progress, { done: 0, left: order.length }))).toBeInTheDocument();

    // Urungkan "lewati": akun pertama kembali ke depan.
    await waitFor(() => expect(card().getByRole('button', { name: id.quick.undo })).toBeEnabled());
    await user.click(card().getByRole('button', { name: id.quick.undo }));
    await expectCurrent(first);
    await waitFor(() => expect(card().getByRole('button', { name: id.quick.undo })).toBeDisabled());
    expect((await cleanupItems()).every((item) => item.status === 'queued')).toBe(true);
  });

  it('antrean kecil sampai habis: layar selesai, lalu bisa diurungkan', async () => {
    const user = userEvent.setup();
    await importExportB(user);
    await openNav(user, id.nav.cleanup, id.cleanup.title);

    // Dua akun masuk antrean lewat Rekomendasi.
    const targets: string[] = [];
    for (let index = 0; index < 2; index += 1) {
      const recommendations = screen.getByRole('list', { name: id.cleanup.tabRecommendations });
      const add = within(recommendations).getAllByRole('button', { name: new RegExp(`^${id.cleanup.addToQueue}: @`) })[0] as HTMLElement;
      targets.push((add.getAttribute('aria-label') ?? '').split('@')[1] as string);
      await user.click(add);
      await waitFor(async () => expect(await cleanupItems()).toHaveLength(index + 1));
    }
    const [first, second] = targets as [string, string];

    await user.click(screen.getByRole('link', { name: id.quick.entry }));
    await screen.findByRole('heading', { level: 1, name: id.quick.title });
    await user.click(screen.getByRole('button', { name: fill(id.quick.startQueue, { count: 2 }) }));
    await expectCurrent(first);

    await user.click(profileLink());
    await user.click(markButton());
    await expectCurrent(second);
    expect(open).toHaveBeenLastCalledWith(profileOf(second), '_blank', 'noopener,noreferrer');
    expect(screen.getByText(id.quick.lastOne)).toBeInTheDocument();

    await waitFor(() => expect(markButton()).toBeEnabled());
    await user.click(markButton());
    const done = await screen.findByRole('heading', { name: id.quick.doneTitle });
    await waitFor(() => expect(done).toHaveFocus());
    expect(screen.getByText(fill(id.quick.doneBody, { unfollowed: 2, kept: 0 }))).toBeInTheDocument();
    // Akun terakhir: tidak ada profil berikutnya yang dibuka.
    expect(open).toHaveBeenCalledTimes(1);
    expect((await cleanupItems()).map((item) => item.status)).toEqual(['unfollowed', 'unfollowed']);

    // Urungkan dari layar selesai mengembalikan akun terakhir ke sesi.
    const undo = screen.getByRole('button', { name: id.quick.undo });
    await waitFor(() => expect(undo).toBeEnabled());
    await user.click(undo);
    await expectCurrent(second);
    expect(await statusOf(second)).toBe('queued');
    expect(await statusOf(first)).toBe('unfollowed');

    // Riwayat cleanup memuat akun pertama, menunggu verifikasi impor berikutnya.
    await user.click(screen.getByRole('link', { name: id.quick.backToCleanup }));
    await screen.findByRole('heading', { level: 1, name: id.cleanup.title });
    await user.click(screen.getByRole('tab', { name: new RegExp(`^${id.cleanup.tabHistory}`) }));
    const history = screen.getByRole('list', { name: id.cleanup.tabHistory });
    expect(within(history).getByText(`@${first}`)).toBeInTheDocument();
    expect(within(history).getByText(id.cleanup.pendingVerification)).toBeInTheDocument();
  });

  it('tanpa data, halaman mengarahkan ke impor dan tidak menawarkan sesi', async () => {
    window.history.replaceState(null, '', '/cleanup/quick');
    render(<App initialLang="id" />);
    expect(await screen.findByRole('heading', { level: 1, name: id.quick.title })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: id.noData.title })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: new RegExp(id.quick.markUnfollowed) })).not.toBeInTheDocument();
  });
});
