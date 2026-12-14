import { Download, HardDrive, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { PageHeader } from '../components/PageParts';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { Checkbox, Select } from '../components/ui/Field';
import { ConfirmDialog } from '../components/ui/Modal';
import { Segmented } from '../components/ui/Segmented';
import { useToast } from '../components/ui/Toast';
import { useI18n } from '../i18n';
import { downloadJson, exportFileName } from '../lib/export';
import { useAppStore } from '../store/AppStore';
import type { Lang } from '../types';
import { APP_VERSION } from '../version';

const SNAPSHOT_LIMITS = [5, 10, 20, 50] as const;

type Persistence = 'unknown' | 'on' | 'off' | 'unsupported';

function formatBytes(bytes: number, lang: Lang): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const formatted = new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-US', {
    maximumFractionDigits: value >= 100 || unit === 0 ? 0 : 1,
  }).format(value);
  return `${formatted} ${units[unit]}`;
}

function supportsPersistence(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.storage?.persisted === 'function';
}

function TextList({ items }: { items: readonly string[] }) {
  return (
    <ul className="space-y-2 text-sm text-body">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5">
          <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-ink" />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function SettingRow({ title, hint, children }: { title: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <div className="text-sm font-medium text-ink">{title}</div>
        {hint ? <p className="mt-0.5 text-small text-muted">{hint}</p> : null}
      </div>
      <div className="flex-none">{children}</div>
    </div>
  );
}

export function SettingsPage() {
  const { t, f, num, lang, setLang } = useI18n();
  const store = useAppStore();
  const toast = useToast();
  const { snapshots, tags, cleanup, activity, interactions, settings } = store;

  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [persistence, setPersistence] = useState<Persistence>(() => (supportsPersistence() ? 'unknown' : 'unsupported'));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  // Perkiraan pemakaian ruang diperbarui setiap kali data berubah.
  useEffect(() => {
    let cancelled = false;
    const read = async () => {
      const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
      if (!storage) return;
      try {
        const estimate = typeof storage.estimate === 'function' ? await storage.estimate() : null;
        const persisted = typeof storage.persisted === 'function' ? await storage.persisted() : null;
        if (cancelled) return;
        if (estimate?.usage !== undefined && estimate.quota !== undefined) {
          setUsage({ used: estimate.usage, quota: estimate.quota });
        }
        if (persisted !== null) setPersistence(persisted ? 'on' : 'off');
      } catch {
        // Perkiraan tidak tersedia; tampilkan keterangan "tidak bisa diperkirakan".
      }
    };
    void read();
    return () => {
      cancelled = true;
    };
  }, [snapshots, interactions, tags, cleanup, activity]);

  const requestPersistence = async () => {
    try {
      const granted = await navigator.storage.persist();
      setPersistence(granted ? 'on' : 'off');
      toast(granted ? t.settings.persistGranted : t.settings.persistDenied);
    } catch {
      toast(t.settings.persistDenied);
    }
  };

  const downloadBackup = () => {
    const filename = exportFileName('backup', 'json');
    downloadJson(filename, store.buildBackup());
    toast(f(t.common.exported, { name: filename }));
  };

  const clearAll = async () => {
    setBusy(true);
    try {
      await store.clearAll();
      toast(t.settings.cleared);
    } catch {
      toast(t.common.error);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const counts: Array<[string, number]> = [
    [t.settings.countSnapshots, snapshots.length],
    [t.settings.countTags, tags.size],
    [t.settings.countCleanup, cleanup.size],
    [t.settings.countActivity, activity.length],
    [t.settings.countEvents, interactions?.events.length ?? 0],
  ];

  const persistenceText: Record<Persistence, string> = {
    unknown: '…',
    on: t.settings.persistOn,
    off: t.settings.persistOff,
    unsupported: t.settings.persistUnsupported,
  };

  return (
    <>
      <PageHeader title={t.settings.title} subtitle={t.settings.subtitle} />

      <div className="space-y-4">
        <Card aria-labelledby="settings-language-title">
          <CardHeader id="settings-language-title" title={t.settings.languageTitle} description={t.settings.languageBody} />
          <Segmented
            label={t.settings.languageTitle}
            value={lang}
            onChange={setLang}
            options={[
              { value: 'id', label: t.settings.languageId },
              { value: 'en', label: t.settings.languageEn },
            ]}
          />
        </Card>

        <Card aria-labelledby="settings-storage-title">
          <CardHeader id="settings-storage-title" title={t.settings.storageTitle} description={t.settings.storageBody} />

          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <div className="col-span-2 rounded-xl border border-ink bg-ink px-3 py-2.5 sm:col-span-3 lg:col-span-1">
              <dt className="flex items-center gap-1.5 text-xs leading-4 font-medium text-ash">
                <HardDrive size={13} aria-hidden="true" />
                {t.settings.usage}
              </dt>
              <dd className="tabular mt-0.5 text-small font-semibold text-neon">
                {usage
                  ? f(t.settings.usageValue, { used: formatBytes(usage.used, lang), quota: formatBytes(usage.quota, lang) })
                  : t.settings.usageUnknown}
              </dd>
            </div>
            {counts.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line bg-soft px-3 py-2.5">
                <dt className="text-xs leading-4 font-medium text-muted">{label}</dt>
                <dd className="tabular mt-0.5 text-lg font-bold text-ink">{num(value)}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-3 divide-y divide-line">
            <SettingRow
              title={<label htmlFor="settings-keep-history">{t.settings.keepHistory}</label>}
              hint={t.settings.keepHistoryHint}
            >
              <span className="flex h-10 w-10 items-center justify-center">
                <Checkbox
                  id="settings-keep-history"
                  checked={settings.keepHistory}
                  onChange={(event) =>
                    void store.updateSettings({ keepHistory: event.target.checked }).then(() => toast(t.settings.saved))
                  }
                />
              </span>
            </SettingRow>
            <SettingRow title={t.settings.maxSnapshots} hint={t.settings.maxSnapshotsHint}>
              <Select
                label={t.settings.maxSnapshots}
                hideLabel
                value={`${settings.maxSnapshots}`}
                onChange={(value) =>
                  void store.updateSettings({ maxSnapshots: Number(value) }).then(() => toast(t.settings.saved))
                }
                options={Array.from(new Set([...SNAPSHOT_LIMITS, settings.maxSnapshots]))
                  .sort((a, b) => a - b)
                  .map((limit) => ({ value: `${limit}`, label: `${limit}` }))}
                className="w-24"
              />
            </SettingRow>
            <SettingRow
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {t.settings.persistTitle}
                  {persistence === 'on' ? <Badge tone="neon">ON</Badge> : null}
                </span>
              }
              hint={persistenceText[persistence]}
            >
              {persistence === 'off' ? (
                <Button size="sm" onClick={() => void requestPersistence()}>
                  {t.settings.persistRequest}
                </Button>
              ) : null}
            </SettingRow>
            <SettingRow title={t.settings.backupTitle} hint={t.settings.backupBody}>
              <Button size="sm" icon={<Download size={15} aria-hidden="true" />} onClick={downloadBackup}>
                {t.settings.backupAction}
              </Button>
            </SettingRow>
          </div>
        </Card>

        <Card aria-labelledby="settings-danger-title" className="border-ink">
          <CardHeader id="settings-danger-title" title={t.settings.dangerTitle} description={t.settings.dangerBody} />
          <Button variant="danger" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => setConfirming(true)}>
            {t.settings.dangerAction}
          </Button>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card aria-labelledby="settings-privacy-title">
            <CardHeader id="settings-privacy-title" title={t.settings.privacyTitle} />
            <TextList items={t.settings.privacyItems} />
          </Card>
          <Card aria-labelledby="settings-disclaimer-title">
            <CardHeader id="settings-disclaimer-title" title={t.settings.disclaimerTitle} />
            <TextList items={t.settings.disclaimerItems} />
          </Card>
        </div>

        <Card tone="dark" aria-labelledby="settings-about-title">
          <CardHeader
            tone="dark"
            id="settings-about-title"
            title={t.settings.aboutTitle}
            description={`${t.app.tagline} · ${f(t.settings.version, { version: APP_VERSION })}`}
          />
          <p className="max-w-2xl text-sm text-white">{t.settings.aboutBody}</p>
          <p className="mt-2 text-small text-ash">{t.app.notAffiliated}</p>
        </Card>
      </div>

      <ConfirmDialog
        open={confirming}
        title={t.settings.confirmClearTitle}
        body={t.settings.confirmClearBody}
        confirmLabel={t.settings.confirmClearAction}
        tone="danger"
        busy={busy}
        onConfirm={() => void clearAll()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
