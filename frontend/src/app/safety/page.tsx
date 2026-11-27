import type { Metadata } from 'next';
import Link from 'next/link';
import reference from '../../../public/emergency-reference.json';
import EmergencyActions from '../../components/safety/EmergencyActions';
import SafetyText from '../../components/safety/SafetyText';
import OfficialWarnings from '../../components/safety/OfficialWarnings';

export const metadata: Metadata = { title: 'Emergency help | Custerra' };

type Contact = (typeof reference.contacts)[number];

function EmergencyContact({ contact }: { contact: Contact }) {
  return <section className="feature-card" aria-label={contact.country}>
    <h2>{contact.country}</h2>
    <a className="button primary emergency-call" href={'tel:' + contact.number}><SafetyText message="Call" /> {contact.number}</a>
    <p><a href={contact.source}>{contact.agency}</a></p>
  </section>;
}

export default function SafetyPage() {
  return <main className="feature-page emergency-page">
    <div className="page-heading"><h1><SafetyText message="Emergency help" /></h1></div>
    <p>If you need immediate help, call the emergency service for the country you are in. Calls go through your device’s phone service.</p>
    <div className="emergency-contacts">
      {reference.contacts.slice(0, 2).map(contact => <EmergencyContact key={contact.country} contact={contact}/>)}
    </div>
    <details className="feature-card">
      <summary><SafetyText message="More emergency numbers" /></summary>
      <div className="emergency-contacts">
        {reference.contacts.slice(2).map(contact => <EmergencyContact key={contact.country} contact={contact}/>)}
      </div>
    </details>
    <p className="timestamp">Emergency references checked <time dateTime={reference.reviewedOn}>
      {new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(reference.reviewedOn))}
    </time>.</p>
    <OfficialWarnings/>
    <EmergencyActions/>
    <p><Link className="button" href="/safety/contacts"><SafetyText message="Trusted contacts" /></Link></p>
    <section className="feature-card" aria-labelledby="emergency-directories">
      <h2 id="emergency-directories">Official directories and road closures</h2>
      <p>Confirm shelter and facility availability with the responsible agency before travelling.</p>
      <ul>
        <li>United States · Text <strong>SHELTER</strong> and your ZIP code to <strong>43362</strong> to look up open shelters. <a href="https://www.fema.gov/print/pdf/node/333234">FEMA instructions</a></li>
        <li><a href="https://www.medicare.gov/care-compare/?providerType=Hospital">United States · Medicare hospital directory</a></li>
        <li><a href="https://quickmap.dot.ca.gov/">California · Caltrans traffic and closures</a></li>
      </ul>
    </section>
    <section className="feature-card" aria-labelledby="emergency-guidance">
      <h2 id="emergency-guidance">Hazard guidance</h2>
      {reference.guidance.map(item => <div key={item.hazard}><h3 lang="en">{item.hazard}</h3><p lang="en">{item.action} <a href={item.source}>{item.agency}</a></p></div>)}
      <a href="https://sachet.ndma.gov.in/DosDont">India · NDMA hazard guidance</a>
    </section>
  </main>;
}
