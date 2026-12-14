import { Check, Shield, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import { initialOf } from '../lib/username';
import { useAppStore } from '../store/AppStore';
import type { AccountRow } from '../store/selectors';
import type { CleanupStatus } from '../types';
import { Avatar, Badge, type BadgeTone } from './ui/Badge';
import { IconButton } from './ui/Button';
import { cx } from './ui/cx';

/** Badge relasi: saling follow, tidak follow back, atau belum kamu follow balik. */
export function RelationBadge({ followsYou, youFollow }: { followsYou: boolean; youFollow: boolean }) {
  const { t } = useI18n();
  if (followsYou && youFollow) return <Badge tone="soft">{t.relation.mutual}</Badge>;
  if (youFollow) return <Badge tone="dark">{t.relation.notFollowingBack}</Badge>;
  if (followsYou) return <Badge tone="outline">{t.relation.notFollowedBack}</Badge>;
  return null;
}

const STATUS_TONE: Record<CleanupStatus, BadgeTone> = {
  queued: 'neon',
  reviewed: 'cyan',
  unfollowed: 'outline',
};

export function CleanupBadge({ status }: { status: CleanupStatus }) {
  const { t } = useI18n();
  return (
    <Badge tone={STATUS_TONE[status]} icon={status === 'unfollowed' ? <Check size={12} aria-hidden="true" /> : undefined}>
      {t.status[status]}
    </Badge>
  );
}

/** Tombol favorit (bintang) dan whitelist (perisai) untuk satu akun. */
export function ProtectButtons({
  row,
  only,
}: {
  row: Pick<AccountRow, 'username' | 'favorite' | 'whitelist'>;
  only?: 'favorite';
}) {
  const { t, f } = useI18n();
  const store = useAppStore();
  const { username, favorite, whitelist } = row;
  return (
    <>
      <IconButton
        label={f(favorite ? t.common.removeFavoriteOf : t.common.addFavoriteOf, { username })}
        active={favorite}
        onClick={() => void store.setFavorite([username], !favorite)}
      >
        <Star size={17} aria-hidden="true" fill={favorite ? 'currentColor' : 'none'} />
      </IconButton>
      {only === 'favorite' ? null : (
        <IconButton
          label={f(whitelist ? t.common.removeWhitelistOf : t.common.addWhitelistOf, { username })}
          active={whitelist}
          onClick={() => void store.setWhitelist([username], !whitelist)}
        >
          <Shield size={17} aria-hidden="true" fill={whitelist ? 'currentColor' : 'none'} />
        </IconButton>
      )}
    </>
  );
}

/** Kartu pembungkus daftar akun. */
export function ListCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <ul aria-label={label} className="divide-y divide-line">
        {children}
      </ul>
    </div>
  );
}

interface AccountItemProps {
  username: string;
  /** Elemen di depan avatar, mis. kotak centang. */
  leading?: ReactNode;
  /** Baris keterangan dan badge di bawah username. */
  children?: ReactNode;
  /** Tombol ikon ringkas yang tetap sebaris dengan username, juga di layar kecil. */
  trailing?: ReactNode;
  actions?: ReactNode;
  selected?: boolean;
}

/** Satu baris akun: avatar inisial, @username, keterangan, dan aksi yang membungkus rapi di layar kecil. */
export function AccountItem({ username, leading, children, trailing, actions, selected }: AccountItemProps) {
  return (
    <li
      className={cx(
        'flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 transition-colors duration-150 ease-soft md:px-4',
        selected ? 'bg-neon-soft' : 'hover:bg-soft',
      )}
    >
      {leading}
      <span className="hidden sm:inline-flex">
        <Avatar initial={initialOf(username)} />
      </span>
      <div className="min-w-0 flex-1 basis-44">
        <p className="truncate font-semibold text-ink">@{username}</p>
        {children}
      </div>
      {trailing ? <div className="flex flex-none items-center gap-0.5">{trailing}</div> : null}
      {actions ? (
        <div className="flex basis-full flex-wrap items-center gap-1.5 sm:basis-auto sm:justify-end">{actions}</div>
      ) : null}
    </li>
  );
}
