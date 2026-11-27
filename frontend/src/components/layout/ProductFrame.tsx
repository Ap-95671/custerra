'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useSession } from '../auth/SessionProvider';
import Icon, { type IconName } from '../common/Icon';
import { useLocale } from '../../lib/i18n/locale';
import { NavigationDrafts } from './NavigationDrafts';

const navigation: { href: string; label: string; icon: IconName }[] = [
  { href: '/map', label: 'Map', icon: 'explore' }, { href: '/routes', label: 'Routes', icon: 'route' },
  { href: '/journeys', label: 'Journeys', icon: 'journey' }, { href: '/alerts', label: 'Alerts', icon: 'bell' },
  { href: '/history', label: 'History', icon: 'history' }, { href: '/insights', label: 'Insights', icon: 'globe' }, { href: '/locations', label: 'Places', icon: 'search' }, { href: '/developer', label: 'Developer', icon: 'code' },
];
const Appearance = createContext<{ theme: string; setTheme: (value: string) => void }>({ theme: 'dark', setTheme: () => {} });
export const useAppearance = () => useContext(Appearance);
let transientTheme = 'dark';
function readAppearance() { try { return localStorage.getItem('custerra.appearance') === 'light' ? 'light' : transientTheme; } catch { return transientTheme; } }
function subscribeAppearance(callback: () => void) { window.addEventListener('custerra-appearance', callback); window.addEventListener('storage', callback); return () => { window.removeEventListener('custerra-appearance', callback); window.removeEventListener('storage', callback); }; }
function subscribeMobile(callback: () => void) { const media=window.matchMedia('(max-width:580px)');media.addEventListener('change',callback);return ()=>media.removeEventListener('change',callback); }
function setTheme(value: string) { transientTheme=value;try { localStorage.setItem('custerra.appearance', value); } catch { /* session-only preference */ } window.dispatchEvent(new Event('custerra-appearance')); }

export default function ProductFrame({ children }: { children: ReactNode }) {
  const path = usePathname(); const session = useSession(); const { t } = useLocale();
  const theme = useSyncExternalStore(subscribeAppearance, readAppearance, () => 'dark');
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const rail = useRef<HTMLElement>(null);
  function dismissMenu() {
    setMenu(false);
    menuButton.current?.focus();
  }
  const mobile = useSyncExternalStore(subscribeMobile, () => window.matchMedia('(max-width:580px)').matches, () => false);
  useEffect(() => {
    if (!menu || !mobile) return;
    rail.current?.querySelector<HTMLAnchorElement>('[aria-current="page"], nav a')?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissMenu();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu, mobile]);
  const publicPage = path === '/' || path === '/login' || path === '/register';
  const active = navigation.find(item => item.href === path || path.startsWith(item.href + '/')
    || (item.href === '/map' && path === '/dashboard') || (item.href === '/insights' && path === '/satellite'));
  return <Appearance.Provider value={{ theme, setTheme }}><div className={publicPage ? 'public-root' : 'operational'} data-theme={theme}>
    <a className="skip-link" href="#main-content">{t('Skip to content')}</a>
    {publicPage ? children : <>
      <aside ref={rail} id="workspace-navigation" className={`app-rail ${menu ? 'rail-expanded' : ''}`} aria-label={t('Application navigation')} inert={mobile && !menu} aria-hidden={mobile && !menu ? true : undefined}>
        <Link className="rail-brand" href="/" aria-label={t('Custerra home')}><Image src="/brand/custerra-logo.jpg" width={36} height={36} alt="" priority/></Link>
        <nav aria-label={t('Explore Custerra')}>{navigation.map(item => <Link href={item.href} key={item.href} className={`rail-link ${active?.href === item.href ? 'is-active' : ''}`} aria-current={active?.href === item.href ? 'page' : undefined} title={t(item.label)} onClick={() => setMenu(false)}><Icon name={item.icon}/><span>{t(item.label)}</span></Link>)}</nav>
        <div className="rail-bottom"><Link className={`rail-link ${path === '/settings' ? 'is-active' : ''}`} href="/settings" aria-label={t('Settings')} title={t('Settings')} aria-current={path === '/settings' ? 'page' : undefined} onClick={() => setMenu(false)}><Icon name="settings"/><span>{t('Settings')}</span></Link><Link className="rail-link" href="/offline.html" title={t('Offline copies')}><Icon name="download"/><span>{t('Offline')}</span></Link></div>
      </aside>
      {menu && mobile && <div className="nav-scrim" aria-hidden="true" onPointerDown={dismissMenu}/>}
      <div className="application-body">
        <header className="workspace-header"><div className="workspace-identity"><button ref={menuButton} className="icon-button mobile-menu" onClick={() => setMenu(!menu)} aria-controls="workspace-navigation" aria-label={t(menu ? 'Close navigation' : 'Open navigation')} aria-expanded={menu}><Icon name={menu ? 'close' : 'menu'}/></button><span className="workspace-wordmark">Custerra<span className="brand-period">.</span></span>{(active || path === '/settings') && <><span className="header-divider"/><span className="workspace-section">{t(active?.label ?? 'Settings')}</span></>}</div>
          <div className="workspace-account"><Link href="/safety" className="workspace-emergency" aria-current={path === '/safety' ? 'page' : undefined} onClick={() => setMenu(false)}>{t('Emergency')}</Link><button className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title={t(theme === 'dark' ? 'Use light appearance' : 'Use dark appearance')} aria-label={t(theme === 'dark' ? 'Use light appearance' : 'Use dark appearance')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18}/></button><Link href="/alerts" className="icon-button" aria-label={t('Notifications')}><Icon name="bell" size={18}/></Link><Link className="account-link" aria-label={session.user ? `Account: ${session.user.username}` : t('Sign in')} href={session.user ? '/settings' : '/login'}><span className="account-avatar" aria-hidden="true"><Icon name="user" size={15}/></span><span>{session.user?.username ?? t('Sign in')}</span></Link></div>
        </header>
        <div className="workspace-content" id="main-content" tabIndex={-1}>
          <NavigationDrafts owner={session.user?.id ?? null}>{children}</NavigationDrafts>
        </div>
        <footer className="workspace-footnote"><Icon name="info" size={13}/><span>{t('For safety decisions, follow local emergency guidance.')}</span></footer>
      </div>
    </>}
  </div></Appearance.Provider>;
}
