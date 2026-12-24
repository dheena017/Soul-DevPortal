import React, { useEffect, useRef, useState } from 'react';
import { driveApi, errorCode, errorText } from './driveApi';
import { qrPath } from './driveUtils';
import type { DriveStatus, QrLogin } from './driveTypes';
import { usePageHidden } from './useDriveStatus';
import { CARD, ConfirmDialog, ErrorNote, Field, Icon, PRIMARY, SECONDARY, useAction, useForce } from './driveUi';
import DrivePicker from './DrivePicker';
import { uploads } from './uploadStore';

interface StepProps {
  status: DriveStatus;
  onStatus: (status: DriveStatus) => void;
}

const STEPS = ['Telegram key', 'Sign in', 'Choose a drive'];
const stepOf = (phase: DriveStatus['phase']) => (phase === 'needs_key' ? 0 : phase === 'needs_drive' ? 2 : 1);

function KeyForm({ onStatus }: StepProps) {
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  const { busy, error, setError, run } = useAction();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const id = /^\d+$/.test(apiId.trim()) ? Number(apiId.trim()) : 0;
    const hash = apiHash.trim().toLowerCase();
    if (!Number.isSafeInteger(id) || id <= 0) return setError('The App api_id is a number, without letters or spaces.');
    if (!/^[0-9a-f]{32}$/.test(hash)) return setError('The App api_hash has exactly 32 characters (0-9 and a-f).');
    void run(async () => {
      const next = await driveApi.saveKey(id, hash);
      setApiHash('');
      onStatus(next);
    });
  };

  return (
    <>
      <p className="text-sm text-zinc-300">
        Drive keeps your files in your own Telegram account. Telegram asks every app to use a key, and yours is free.
      </p>
      <ol className="list-decimal pl-5 text-sm text-zinc-300 flex flex-col gap-1.5">
        <li>
          Open{' '}
          <a href="https://my.telegram.org" target="_blank" rel="noreferrer" className="text-white underline hover:text-zinc-300">my.telegram.org</a>{' '}
          and sign in with your phone number.
        </li>
        <li>Choose “API development tools” and fill in the short form. Any app name works.</li>
        <li>Copy the App api_id and App api_hash into the boxes below.</li>
      </ol>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="App api_id" inputMode="numeric" autoComplete="off" required value={apiId} onChange={(e) => setApiId(e.target.value)} />
        <Field
          label="App api_hash"
          type="password"
          autoComplete="off"
          spellCheck={false}
          required
          value={apiHash}
          onChange={(e) => setApiHash(e.target.value)}
          hint="32 characters (0-9 and a-f). It is stored protected on this computer."
        />
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className={`${PRIMARY} self-start`} disabled={busy}>{busy ? 'Checking…' : 'Save and continue'}</button>
      </form>
    </>
  );
}

function SignIn({ onStatus }: StepProps) {
  const [phone, setPhone] = useState('');
  const { busy, error, run } = useAction();
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => onStatus(await driveApi.loginPhone(phone.trim())));
  };
  return (
    <>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Phone number" type="tel" placeholder="+1 555 123 4567" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} hint="Start with + and your country code. Telegram sends you a code." />
        <ErrorNote>{error}</ErrorNote>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className={PRIMARY} disabled={busy || !phone.trim()}>{busy ? 'Please wait…' : 'Send code'}</button>
          <span className="text-xs text-zinc-500">or</span>
          <button type="button" className={SECONDARY} disabled={busy} onClick={() => void run(async () => onStatus(await driveApi.startQr()))}>
            Sign in with a QR code
          </button>
        </div>
      </form>
    </>
  );
}

/** One secret at a time: emptied as soon as it is sent. */
function SecretForm({ status, onStatus, kind }: StepProps & { key?: string; kind: 'code' | 'password' }) {
  const [value, setValue] = useState('');
  const { busy, error, run } = useAction();
  const isCode = kind === 'code';
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const secret = isCode ? value.trim() : value;
    setValue('');
    void run(async () => onStatus(await (isCode ? driveApi.loginCode(secret) : driveApi.loginPassword(secret))));
  };
  return (
    <>
      <p className="text-sm text-zinc-300">
        {status.message ||
          (isCode
            ? 'Telegram sent you a login code. Look in your Telegram app first, then in your SMS messages.'
            : 'Your account has two-step verification. Enter that Telegram password.')}
      </p>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {isCode ? (
          <Field key="code" label="Login code" inputMode="numeric" autoComplete="one-time-code" autoFocus required value={value} onChange={(e) => setValue(e.target.value)} />
        ) : (
          <Field key="password" label="Two-step verification password" type="password" autoComplete="current-password" autoFocus required value={value} onChange={(e) => setValue(e.target.value)} hint="Used once to sign in. It is not saved." />
        )}
        <ErrorNote>{error}</ErrorNote>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={PRIMARY} disabled={busy || !value}>{busy ? 'Checking…' : 'Continue'}</button>
          <CancelLogin onStatus={onStatus} disabled={busy} />
        </div>
      </form>
    </>
  );
}

function CancelLogin({ onStatus, disabled }: { onStatus: StepProps['onStatus']; disabled?: boolean }) {
  const { busy, error, run } = useAction();
  return (
    <>
      <button type="button" className={SECONDARY} disabled={busy || disabled} onClick={() => void run(async () => onStatus(await driveApi.loginCancel()))}>
        Start again
      </button>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}

function QrStep({ onStatus, onRefresh }: StepProps & { onRefresh: () => void }) {
  const [qr, setQr] = useState<QrLogin | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const hidden = usePageHidden();
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;

  useEffect(() => {
    if (hidden || busy) return;
    const stop = new AbortController();
    let timer = 0;
    const poll = async () => {
      try {
        const next = await driveApi.readQr(stop.signal);
        if (stop.signal.aborted) return;
        setQr(next);
        setProblem(null);
        if (next.status === 'done' || next.status === 'password_needed') refresh.current();
        if (next.status === 'error') return;
      } catch (err) {
        if (stop.signal.aborted || errorCode(err) === 'cancelled') return;
        setProblem(errorText(err));
      }
      timer = window.setTimeout(poll, 2000);
    };
    void poll();
    return () => {
      stop.abort();
      window.clearTimeout(timer);
    };
  }, [hidden, busy]);

  const drawing = qr?.status === 'waiting' && qr.matrix ? qrPath(qr.matrix) : null;
  return (
    <>
      <p className="text-sm text-zinc-300">On your phone, open Telegram, go to Settings, Devices, then “Link Desktop Device”, and scan this code.</p>
      <div className="w-full max-w-[260px] aspect-square self-center rounded-xl overflow-hidden bg-white flex items-center justify-center">
        {drawing ? (
          <svg viewBox={`0 0 ${drawing.size} ${drawing.size}`} shapeRendering="crispEdges" className="w-full h-full" role="img" aria-label="QR code to sign in to Telegram">
            <rect width={drawing.size} height={drawing.size} fill="#ffffff" />
            <path d={drawing.path} fill="#000000" />
          </svg>
        ) : (
          <span className="text-xs text-zinc-600" role="status">
            {qr?.status === 'error' ? 'No code' : qr?.status === 'done' ? 'Signed in' : 'Getting a code…'}
          </span>
        )}
      </div>
      <ErrorNote>{error || problem || (qr?.status === 'error' && (qr.message || 'The QR sign-in stopped.'))}</ErrorNote>
      <div className="flex flex-wrap gap-2">
        {qr?.status === 'error' && (
          <button
            type="button"
            className={PRIMARY}
            disabled={busy}
            onClick={() =>
              void run(async () => {
                setQr(null);
                onStatus(await driveApi.startQr());
              })
            }
          >
            New code
          </button>
        )}
        <CancelLogin onStatus={onStatus} disabled={busy} />
      </div>
    </>
  );
}

export function AccountActions({ status, onStatus }: StepProps) {
  const [ask, setAsk] = useState<'logout' | 'key' | null>(null);
  const { busy, error, setError, run } = useAction();
  const { attempt, dialog } = useForce();

  const confirm = async () => {
    const ok = await run(async () => {
      onStatus(await uploads.leaveDrive<DriveStatus>(() => attempt(ask === 'key' ? driveApi.removeKey : driveApi.logout)));
    });
    if (ok) setAsk(null);
  };
  const open = (which: 'logout' | 'key') => {
    setError(null);
    setAsk(which);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {status.account && <button type="button" className={SECONDARY} onClick={() => open('logout')}>Sign out</button>}
      {status.api_key_saved && status.api_key_source !== 'env' && <button type="button" className={SECONDARY} onClick={() => open('key')}>Remove Telegram key</button>}
      {ask && (
        <ConfirmDialog
          title={ask === 'key' ? 'Remove the Telegram key?' : 'Sign out of Telegram?'}
          confirmLabel={ask === 'key' ? 'Remove key' : 'Sign out'}
          onConfirm={() => void confirm()}
          onClose={() => setAsk(null)}
          busy={busy}
          error={error}
        >
          <p>
            {ask === 'key'
              ? 'This signs you out and forgets the api_id and api_hash on this computer.'
              : 'This portal forgets your session. Running uploads stop.'}
          </p>
          <p>Your files stay in Telegram. Sign in again to see them.</p>
        </ConfirmDialog>
      )}
      {dialog}
    </div>
  );
}

export default function SetupSteps({ status, onStatus, onRefresh }: StepProps & { onRefresh: () => void }) {
  const { phase } = status;
  const step = stepOf(phase);
  const props = { status, onStatus };
  const heading = {
    needs_key: 'Connect your Telegram account',
    signed_out: 'Sign in to Telegram',
    code_sent: 'Enter the login code',
    password_needed: 'Enter your Telegram password',
    qr: 'Scan the QR code',
    needs_drive: 'Choose where your files go',
  }[phase as string];

  return (
    <section className={`${CARD} w-full max-w-xl mx-auto p-5 sm:p-6 flex flex-col gap-5`} aria-label="Drive setup">
      <ol className="flex items-start gap-2">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className="flex-1 min-w-0 flex flex-col gap-2">
            <span className={`h-1 rounded-full ${i < step ? 'bg-emerald-400' : i === step ? 'bg-white' : 'bg-white/[0.1]'}`} aria-hidden="true" />
            <span className={`flex items-center gap-1.5 text-xs ${i === step ? 'font-bold text-white' : i < step ? 'text-emerald-300' : 'text-zinc-500'}`}>
              {i < step ? <Icon name="check" className="w-3.5 h-3.5" /> : <span className="tabular-nums">{i + 1}.</span>}
              <span className="min-w-0">{label}</span>
              {i < step && <span className="sr-only">(done)</span>}
            </span>
          </li>
        ))}
      </ol>
      <h2 className="text-lg font-bold text-white">{heading}</h2>
      {status.api_key_saved && phase !== 'needs_key' && (
        <div
          role="status"
          className="inline-flex flex-wrap items-center gap-2 self-start px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-xs text-emerald-200"
        >
          <Icon name="check" className="w-3.5 h-3.5 text-emerald-300" />
          <span>
            {status.api_key_source === 'env'
              ? 'Telegram API key loaded from environment'
              : 'Telegram API key saved on this computer'}
            {status.api_id_hint ? ` (api_id ${status.api_id_hint})` : ''}
          </span>
        </div>
      )}
      {status.message && (phase === 'signed_out' || phase === 'needs_key' || phase === 'needs_drive') && (
        <p role="status" className="text-xs text-amber-200">{status.message}</p>
      )}
      {phase === 'needs_key' && <KeyForm {...props} />}
      {phase === 'signed_out' && <SignIn {...props} />}
      {phase === 'code_sent' && <SecretForm key="code" {...props} kind="code" />}
      {phase === 'password_needed' && <SecretForm key="password" {...props} kind="password" />}
      {phase === 'qr' && <QrStep {...props} onRefresh={onRefresh} />}
      {phase === 'needs_drive' && <DrivePicker onStatus={onStatus} />}
      {(phase === 'signed_out' || phase === 'needs_drive') && (
        <div className="pt-4 border-t border-white/[0.07]"><AccountActions {...props} /></div>
      )}
    </section>
  );
}
