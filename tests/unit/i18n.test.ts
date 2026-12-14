import { describe, expect, it } from 'vitest';
import { DICTIONARIES, interpolate, pluralForm } from '../../src/i18n';
import { en } from '../../src/i18n/en';
import { id } from '../../src/i18n/id';

type Leaf = { path: string; value: string };

/** Meratakan kamus menjadi daftar `jalur → teks`. */
function leaves(node: unknown, path = ''): Leaf[] {
  if (typeof node === 'string') return [{ path, value: node }];
  if (Array.isArray(node)) return node.flatMap((item, index) => leaves(item, `${path}[${index}]`));
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([key, value]) => leaves(value, path ? `${path}.${key}` : key));
  }
  throw new Error(`Nilai kamus tidak dikenal di ${path}`);
}

/** Himpunan placeholder; bentuk jamak `satu|banyak` boleh mengulang placeholder yang sama. */
const placeholders = (text: string) =>
  Array.from(new Set(Array.from(text.matchAll(/\{(\w+)\}/g), (match) => match[1]))).sort();

describe('kamus ID dan EN', () => {
  const idLeaves = leaves(id);
  const enLeaves = leaves(en);
  const enByPath = new Map(enLeaves.map((leaf) => [leaf.path, leaf.value]));

  it('memiliki kunci yang sama persis', () => {
    expect(enLeaves.map((leaf) => leaf.path).sort()).toEqual(idLeaves.map((leaf) => leaf.path).sort());
  });

  it('tidak ada teks kosong', () => {
    for (const leaf of [...idLeaves, ...enLeaves]) {
      expect(leaf.value.trim(), leaf.path).not.toBe('');
    }
  });

  it('memakai placeholder yang sama di kedua bahasa', () => {
    for (const leaf of idLeaves) {
      expect(placeholders(enByPath.get(leaf.path) ?? ''), leaf.path).toEqual(placeholders(leaf.value));
    }
  });

  it('nama produk dan nama menu tidak diterjemahkan', () => {
    expect(en.app.name).toBe(id.app.name);
    for (const key of ['dashboard', 'followers', 'following', 'notFollowingBack', 'mutual', 'cleanup', 'feed'] as const) {
      expect(en.nav[key]).toBe(id.nav[key]);
    }
  });

  it('menyatakan batasan produk di kedua bahasa', () => {
    expect(id.app.notAffiliated).toMatch(/tidak berafiliasi/i);
    expect(en.app.notAffiliated).toMatch(/not affiliated/i);
    expect(id.common.manualNote).toMatch(/tidak pernah/i);
    expect(en.common.manualNote).toMatch(/never/i);
  });

  it('terdaftar untuk kedua kode bahasa', () => {
    expect(DICTIONARIES.id).toBe(id);
    expect(DICTIONARIES.en).toBe(en);
  });
});

describe('interpolate', () => {
  it('mengisi placeholder dan membiarkan yang tidak dikenal', () => {
    expect(interpolate('Halo {nama}, {jumlah} akun', { nama: 'Ezra', jumlah: 3 })).toBe('Halo Ezra, 3 akun');
    expect(interpolate('{a} dan {b}', { a: 'x' })).toBe('x dan {b}');
    expect(interpolate('tanpa placeholder', {})).toBe('tanpa placeholder');
  });

  it('tidak menafsirkan ulang nilai yang mengandung kurung kurawal', () => {
    expect(interpolate('@{username}', { username: '{count}', count: 9 })).toBe('@{count}');
  });
});

describe('pluralForm', () => {
  it('memilih bentuk tunggal hanya untuk angka 1', () => {
    expect(pluralForm('{count} account|{count} accounts', 1)).toBe('{count} account');
    expect(pluralForm('{count} account|{count} accounts', 0)).toBe('{count} accounts');
    expect(pluralForm('{count} account|{count} accounts', 2)).toBe('{count} accounts');
  });

  it('templat tanpa pemisah dipakai apa adanya', () => {
    expect(pluralForm('{count} akun', 1)).toBe('{count} akun');
    expect(pluralForm('{count} akun', 5)).toBe('{count} akun');
  });
});
