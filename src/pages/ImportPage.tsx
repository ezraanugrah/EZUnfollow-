import {
  CircleAlert,
  CircleCheck,
  CloudUpload,
  Download,
  ExternalLink,
  FileArchive,
  LayoutDashboard,
  Lock,
  TriangleAlert,
  UserX,
} from 'lucide-react';
import { type DragEvent, useMemo, useRef, useState } from 'react';
import { DemoButton, LinkButton, PageHeader } from '../components/PageParts';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { buttonClass } from '../components/ui/button-class';
import { Card, CardHeader } from '../components/ui/Card';
import { cx } from '../components/ui/cx';
import { Note, ProgressBar } from '../components/ui/Feedback';
import { useToast } from '../components/ui/Toast';
import { useI18n } from '../i18n';
import { computeStats } from '../lib/analysis';
import { baseName } from '../lib/detect';
import {
  analyzeFiles,
  type ImportFileReport,
  type ImportIssue,
  type ImportProgress,
  type ImportResult,
} from '../lib/importer';
import { INSTAGRAM_DATA_URL } from '../lib/links';
import { type SaveImportOutcome, useAppStore } from '../store/AppStore';

const SAMPLE_ZIP_URL = '/sample/ezunfollow-sample-export.zip';
const ACCEPT = '.zip,.json,.html,.htm,application/zip,application/json,text/html';

type Phase = 'idle' | 'processing' | 'preview' | 'saving' | 'saved';

function SummaryTile({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-soft px-3 py-2.5">
      <dt className="text-xs leading-4 font-medium text-muted">{label}</dt>
      <dd className={cx('tabular mt-0.5 font-bold', muted ? 'text-small text-muted' : 'text-lg text-ink')}>{value}</dd>
    </div>
  );
}

function IssueList({ title, issues, tone }: { title: string; issues: readonly ImportIssue[]; tone: 'pink' | 'soft' }) {
  const { t } = useI18n();
  if (issues.length === 0) return null;
  return (
    <Note
      tone={tone}
      icon={tone === 'pink' ? <CircleAlert size={18} /> : <TriangleAlert size={18} />}
    >
      <p className="font-semibold text-ink">{title}</p>
      <ul className="mt-1 space-y-1">
        {issues.map((issue, index) => (
          <li key={`${issue.code}-${issue.file ?? ''}-${index}`}>
            {issue.file ? <span className="font-medium break-all text-ink">{baseName(issue.file)}: </span> : null}
            {t.importPage.issues[issue.code]}
          </li>
        ))}
      </ul>
    </Note>
  );
}

export function ImportPage() {
  const { t, f, p, num } = useI18n();
  const store = useAppStore();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>('idle');
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [outcome, setOutcome] = useState<SaveImportOutcome | null>(null);

  const stats = useMemo(
    () => (result?.followers && result.following ? computeStats(result.followers, result.following) : null),
    [result],
  );

  const handleFiles = async (files: File[]) => {
    if (files.length === 0 || phase === 'processing' || phase === 'saving') return;
    setPhase('processing');
    setProgress(null);
    setOutcome(null);
    try {
      setResult(await analyzeFiles(files, { onProgress: setProgress }));
      setPhase('preview');
    } catch {
      toast(t.common.error);
      setPhase('idle');
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    void handleFiles(Array.from(event.dataTransfer.files));
  };

  const save = async () => {
    if (!result) return;
    setPhase('saving');
    try {
      setOutcome(await store.saveImport(result));
      setResult(null);
      setPhase('saved');
    } catch {
      toast(t.common.error);
      setPhase('preview');
    }
  };

  const reset = () => {
    setResult(null);
    setOutcome(null);
    setProgress(null);
    setPhase('idle');
  };

  const progressLabel = (() => {
    if (!progress) return t.importPage.processing;
    const file = baseName(progress.file);
    if (progress.stage === 'reading') return f(t.importPage.stageReading, { file });
    if (progress.stage === 'extracting') return f(t.importPage.stageExtracting, { file });
    if (progress.stage === 'parsing') return f(t.importPage.stageParsing, { file });
    return t.importPage.stageDone;
  })();

  const fileResult = (file: ImportFileReport): string => {
    if (file.status === 'error' && file.error) return t.importPage.issues[file.error];
    if (file.status === 'ignored') return file.error ? t.importPage.issues[file.error] : t.importPage.fileIgnored;
    return file.invalid > 0
      ? f(t.importPage.fileOkInvalid, { count: num(file.count), invalid: num(file.invalid) })
      : p(t.importPage.fileOk, file.count);
  };

  const likeCount = result?.interactions?.events.filter((event) => event.kind === 'like').length ?? 0;
  const commentCount = result?.interactions?.events.filter((event) => event.kind === 'comment').length ?? 0;
  const canSave = Boolean(result && (result.canSaveSnapshot || result.interactions));
  const busy = phase === 'processing';

  return (
    <>
      <PageHeader title={t.importPage.title} subtitle={t.importPage.subtitle} />

      {phase === 'idle' ? (
        <Card tone="dark" className="mb-4" aria-labelledby="import-connect-title">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="min-w-0 flex-1 basis-72">
              <h2 id="import-connect-title" className="text-h3 font-semibold text-white">
                {t.importPage.connectTitle}
              </h2>
              <p className="mt-0.5 text-small text-ash">{t.importPage.connectBody}</p>
            </div>
            {/* Tautan biasa ke halaman resmi Instagram: login terjadi di sana, bukan di aplikasi ini. */}
            <a
              href={INSTAGRAM_DATA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={cx(
                'inline-flex h-10 flex-none items-center justify-center gap-2 rounded-lg border border-neon bg-neon px-4 text-sm font-semibold whitespace-nowrap text-ink',
                'transition-colors duration-150 ease-soft hover:bg-ink hover:text-neon',
              )}
            >
              <ExternalLink size={16} aria-hidden="true" />
              {t.importPage.connectAction}{' '}
              <span className="sr-only">({t.common.newTab})</span>
            </a>
          </div>
        </Card>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <div className="min-w-0 space-y-4 lg:col-span-3">
          {phase === 'idle' || phase === 'processing' ? (
            <div
              onDragOver={(event) => {
                event.preventDefault();
                if (!busy) setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              data-testid="dropzone"
              className={cx(
                'flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors duration-150 ease-soft',
                dragOver ? 'border-ink bg-neon-soft' : 'border-line-strong bg-surface',
              )}
            >
              <span
                aria-hidden="true"
                className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-neon"
              >
                <CloudUpload size={28} />
              </span>
              {busy ? (
                <div className="mt-5 w-full max-w-sm" role="status" aria-live="polite">
                  <p className="text-h3 font-semibold text-ink">{t.importPage.processing}</p>
                  <p className="mt-1 mb-3 truncate text-small text-muted">{progressLabel}</p>
                  <ProgressBar value={progress?.fraction ?? 0} label={t.importPage.processing} />
                </div>
              ) : (
                <>
                  <h2 className="mt-5 text-lg font-semibold text-ink">
                    {dragOver ? t.importPage.dropActive : t.importPage.dropTitle}
                  </h2>
                  <p className="mt-1 text-small text-muted">{t.importPage.dropOr}</p>
                  <Button
                    variant="primary"
                    className="mt-3"
                    icon={<FileArchive size={16} aria-hidden="true" />}
                    onClick={() => inputRef.current?.click()}
                  >
                    {t.importPage.chooseFiles}
                  </Button>
                  <p className="mt-4 max-w-sm text-small text-muted">{t.importPage.dropHint}</p>
                </>
              )}
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={ACCEPT}
                tabIndex={-1}
                aria-label={t.importPage.inputLabel}
                className="sr-only"
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = '';
                  void handleFiles(files);
                }}
              />
            </div>
          ) : null}

          {(phase === 'preview' || phase === 'saving') && result ? (
            <Card aria-labelledby="import-preview-title">
              <CardHeader
                id="import-preview-title"
                title={t.importPage.previewTitle}
                description={t.importPage.previewBody}
              />

              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <SummaryTile
                  label={t.importPage.sumFollowers}
                  value={result.followers ? num(result.followers.length) : t.importPage.notFound}
                  muted={!result.followers}
                />
                <SummaryTile
                  label={t.importPage.sumFollowing}
                  value={result.following ? num(result.following.length) : t.importPage.notFound}
                  muted={!result.following}
                />
                <SummaryTile label={t.importPage.sumDuplicates} value={num(result.duplicatesRemoved)} />
                <SummaryTile label={t.importPage.sumInvalid} value={num(result.invalidEntries)} />
                <SummaryTile
                  label={t.importPage.sumLikes}
                  value={result.interactions?.hasLikes ? num(likeCount) : t.importPage.notFound}
                  muted={!result.interactions?.hasLikes}
                />
                <SummaryTile
                  label={t.importPage.sumComments}
                  value={result.interactions?.hasComments ? num(commentCount) : t.importPage.notFound}
                  muted={!result.interactions?.hasComments}
                />
              </dl>

              {stats ? (
                <div className="mt-4">
                  <h3 className="text-small font-semibold text-ink">{t.importPage.derivedTitle}</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    <li>
                      <Badge tone="soft">
                        {t.relation.mutual}: {num(stats.mutual)}
                      </Badge>
                    </li>
                    <li>
                      <Badge tone="dark">
                        {t.relation.notFollowingBack}: {num(stats.notFollowingBack)}
                      </Badge>
                    </li>
                    <li>
                      <Badge tone="outline">
                        {t.relation.notFollowedBack}: {num(stats.notFollowedBack)}
                      </Badge>
                    </li>
                  </ul>
                </div>
              ) : null}

              <div className="mt-4 space-y-3">
                <IssueList title={t.importPage.errorsTitle} issues={result.errors} tone="pink" />
                <IssueList title={t.importPage.warningsTitle} issues={result.warnings} tone="soft" />
                {!result.canSaveSnapshot && (result.followers || result.following) ? (
                  <Note icon={<TriangleAlert size={18} />}>{t.importPage.cannotSaveSnapshot}</Note>
                ) : null}
                {!result.canSaveSnapshot && result.interactions ? (
                  <Note icon={<TriangleAlert size={18} />}>{t.importPage.onlyInteractions}</Note>
                ) : null}
                {!canSave ? <Note icon={<CircleAlert size={18} />}>{t.importPage.nothingToSave}</Note> : null}
              </div>

              {result.files.length > 0 ? (
                <div className="mt-5">
                  <h3 className="text-small font-semibold text-ink">{t.importPage.filesTitle}</h3>
                  <div className="mt-2 overflow-x-auto rounded-xl border border-line">
                    <table className="w-full min-w-[420px] text-left text-small">
                      <thead className="bg-soft text-muted">
                        <tr>
                          <th scope="col" className="px-3 py-2 font-medium">
                            {t.importPage.colFile}
                          </th>
                          <th scope="col" className="px-3 py-2 font-medium">
                            {t.importPage.colKind}
                          </th>
                          <th scope="col" className="px-3 py-2 font-medium">
                            {t.importPage.colResult}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {result.files.map((file, index) => (
                          <tr key={`${file.archive ?? ''}/${file.name}/${index}`}>
                            <th scope="row" className="px-3 py-2 align-top font-medium text-ink">
                              <span className="break-all">{baseName(file.name)}</span>
                              {file.archive ? (
                                <span className="block text-xs font-normal break-all text-muted">
                                  {f(t.importPage.fromArchive, { archive: file.archive })}
                                </span>
                              ) : null}
                            </th>
                            <td className="px-3 py-2 align-top text-body">{t.importPage.kinds[file.kind]}</td>
                            <td className={cx('px-3 py-2 align-top', file.status === 'ok' ? 'text-body' : 'text-muted')}>
                              <span className="flex items-start gap-1.5">
                                {file.status === 'error' ? (
                                  <CircleAlert size={15} aria-hidden="true" className="mt-0.5 flex-none text-ink" />
                                ) : file.status === 'ok' ? (
                                  <CircleCheck size={15} aria-hidden="true" className="mt-0.5 flex-none text-ink" />
                                ) : null}
                                {fileResult(file)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {result.skippedInZip > 0 ? (
                    <p className="mt-2 text-xs leading-4 text-muted">{p(t.importPage.skippedInZip, result.skippedInZip)}</p>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button onClick={reset} disabled={phase === 'saving'}>
                  {t.importPage.discard}
                </Button>
                <Button variant="primary" onClick={() => void save()} disabled={!canSave} loading={phase === 'saving'}>
                  {phase === 'saving' ? t.importPage.saving : t.importPage.save}
                </Button>
              </div>
            </Card>
          ) : null}

          {phase === 'saved' && outcome ? (
            <Card aria-labelledby="import-saved-title">
              <div className="flex items-start gap-4">
                <span
                  aria-hidden="true"
                  className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-neon text-ink ring-1 ring-ink"
                >
                  <CircleCheck size={26} />
                </span>
                <div className="min-w-0" role="status">
                  <h2 id="import-saved-title" className="text-lg font-semibold text-ink">
                    {t.importPage.savedTitle}
                  </h2>
                  <ul className="mt-1 space-y-1 text-sm text-body">
                    {outcome.replacedDemo ? <li>{t.importPage.replacedDemo}</li> : null}
                    {outcome.snapshot === 'saved' ? (
                      <li>
                        {f(t.importPage.savedSnapshot, {
                          followers: num(outcome.followers),
                          following: num(outcome.following),
                        })}
                      </li>
                    ) : null}
                    {outcome.snapshot === 'unchanged' ? <li>{t.importPage.savedUnchanged}</li> : null}
                    {outcome.interactionsSaved ? <li>{t.importPage.savedInteractions}</li> : null}
                  </ul>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <LinkButton to="/" variant="primary" icon={<LayoutDashboard size={16} aria-hidden="true" />}>
                  {t.importPage.goDashboard}
                </LinkButton>
                {store.latest ? (
                  <LinkButton to="/not-following-back" icon={<UserX size={16} aria-hidden="true" />}>
                    {t.importPage.goNotFollowingBack}
                  </LinkButton>
                ) : null}
                <Button variant="ghost" onClick={reset}>
                  {t.importPage.importMore}
                </Button>
              </div>
            </Card>
          ) : null}

          <Note tone="neon" icon={<Lock size={18} />}>
            {t.importPage.privacyNote}
          </Note>
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title={t.importPage.guideTitle} description={t.importPage.guideIntro} />
            <ol className="space-y-3">
              {t.importPage.guideSteps.map((step, index) => (
                <li key={step} className="flex gap-3 text-small text-body">
                  <span
                    aria-hidden="true"
                    className="tabular flex h-6 w-6 flex-none items-center justify-center rounded-full bg-ink text-xs font-bold text-neon"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs leading-4 text-muted">{t.importPage.guideNote}</p>
          </Card>

          <Card>
            <CardHeader title={t.importPage.sampleTitle} description={t.importPage.sampleBody} />
            <div className="flex flex-wrap gap-2">
              <a href={SAMPLE_ZIP_URL} download className={buttonClass('secondary', 'md')}>
                <Download size={16} aria-hidden="true" />
                {t.importPage.sampleDownload}
              </a>
              <DemoButton />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
