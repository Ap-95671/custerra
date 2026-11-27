const status = document.getElementById('reference-status');

function sourcedLink(href, label) {
  const link = document.createElement('a');
  link.href = href;
  link.textContent = label;
  return link;
}

function appendContact(target, contact) {
  const country = document.createElement('h3');
  country.textContent = contact.country;
  const call = sourcedLink('tel:' + contact.number, 'Call ' + contact.number);
  call.className = 'emergency-call';
  const attribution = document.createElement('p');
  attribution.append(sourcedLink(contact.source, contact.agency));
  target.append(country, call, attribution);
}

try {
  const response = await fetch('/emergency-reference.json');
  if (!response.ok) throw new Error('Reference unavailable');
  const reference = await response.json();
  const contacts = document.getElementById('emergency-contacts');
  const moreContacts = document.getElementById('more-emergency-contacts');
  for (const contact of reference.contacts.slice(0, 2)) appendContact(contacts, contact);
  for (const contact of reference.contacts.slice(2)) appendContact(moreContacts, contact);
  const date = document.createElement('time');
  date.dateTime = reference.reviewedOn;
  date.textContent = new Date(reference.reviewedOn).toLocaleDateString(undefined, { dateStyle: 'long', timeZone: 'UTC' });
  document.getElementById('reference-date').append('Emergency references checked ', date, '.');

  const guidance = document.getElementById('hazard-guidance');
  for (const item of reference.guidance) {
    const heading = document.createElement('h3');
    heading.textContent = item.hazard;
    const action = document.createElement('p');
    action.append(item.action + ' ', sourcedLink(item.source, item.agency));
    guidance.append(heading, action);
  }
  status.textContent = '';
} catch {
  status.textContent = 'Emergency reference unavailable. Reconnect and save it from Emergency help.';
}
