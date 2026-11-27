"use client";
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useLocale } from '../../lib/i18n/locale';
import Brand from '../layout/Brand';
import { authenticate } from '../../lib/api/session';
import { useSession } from './SessionProvider';
export default function AccountForm({ register = false }: { register?: boolean }) {
  const { t } = useLocale();
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);const session=useSession();const router=useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError('');const form=event.currentTarget;const data=new FormData(form);
    try { await authenticate(String(data.get('username')),String(data.get('password')),register);form.reset();await session.refresh();router.replace('/routes'); }
    catch(e) { setError(e instanceof Error ? e.message : 'Account request failed.'); }
    finally { setBusy(false); }
  }
  return <div className="account-page"><header className="account-header"><Brand/><Link href="/map">{t('Open hazard map')}</Link></header><main id="main-content" className="account-layout" tabIndex={-1}><div className="account-form-column"><h1>{t(register ? 'Create your Custerra account' : 'Sign in to Custerra')}</h1><p>{t(register ? 'Create an account to save journeys, places and earthquake searches.' : 'Access your saved journeys, places and earthquake searches.')}</p>
    <form className="feature-card" onSubmit={submit}><fieldset disabled={busy}>
      <label>{t('Username')}<input name="username" required minLength={3} maxLength={40} pattern="[a-zA-Z0-9_]+" autoComplete="username" autoCapitalize="none"/></label>
      <label>{t('Password')}<input name="password" type="password" required minLength={register ? 12 : 1} maxLength={72} autoComplete={register ? 'new-password' : 'current-password'}/></label>
      {register && <p>{t('Use 3–40 letters, digits or underscores for your username. Passwords need at least 12 characters and at most 72 UTF-8 bytes. Account recovery is not available yet; keep your password in a password manager.')}</p>}
      <button className="primary">{t(busy ? 'Please wait…' : register ? 'Create account' : 'Sign in')}</button></fieldset></form>
    {error && <p role="alert">{t(error)}</p>}<a href={register ? '/login' : '/register'}>{t(register ? 'Already have an account? Sign in' : 'Create an account')}</a></div></main></div>;
}
