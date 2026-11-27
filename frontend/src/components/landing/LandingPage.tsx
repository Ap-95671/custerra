'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Icon from '../common/Icon';
import Brand from '../layout/Brand';

const archiveDate = '4 November 2026';
const chapters = [
  { name: 'Hazard map', title: 'Check hazards near a place', text: 'Search for a town or choose a point on the map. Set a radius and date range, then open a report to see its source and timestamp.', image: 'v3-explorer.jpg', alt: 'Custerra’s hazard map with nearby earthquake observations and a selected report.', caption: 'USGS earthquake observations', href: '/map', link: 'Open hazard map' },
  { name: 'Source timeline', title: 'See when a report changed', text: 'Browse U.S. weather alerts and curated NASA event records by date. See when each report was issued, updated and retrieved.', image: 'v3-timeline.jpg', alt: 'The timeline beside a selected report and its source information.', caption: 'NWS California and NASA EONET', href: '/insights', link: 'Open source timeline' },
  { name: 'Route planning', title: 'Check reports along a drive', text: 'Choose a start and destination. See nearby reports along the route and compare alternatives when the routing provider returns them.', image: 'v3-route.jpg', alt: 'Custerra’s driving route planner displaying the Berlin–Potsdam route.', caption: 'Berlin to Potsdam driving route, OSRM', href: '/routes', link: 'Plan a route' },
  { name: 'Saved journeys', title: 'Check for changes on a saved journey', text: 'Run a check on an active journey and review what changed, which sources responded and when they last reported. Save a copy to read offline.', image: 'v3-monitor.jpg', alt: 'An active journey in Custerra with monitoring controls and source timestamps.', caption: 'Berlin to Potsdam walkthrough using a test account', date: '18 November 2026', href: '/journeys', link: 'Open journeys' },
  { name: 'Earthquake history', title: 'Review the earthquake record', text: 'Search the USGS catalog by date, distance and magnitude. Review how many earthquakes the catalog returned and where they occurred.', image: 'v3-history.jpg', alt: 'The earthquake explorer displaying USGS catalog results and magnitude distribution.', caption: 'USGS earthquake catalog, San Francisco area', date: '18 November 2026', href: '/history', link: 'Open earthquake history' },
];

const publicLinks = [
  { href: '#product', label: 'Product' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#sources', label: 'Data sources' },
  { href: '/developer', label: 'Developers' },
];

function closeMenu(event: React.MouseEvent<HTMLAnchorElement>) {
  event.currentTarget.closest('details')?.removeAttribute('open');
}

export default function LandingPage() {
  const [chapter, setChapter] = useState(0);
  const current = chapters[chapter];
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const disclosure = menu.current;
    function dismiss(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !disclosure?.open) return;
      disclosure.open = false;
      disclosure.querySelector('summary')?.focus();
    }
    disclosure?.addEventListener('keydown', dismiss);
    return () => disclosure?.removeEventListener('keydown', dismiss);
  }, []);
  return <>
    <header className="public-header">
      <Brand/>
      <nav className="public-links" aria-label="Public navigation">
        {publicLinks.map(link => <Link key={link.href} href={link.href}>{link.label}</Link>)}
      </nav>
      <div className="public-actions">
        <Link className="login-link" href="/login">Sign in</Link>
        <Link className="button button-dark public-launch" href="/map">Open app</Link>
        <details ref={menu} className="public-mobile-nav">
          <summary aria-label="Public menu"><Icon name="menu" size={20}/></summary>
          <nav aria-label="Mobile public navigation">
            {publicLinks.map(link => <Link key={link.href} href={link.href} onClick={closeMenu}>{link.label}</Link>)}
            <Link href="/login" onClick={closeMenu}>Sign in</Link>
            <Link href="/map" onClick={closeMenu}>Open app</Link>
          </nav>
        </details>
      </div>
    </header>
    <main className="landing-main" id="main-content" tabIndex={-1}>
      <section className="landing-hero">
        <h1>Know what’s happening<br className="hero-break"/> where you’re headed</h1>
        <div className="hero-summary">
          <p>See reported natural hazards near a place or along a drive. Check when a report was issued, what area it covers and who published it.</p>
          <div className="hero-actions">
            <Link href="/map" className="button button-dark">Open hazard map</Link>
            <a href="#how-it-works" className="button hero-secondary">How it works</a>
          </div>
        </div>
      </section>
      <section id="product" className="product-introduction" aria-label="Custerra product preview">
        <figure className="product-preview">
          <Link href="/map" className="hero-product-capture" aria-label="Open the hazard map shown in this preview">
            <Image src="/product/v3-explorer.jpg" width={1440} height={1000} alt="Custerra’s hazard map showing earthquake observations near San Francisco and the selected USGS report." priority unoptimized/>
          </Link>
          <figcaption className="image-provenance"><strong>San Francisco hazard map</strong><span>Screenshot from {archiveDate}. USGS earthquake observations. © OpenStreetMap contributors.</span></figcaption>
        </figure>
      </section>
      <section id="how-it-works" className="workflow-story">
        <div className="section-intro"><h2>From checking a place to following a journey</h2></div>
        <div className="workflow-layout">
          <div className="chapter-list" role="tablist" aria-label="Product workflow">
            {chapters.map((item, index) => <button key={item.name} id={`chapter-${index}`} role="tab"
              aria-selected={chapter === index} aria-controls="chapter-panel" tabIndex={chapter === index ? 0 : -1}
              className={chapter === index ? 'active' : ''} onClick={() => setChapter(index)}
              onKeyDown={event => {
                const deltas: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
                const delta = deltas[event.key];
                if (delta === undefined && event.key !== 'Home' && event.key !== 'End') return;
                event.preventDefault();
                const last = chapters.length - 1;
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? last : (index + delta + chapters.length) % chapters.length;
                setChapter(next);
                document.getElementById(`chapter-${next}`)?.focus();
              }}>
              <span>{item.name}</span>
            </button>)}
          </div>
          <div id="chapter-panel" className="chapter-panel" role="tabpanel" aria-labelledby={`chapter-${chapter}`}>
            <div className="chapter-content" key={current.name}>
              <div className="chapter-copy"><h3>{current.title}</h3><p>{current.text}</p><Link href={current.href} className="text-link">{current.link}</Link></div>
              <figure className="chapter-figure">
                <div className="chapter-capture"><Image src={`/product/${current.image}`} width={1440} height={1000} unoptimized alt={current.alt}/></div>
                <figcaption className="caption">Screenshot from {current.date ?? archiveDate}. {current.caption}. © OpenStreetMap contributors.</figcaption>
              </figure>
            </div>
          </div>
        </div>
      </section>
      <section id="sources" className="evidence-story">
        <div className="evidence-heading">
          <h2>Where the data comes from</h2>
          <p>Reports show who published them, when they were issued and where coverage applies. Missing reports don’t establish safety.</p>
        </div>
        <dl className="evidence-taxonomy">
          <div><dt>Earthquakes and thermal detections</dt><dd>USGS reports earthquakes. NASA FIRMS reports satellite heat detections, which can have causes other than wildfires.</dd></div>
          <div><dt>Official warnings</dt><dd>Active National Weather Service products cover California. Custerra shows the source’s instructions and any supplied warning boundaries.</dd></div>
          <div><dt>Advisories and event records</dt><dd>Selected GDACS reports and NASA EONET event records show the source’s classification and geographic coverage.</dd></div>
          <div><dt>Weather and experimental indicators</dt><dd>Open-Meteo provides modeled weather. Custerra’s activity and proximity indicators describe retrieved evidence. These indicators don’t establish travel safety.</dd></div>
        </dl>
      </section>
    </main>
    <footer className="public-footer">
      <div><Brand/></div>
      <nav aria-label="Footer navigation"><Link href="/map">Hazard map</Link><Link href="/routes">Route planner</Link><Link href="/developer">Developer API</Link><a href="https://github.com/Ap-95671/custerra#readme" target="_blank" rel="noreferrer">Documentation <Icon name="external" size={12}/></a></nav>
      <p>Custerra is an experimental tool. Follow instructions from local authorities and emergency services.</p>
      <span>© {new Date().getFullYear()} Custerra</span>
    </footer>
  </>;
}
