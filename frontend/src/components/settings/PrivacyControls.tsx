'use client';

import { useState, type FormEvent } from 'react';
import { privateRequest } from '../../lib/api/privateApi';
import { useLocale } from '../../lib/i18n/locale';

type Action = 'download' | 'history' | 'delete';
const requests = {
  download: ['export', 'GET'],
  history: ['location-history', 'DELETE'],
  delete: ['delete', 'POST'],
} as const;

export default function PrivacyControls({ deleted }: { deleted: () => Promise<void> }) {
  const { t } = useLocale();
  const [confirmation, setConfirmation] = useState<Action>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function run(action: Action, password?: string) {
    setBusy(true);
    setStatus('');
    setError('');
    try {
      const [endpoint, method] = requests[action];
      const response = await privateRequest(`auth/account/${endpoint}`, method, password === undefined ? undefined : { password });
      if (!response.ok) {
        throw new Error(response.status === 403 && action === 'delete'
          ? 'Check your password and refresh the page before retrying.' : 'Account privacy request failed.');
      }
      setConfirmation(undefined);
      if (action === 'download') {
        const data = await response.blob();
        const href = URL.createObjectURL(data);
        const link = document.createElement('a');
        link.href = href;
        link.download = 'custerra-account.json';
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
      } else if (action === 'history') {
        setStatus('Location history cleared.');
      } else {
        await deleted();
      }
    } catch (failure) {
      setError(failure instanceof Error && failure.name === 'Error' ? failure.message : 'Account privacy request failed.');
    } finally {
      setBusy(false);
    }
  }

  function submitDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = String(new FormData(form).get('password'));
    form.reset();
    void run('delete', password);
  }

  return <section className="feature-card">
    <h2>{t('Privacy controls')}</h2>
    <p>{t('Download your saved journeys, places, searches and account records as JSON.')}</p>
    <div className="feature-actions">
      <button disabled={busy} onClick={() => void run('download')}>{t('Download personal data')}</button>
      <button disabled={busy} onClick={() => setConfirmation('history')}>{t('Clear location history')}</button>
      <button disabled={busy} onClick={() => setConfirmation('delete')}>{t('Delete account')}</button>
    </div>
    {confirmation === 'history' && <>
      <p>{t('Clear saved journey positions and place check history. Saved places and routes stay available.')}</p>
      <div className="feature-actions">
        <button disabled={busy} onClick={() => void run('history')}>{t('Clear location history now')}</button>
        <button disabled={busy} onClick={() => setConfirmation(undefined)}>{t('Cancel')}</button>
      </div>
    </>}
    {confirmation === 'delete' && <form onSubmit={submitDeletion}>
      <p>{t('Permanently delete your account and its data. Enter your password to confirm.')}</p>
      <p>{t('Deleting your account also deletes organizations you own. Transfer ownership first to keep a team workspace available.')}</p>
      <fieldset disabled={busy}>
        <label>{t('Password')}<input type="password" name="password" required maxLength={72} autoComplete="current-password" /></label>
        <div className="feature-actions">
          <button>{t('Confirm account deletion')}</button>
          <button type="button" onClick={() => setConfirmation(undefined)}>{t('Cancel')}</button>
        </div>
      </fieldset>
    </form>}
    {status && <p role="status" className="notice">{t(status)}</p>}
    {error && <p role="alert" className="error">{t(error)}</p>}
  </section>;
}
