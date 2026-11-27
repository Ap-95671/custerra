import Link from 'next/link';

export default function NotFound() {
  return <main className="feature-page not-found">
    <div className="page-heading"><h1>Page not found</h1></div>
    <p>This page may have moved. You can open the hazard map or return to Custerra’s home page.</p>
    <div className="feature-actions">
      <Link href="/map" className="button primary">Open hazard map</Link>
      <Link href="/" className="button">Custerra home</Link>
    </div>
  </main>;
}
