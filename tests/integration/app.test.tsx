/**
 * Tes integrasi antarmuka: aplikasi utuh dirender di jsdom dengan IndexedDB tiruan,
 * lalu dipakai seperti pengguna — impor, daftar akun, cleanup, riwayat, pengaturan.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../src/App';
import { LANG_STORAGE_KEY } from '../../src/i18n';
import { en } from '../../src/i18n/en';
import { id } from '../../src/i18n/id';
import * as db from '../../src/lib/db';
import { resetDatabase } from '../helpers/db';
import { fixtureFile, manifest, ZIP_A, ZIP_B } from '../helpers/fixtures';

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));

function renderApp(path = '/') {
  window.history.replaceState(null, '', path);
  return render(<App initialLang="id" />);
}

/** Mengimpor satu atau beberapa fixture lewat halaman Import Data, sampai tersimpan. */
async function importThroughUi(user: UserEvent, relatives: string[]) {
  await user.click(screen.getByRole('link', { name: id.nav.import }));
  const again = screen.queryByRole('button', { name: id.importPage.importMore });
  if (again) await user.click(again);
  await user.upload(
    screen.getByLabelText(id.importPage.inputLabel),
    relatives.map((relative) => fixtureFile(relative)),
  );
  const preview = await screen.findByRole('region', { name: id.importPage.previewTitle }, { timeout: 5000 });
  await user.click(within(preview).getByRole('button', { name: id.importPage.save }));
  await screen.findByRole('heading', { name: id.importPage.savedTitle });
  return preview;
}

async function openPage(user: UserEvent, navLabel: string, heading: string) {
  await user.click(within(screen.getByRole('navigation', { name: id.app.mainNav })).getByRole('link', { name: new RegExp(`^${navLabel}`) }));
  await screen.findByRole('heading', { level: 1, name: heading });
}

beforeEach(async () => {
  await resetDatabase();
  window.localStorage.clear();
});

describe('impor data', () => {
  it('dari keadaan kosong: unggah ZIP, lihat pratinjau, simpan, lalu Dashboard terisi', async () => {
    const user = userEvent.setup();
    renderApp('/');

    await screen.findByRole('heading', { name: id.noData.title });
    await user.click(screen.getByRole('link', { name: id.common.importData }));
    await screen.findByRole('heading', { level: 1, name: id.importPage.title });
    expect(document.title).toBe(`${id.nav.import} — EZUnfollow`);

    await user.upload(screen.getByLabelText(id.importPage.inputLabel), fixtureFile(ZIP_B));
    const preview = await screen.findByRole('region', { name: id.importPage.previewTitle }, { timeout: 5000 });
    const { stats, duplicatesRemoved, invalidEntries } = manifest.exportB;
    expect(within(preview).getAllByRole('definition').map((node) => node.textContent)).toEqual([
      `${stats.followers}`,
      `${stats.following}`,
      `${duplicatesRemoved}`,
      `${invalidEntries}`,
      `${manifest.interactions.likes}`,
      `${manifest.interactions.comments}`,
    ]);
    expect(within(preview).getByText(`${id.relation.notFollowingBack}: ${stats.notFollowingBack}`)).toBeInTheDocument();
    // Pratinjau belum menyimpan apa pun.
    expect(await db.getAll('snapshots')).toEqual([]);

    await user.click(within(preview).getByRole('button', { name: id.importPage.save }));
    await screen.findByRole('heading', { name: id.importPage.savedTitle });
    expect(
      screen.getByText(fill(id.importPage.savedSnapshot, { followers: stats.followers, following: stats.following })),
    ).toBeInTheDocument();
    expect(screen.getByText(id.importPage.savedInteractions)).toBeInTheDocument();
    expect(await db.getAll('snapshots')).toHaveLength(1);

    await user.click(screen.getByRole('link', { name: id.importPage.goDashboard }));
    await screen.findByRole('heading', { level: 1, name: id.dashboard.title });
    const card = (label: string) => screen.getByRole('link', { name: new RegExp(`^${label}`) });
    expect(card(id.dashboard.notFollowingBack)).toHaveTextContent(`${stats.notFollowingBack}`);
    expect(card(id.dashboard.mutual)).toHaveTextContent(`${stats.mutual}`);
    expect(card(id.dashboard.notFollowedBack)).toHaveTextContent(`${stats.notFollowedBack}`);
    // Baru satu snapshot: perubahan belum bisa dihitung, dan itu dikatakan apa adanya.
    expect(screen.getAllByText(id.dashboard.needTwoSnapshots).length).toBeGreaterThan(0);
  });

  it('langkah 1 menautkan ke Accounts Center resmi Instagram — login terjadi di sana, bukan di aplikasi', async () => {
    const user = userEvent.setup();
    renderApp('/import');
    await screen.findByRole('heading', { level: 1, name: id.importPage.title });

    const step = screen.getByRole('region', { name: id.importPage.connectTitle });
    const link = within(step).getByRole('link');
    expect(link).toHaveAccessibleName(`${id.importPage.connectAction} (${id.common.newTab})`);
    expect(link).toHaveAttribute('href', 'https://accountscenter.instagram.com/info_and_permissions/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link.getAttribute('rel')).toContain('noreferrer');
    expect(within(step).getByText(id.importPage.connectBody)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: id.importPage.dropTitle })).toBeInTheDocument();

    // Aplikasi sendiri tidak pernah meminta kredensial.
    expect(document.querySelector('input[type="password"]')).toBeNull();
    expect(document.querySelector('form')).toBeNull();

    // Begitu file dibaca, langkah 1 menyingkir agar pratinjau jadi fokus.
    await user.upload(screen.getByLabelText(id.importPage.inputLabel), fixtureFile(ZIP_B));
    await screen.findByRole('region', { name: id.importPage.previewTitle }, { timeout: 5000 });
    expect(screen.queryByRole('region', { name: id.importPage.connectTitle })).not.toBeInTheDocument();
  });

  it('file yang tidak dikenali ditolak dengan pesan yang jelas dan tidak bisa disimpan', async () => {
    const user = userEvent.setup();
    renderApp('/import');
    await screen.findByRole('heading', { level: 1, name: id.importPage.title });

    await user.upload(screen.getByLabelText(id.importPage.inputLabel), [
      fixtureFile('invalid/not-instagram.json'),
      fixtureFile('invalid/broken.json'),
    ]);
    const preview = await screen.findByRole('region', { name: id.importPage.previewTitle });
    // Pesannya muncul di daftar kesalahan dan di baris file-nya.
    expect(within(preview).getAllByText(id.importPage.issues.invalid_json, { exact: false }).length).toBeGreaterThan(0);
    expect(within(preview).getByText(id.importPage.nothingToSave)).toBeInTheDocument();
    expect(within(preview).getByRole('button', { name: id.importPage.save })).toBeDisabled();
  });

  it('hanya followers tanpa following: snapshot tidak bisa dibuat', async () => {
    const user = userEvent.setup();
    renderApp('/import');
    await screen.findByRole('heading', { level: 1, name: id.importPage.title });

    await user.upload(screen.getByLabelText(id.importPage.inputLabel), fixtureFile('export-a/followers_1.json'));
    const preview = await screen.findByRole('region', { name: id.importPage.previewTitle });
    expect(within(preview).getByText(id.importPage.issues.missing_following)).toBeInTheDocument();
    expect(within(preview).getByText(id.importPage.cannotSaveSnapshot)).toBeInTheDocument();
    expect(within(preview).getByRole('button', { name: id.importPage.save })).toBeDisabled();
  });

  it('data contoh diberi label jelas dan diganti oleh impor asli', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: id.common.useDemo }));
    expect(await screen.findByText(id.app.demoBanner)).toBeInTheDocument();
    expect(screen.getByText(id.dashboard.demoSource)).toBeInTheDocument();

    await importThroughUi(user, [ZIP_A]);
    expect(screen.getByText(id.importPage.replacedDemo)).toBeInTheDocument();
    expect(screen.queryByText(id.app.demoBanner)).not.toBeInTheDocument();
  });
});

describe('daftar akun', () => {
  it('mencari, memfilter, memilih, dan menambahkan ke antrean cleanup', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: id.noData.title });
    await importThroughUi(user, [ZIP_B]);
    await user.click(screen.getByRole('link', { name: id.importPage.goNotFollowingBack }));
    await screen.findByRole('heading', { level: 1, name: id.lists.notFollowingBackTitle });

    const total = manifest.exportB.stats.notFollowingBack;
    const list = () => screen.getByRole('list', { name: id.lists.listLabel });
    expect(within(list()).getAllByRole('listitem')).toHaveLength(25);
    expect(screen.getByText(fill(id.lists.resultCount, { count: total }))).toBeInTheDocument();

    const [target, other] = manifest.exportB.notFollowingBack as [string, string];
    const search = screen.getByRole('searchbox', { name: id.lists.searchLabel });
    await user.type(search, target.toUpperCase());
    await waitFor(() => expect(within(list()).getAllByRole('listitem')).toHaveLength(1));
    expect(within(list()).getByText(`@${target}`)).toBeInTheDocument();
    expect(screen.getByText(fill(id.lists.resultFiltered, { count: 1, total }))).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: fill(id.common.selectAccount, { username: target }) }));
    const bulk = screen.getByRole('region', { name: id.lists.bulkLabel });
    expect(within(bulk).getByText(fill(id.common.selectedCount, { count: 1 }))).toBeInTheDocument();
    await user.click(within(bulk).getByRole('button', { name: id.lists.bulkQueue }));
    expect(await screen.findByText(fill(id.lists.toastQueued, { count: 1 }))).toBeInTheDocument();
    expect(within(list()).getByText(id.status.queued)).toBeInTheDocument();

    // Pencarian tanpa hasil menawarkan jalan keluar.
    await user.clear(search);
    await user.type(search, 'tidak-ada-akun-ini');
    expect(await screen.findByText(id.lists.noResultsTitle)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: id.lists.resetFilters }));
    await waitFor(() => expect(within(list()).getAllByRole('listitem')).toHaveLength(25));

    // Whitelist lewat tombol baris, lalu filter perlindungan.
    await user.type(search, other);
    await waitFor(() => expect(within(list()).getAllByRole('listitem')).toHaveLength(1));
    const whitelist = screen.getByRole('button', { name: fill(id.common.addWhitelistOf, { username: other }) });
    await user.click(whitelist);
    expect(
      await screen.findByRole('button', { name: fill(id.common.removeWhitelistOf, { username: other }) }),
    ).toHaveAttribute('aria-pressed', 'true');
    await user.clear(search);
    await user.selectOptions(screen.getByRole('combobox', { name: id.lists.filterProtection }), id.lists.protectionWhitelist);
    await waitFor(() => expect(within(list()).getAllByRole('listitem')).toHaveLength(1));
    expect(within(list()).getByText(`@${other}`)).toBeInTheDocument();

    // Akun whitelist tidak lagi direkomendasikan; yang sudah diantrekan juga tidak.
    await openPage(user, id.nav.cleanup, id.cleanup.title);
    expect(screen.getByRole('tab', { name: new RegExp(`^${id.cleanup.tabRecommendations}\\s*${total - 2}$`) })).toBeInTheDocument();
  });

  it('halaman berikutnya menampilkan sisa akun', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: id.noData.title });
    await importThroughUi(user, [ZIP_B]);
    await openPage(user, id.nav.following, id.lists.followingTitle);

    const total = manifest.exportB.stats.following;
    const list = () => screen.getByRole('list', { name: id.lists.listLabel });
    expect(screen.getByText(fill(id.common.showing, { from: 1, to: 25, total }))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: id.common.next }));
    expect(screen.getByText(fill(id.common.showing, { from: 26, to: 50, total }))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: id.common.next }));
    await user.click(screen.getByRole('button', { name: id.common.next }));
    expect(within(list()).getAllByRole('listitem')).toHaveLength(total - 75 || 25);
  });
});

describe('cleanup manager', () => {
  it('unfollow hanya ditandai setelah konfirmasi eksplisit, dan bisa dibatalkan', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: id.noData.title });
    await importThroughUi(user, [ZIP_B]);
    await openPage(user, id.nav.cleanup, id.cleanup.title);

    const recommendations = screen.getByRole('list', { name: id.cleanup.tabRecommendations });
    const firstAdd = within(recommendations).getAllByRole('button', { name: new RegExp(`^${id.cleanup.addToQueue}: @`) })[0] as HTMLElement;
    const target = (firstAdd.getAttribute('aria-label') ?? '').split('@')[1] as string;
    expect(manifest.exportB.notFollowingBack).toContain(target);
    await user.click(firstAdd);
    expect(await screen.findByText(fill(id.cleanup.toastQueued, { count: 1 }))).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: new RegExp(`^${id.cleanup.tabQueue}`) }));
    const queue = screen.getByRole('list', { name: id.cleanup.tabQueue });
    const profile = within(queue).getByRole('link', { name: fill(id.common.openProfileOf, { username: target }) });
    expect(profile).toHaveAttribute('href', `https://www.instagram.com/${target}/`);
    expect(profile).toHaveAttribute('target', '_blank');
    expect(profile.getAttribute('rel')).toContain('noopener');

    // Batal: tidak ada yang berubah.
    await user.click(within(queue).getByRole('button', { name: `${id.cleanup.markUnfollowed}: @${target}` }));
    let dialog = await screen.findByRole('dialog', { name: fill(id.cleanup.confirmUnfollowTitle, { username: target }) });
    expect(within(dialog).getByText(id.cleanup.confirmUnfollowBody)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: id.common.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect((await db.getAll<{ status: string }>('cleanup'))[0]?.status).toBe('queued');

    // Konfirmasi: baru ditandai.
    await user.click(screen.getByRole('button', { name: `${id.cleanup.markUnfollowed}: @${target}` }));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: id.cleanup.confirmUnfollowAction }));
    expect(await screen.findByText(fill(id.cleanup.toastUnfollowed, { username: target }))).toBeInTheDocument();
    expect((await db.getAll<{ status: string }>('cleanup'))[0]?.status).toBe('unfollowed');

    await user.click(screen.getByRole('tab', { name: new RegExp(`^${id.cleanup.tabHistory}`) }));
    const history = screen.getByRole('list', { name: id.cleanup.tabHistory });
    expect(within(history).getByText(`@${target}`)).toBeInTheDocument();
    expect(within(history).getByText(id.cleanup.pendingVerification)).toBeInTheDocument();

    await user.click(within(history).getByRole('button', { name: `${id.cleanup.undo}: @${target}` }));
    expect(await screen.findByText(fill(id.cleanup.toastUndone, { username: target }))).toBeInTheDocument();
    expect(await screen.findByText(id.cleanup.historyEmptyTitle)).toBeInTheDocument();
  });
});

describe('interaction analyzer', () => {
  it('menampilkan "Data Tidak Tersedia" bila ekspor tidak memuat like/komentar', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: id.noData.title });
    await importThroughUi(user, [ZIP_A]);
    await openPage(user, id.nav.interactions, id.interactions.title);

    expect(screen.getByText(id.common.dataUnavailable)).toBeInTheDocument();
    expect(screen.getByText(id.interactions.unavailableBody)).toBeInTheDocument();
  });

  it('menghitung akun teratas sesuai manifest pada periode "Semua"', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: id.noData.title });
    await importThroughUi(user, [ZIP_B]);
    await openPage(user, id.nav.interactions, id.interactions.title);

    await user.click(screen.getByRole('radio', { name: id.interactions.periodAll }));
    const topLiked = manifest.interactions.topLiked[0] as { username: string; count: number };
    const topCommented = manifest.interactions.topCommented[0] as { username: string; count: number };
    const likedCard = screen.getByRole('heading', { name: id.interactions.topLikedTitle }).closest('section') as HTMLElement;
    const commentedCard = screen
      .getByRole('heading', { name: id.interactions.topCommentedTitle })
      .closest('section') as HTMLElement;
    const firstLiked = within(likedCard).getAllByRole('listitem')[0] as HTMLElement;
    const firstCommented = within(commentedCard).getAllByRole('listitem')[0] as HTMLElement;
    expect(firstLiked).toHaveTextContent(`@${topLiked.username}`);
    expect(firstLiked).toHaveTextContent(fill(id.interactions.totalLikes, { count: topLiked.count }));
    expect(firstCommented).toHaveTextContent(`@${topCommented.username}`);
    expect(firstCommented).toHaveTextContent(fill(id.interactions.totalComments, { count: topCommented.count }));
    expect(screen.getByText(id.interactions.limitBody)).toBeInTheDocument();
  });
});

describe('history', () => {
  it('membandingkan dua snapshot dan mencatat aktivitas', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: id.noData.title });
    await importThroughUi(user, [ZIP_A]);
    await importThroughUi(user, [ZIP_B]);
    await openPage(user, id.nav.history, id.history.title);

    const group = (title: string) => screen.getByRole('list', { name: title });
    const usernames = (title: string) =>
      within(group(title))
        .getAllByRole('listitem')
        .map((item) => (item.textContent ?? '').replace('@', ''))
        .sort();
    expect(usernames(id.history.newFollowers)).toEqual(manifest.diff.newFollowers.slice().sort());
    expect(usernames(id.history.lostFollowers)).toEqual(manifest.diff.lostFollowers.slice().sort());
    expect(usernames(id.history.newFollowing)).toEqual(manifest.diff.newFollowing.slice().sort());
    expect(usernames(id.history.removedFollowing)).toEqual(manifest.diff.removedFollowing.slice().sort());
    expect(screen.getByText(id.history.lostNote)).toBeInTheDocument();

    const table = within(screen.getByRole('region', { name: id.history.snapshotsTitle })).getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(screen.getAllByText(/Mengimpor data \(\d+ file\)/)).toHaveLength(2);

    // Menghapus snapshot butuh konfirmasi.
    await user.click(within(table).getAllByRole('button', { name: /^Hapus snapshot/ })[1] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: id.history.confirmDeleteTitle });
    await user.click(within(dialog).getByRole('button', { name: id.history.confirmDeleteAction }));
    expect(await screen.findByText(id.history.toastDeleted)).toBeInTheDocument();
    expect(screen.getByText(id.history.compareNeedTwo)).toBeInTheDocument();
    expect(await db.getAll('snapshots')).toHaveLength(1);
  });
});

describe('settings', () => {
  it('mengganti bahasa dan mengingatnya', async () => {
    const user = userEvent.setup();
    const view = renderApp('/settings');
    await screen.findByRole('heading', { level: 1, name: id.settings.title });
    expect(screen.getByText(id.settings.subtitle)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: id.settings.languageEn }));
    expect(await screen.findByText(en.settings.subtitle)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: en.app.mainNav })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem(LANG_STORAGE_KEY)).toBe('en');

    view.unmount();
    render(<App />);
    expect(await screen.findByText(en.settings.subtitle)).toBeInTheDocument();
  });

  it('"Hapus semua data" meminta konfirmasi lalu mengosongkan penyimpanan', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: id.noData.title });
    await importThroughUi(user, [ZIP_B]);
    await openPage(user, id.nav.settings, id.settings.title);

    await user.click(screen.getByRole('button', { name: id.settings.dangerAction }));
    const dialog = await screen.findByRole('dialog', { name: id.settings.confirmClearTitle });
    await user.click(within(dialog).getByRole('button', { name: id.common.cancel }));
    expect(await db.getAll('snapshots')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: id.settings.dangerAction }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: id.settings.confirmClearAction }),
    );
    expect(await screen.findByText(id.settings.cleared)).toBeInTheDocument();
    for (const name of ['snapshots', 'tags', 'cleanup', 'activity', 'kv'] as const) {
      expect(await db.getAll(name)).toEqual([]);
    }

    await openPage(user, id.nav.dashboard, id.dashboard.title);
    expect(screen.getByRole('heading', { name: id.noData.title })).toBeInTheDocument();
  });
});

describe('navigasi', () => {
  it('alamat yang tidak dikenal menampilkan halaman "tidak ditemukan"', async () => {
    const user = userEvent.setup();
    renderApp('/tidak-ada');
    expect(await screen.findByRole('heading', { name: id.app.notFoundTitle })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: id.app.backToDashboard }));
    expect(await screen.findByRole('heading', { level: 1, name: id.dashboard.title })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it('setiap menu membuka halamannya dan menandai menu aktif', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await screen.findByRole('heading', { name: id.noData.title });
    const nav = screen.getByRole('navigation', { name: id.app.mainNav });
    const pages: Array<[string, string, string]> = [
      [id.nav.followers, id.lists.followersTitle, '/followers'],
      [id.nav.mutual, id.lists.mutualTitle, '/mutual'],
      [id.nav.feed, id.feed.title, '/feed'],
      [id.nav.history, id.history.title, '/history'],
      [id.nav.settings, id.settings.title, '/settings'],
    ];
    for (const [label, heading, path] of pages) {
      await user.click(within(nav).getByRole('link', { name: label }));
      await screen.findByRole('heading', { level: 1, name: heading });
      expect(window.location.pathname).toBe(path);
      expect(within(nav).getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
    }
  });
});
