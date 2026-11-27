'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '../auth/SessionProvider';
import LoadingState from '../common/LoadingState';
import { useAppearance } from '../layout/ProductFrame';
import { endSession } from '../../lib/api/session';
import { useLocale } from '../../lib/i18n/locale';
import { clearOfflineAccount, STORAGE_KEY } from '../../../public/offline-store.js';
import PrivacyControls from './PrivacyControls';

export default function SettingsWorkspace() {
  const session = useSession();
  const { theme, setTheme } = useAppearance();
  const { locale, setLocale, t } = useLocale();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function clearSession(status: string) {
    setError('');
    setMessage(status);
    try { clearOfflineAccount(localStorage); } catch { setError('Remove your local data in the offline reader.'); }
    await session.refresh();
  }

  async function logout() {
    setBusy(true);
    setError('');
    try {
      await endSession();
      await clearSession('Signed out. Local journey copies removed.');
    } catch {
      setError('Sign-out failed. Please retry.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="feature-page">
    <div className="page-heading"><div><h1>{t('Settings and privacy')}</h1></div></div>
    {message && <p role="status" className="notice">{t(message)}</p>}
    {error && <p role="alert" className="error">{t(error)}</p>}
    <div className="settings-grid">
      <section className="feature-card">
        <h2>{t('Appearance')}</h2>
        <div className="appearance-options">{['dark', 'light'].map(value => <button key={value} className={`theme-choice ${value}`} aria-pressed={theme === value} onClick={() => setTheme(value)}><strong>{t(value === 'dark' ? 'Dark' : 'Light')}</strong></button>)}</div>
        <small>{t('Your appearance preference is stored in this browser.')}</small>
        <label>{t('Language')}<select value={locale} onChange={event => setLocale(event.target.value === 'hi' ? 'hi' : 'en')}><option value="en" lang="en">English</option><option value="hi" lang="hi">हिन्दी</option></select></label>
      </section>
      <section className="feature-card">
        <h2>{t('Account')}</h2>
        {session.loading ? <LoadingState message={t('Checking your session…')} /> : session.user ? <>
          <p>{t('Signed in as')} <strong>{session.user.username}</strong></p>
          <Link className="text-link" href="/organizations">{t('Organizations')}</Link>
          <button disabled={busy} onClick={() => void logout()}>{t('Sign out')}</button>
        </> : <>
          <p>{t(session.error || 'You’re signed out.')}</p>
          <Link className="button" href="/login">{t('Sign in')}</Link>
        </>}
      </section>
      {session.user && <PrivacyControls key={session.user.id} deleted={() => clearSession('Your account was deleted.')} />}
      <section className="feature-card">
        <h2>{t('Saved browser data')}</h2>
        <p>{t('Anyone who uses this browser profile can read its offline journey copies.')}</p>
        <div className="feature-actions">
          <a className="button" href="/offline.html">{t('Manage offline copies')}</a>
          <button onClick={() => {
            try { localStorage.removeItem(STORAGE_KEY); setMessage('Local journey copies removed.'); }
            catch { setError('Browser storage is unavailable.'); }
          }}>{t('Clear local journey copies')}</button>
        </div>
        <p>{t('Intentional offline copies remain accessible when your session expires. Sign-out clears copies in this browser. Use each device to remove its disconnected copies.')}</p>
      </section>
      <section className="feature-card">
        <h2>{t('Notifications & location')}</h2>
        <p>{t('Browser push requires explicit opt-in. Each position update requires a separate action.')}</p>
        <div className="feature-actions">
          <Link className="text-link" href="/alerts">{t('Manage notification preferences')}</Link>
          <Link className="text-link" href="/safety/contacts">{t('Trusted contacts')}</Link>
        </div>
      </section>
    </div>
  </main>;
}
