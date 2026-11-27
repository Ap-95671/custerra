"use client";
import { Fragment, createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { readSession, SESSION_EXPIRED, type Identity } from '../../lib/api/session';
import { bindOfflineAccount, OFFLINE_ACCOUNT_KEY } from '../../../public/offline-store.js';
import { useLocale } from '../../lib/i18n/locale';
import LoadingState from '../common/LoadingState';

function bindOfflineCopies(identity: Identity | null) {
  if (!identity) return;
  try { bindOfflineAccount(localStorage, identity.id); } catch { /* Browser storage may be disabled. */ }
}
const Context = createContext<{ user: Identity | null; loading: boolean; error: string; refresh: () => Promise<void> }>({ user: null, loading: true, error: '', refresh: async () => {} });
export function SessionProvider({ children }: { children: ReactNode }) {
  const generation = useRef(0);
  const [user, setUser] = useState<Identity | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  async function refresh() { const version = ++generation.current; setLoading(true); setError(''); try { const identity = await readSession(); if (generation.current === version) { bindOfflineCopies(identity); setUser(identity); } } catch { if (generation.current === version) { setUser(null); setError('Account service unavailable. Retry when connected.'); } } finally { if (generation.current === version) setLoading(false); } }
  useEffect(() => {
    const controller = new AbortController(); const version = ++generation.current;
    readSession(controller.signal).then(identity => { if (!controller.signal.aborted && generation.current === version) { bindOfflineCopies(identity); setUser(identity); } }).catch(() => { if (!controller.signal.aborted && generation.current === version) setError('Account service unavailable. Retry when connected.'); }).finally(() => { if (!controller.signal.aborted && generation.current === version) setLoading(false); });
    const expired = () => { generation.current++; setLoading(false); setUser(null); setError('Your session has ended. Sign in again to access saved data.'); };
    const switchedAccount = (event: StorageEvent) => {
      // Other open tabs must release the previous account's private view.
      if (event.key === OFFLINE_ACCOUNT_KEY && event.oldValue !== null && event.oldValue !== event.newValue) expired();
    };
    window.addEventListener(SESSION_EXPIRED, expired);
    window.addEventListener('storage', switchedAccount);
    return () => {
      controller.abort();
      window.removeEventListener(SESSION_EXPIRED, expired);
      window.removeEventListener('storage', switchedAccount);
    };
  }, []);
  return <Context.Provider value={{ user, loading, error, refresh }}>{children}</Context.Provider>;
}
export function useSession() { return useContext(Context); }
export function SessionGate({ children }: { children: ReactNode }) {
  const session = useSession();
  const { t } = useLocale();
  if (session.loading) return <LoadingState message={t('Checking your session…')}/>;
  if (!session.user) return <section className="feature-card"><h2>{t('Sign in to continue')}</h2><p>{t(session.error || 'Access your private account and saved data.')}</p><div className="feature-actions"><a className="button primary" href="/login">{t('Sign in')}</a><a className="button" href="/register">{t('Create an account')}</a></div>{session.error && <button onClick={() => void session.refresh()}>{t('Retry account connection')}</button>}</section>;
  return <Fragment key={session.user.id}>{children}</Fragment>;
}
