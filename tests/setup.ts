/**
 * Penyiapan bersama untuk tes unit dan integrasi (Vitest + jsdom).
 * Hanya menambal API browser yang belum ada di jsdom — tidak mengubah perilaku aplikasi.
 */
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});

// jsdom belum punya URL.createObjectURL/revokeObjectURL (dipakai saat mengunduh CSV/JSON).
if (typeof URL.createObjectURL !== 'function') {
  let counter = 0;
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: () => {
      counter += 1;
      return `blob:ezunfollow-test/${counter}`;
    },
  });
}
if (typeof URL.revokeObjectURL !== 'function') {
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: () => undefined });
}

// jsdom mencetak "Not implemented" untuk scrollTo; komponen boleh memanggilnya dengan aman.
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'scrollTo', { configurable: true, writable: true, value: () => undefined });
  if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => undefined;
  }
}
