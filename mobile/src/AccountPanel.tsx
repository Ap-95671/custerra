import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { origin, point } from './hazards';
import { endDeviceSession, MobileApiError, parseSession, request, type SessionTokens } from './session';

const storageKey = 'custerra.mobile.session.v1';
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
type Section = 'Places' | 'Journeys' | 'Family' | 'Community' | 'Privacy';
type Journey = { id: string; name: string; status: string; lastAttemptAt?: string };
type Place = { id: string; name: string };
type Contact = { id: string; username: string; status: string; incoming: boolean };
type Identity = { id: string; username: string };
type Preferences = { enabled: boolean; pushEnabled: boolean; hazardTypes: string[]; minimumSeverity: string; includeUnknown: boolean };
type Report = { id: string; category: string; status: string };
type Planned = { geometry: string; distanceKm: number; durationSeconds: number };
const emptyFields = { origin: '', destination: '', name: '', placeName: '', placeCoordinates: '',
  reportLocation: '', description: '', contact: '' };

function coordinate(value: string) {
  const [lat, lon, extra] = value.split(',');
  return !lat?.trim() || !lon?.trim() || extra !== undefined ? undefined : point(Number(lat), Number(lon));
}

function Button({ title, action, disabled }: { title: string; action: () => void; disabled?: boolean }) {
  return <Pressable onPress={action} accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
    style={[styles.button, disabled && styles.inactive]}><Text style={styles.buttonText}>{title}</Text></Pressable>;
}

export default function AccountPanel({ t }: { t: (value: string) => string }) {
  const token = useRef<SessionTokens | undefined>(undefined);
  const inFlight = useRef(false);
  const [identity, setIdentity] = useState<Identity>();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [section, setSection] = useState<Section>('Places');
  const [places, setPlaces] = useState<Place[]>([]);
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [preferences, setPreferences] = useState<Preferences>();
  const [fields, setFields] = useState(emptyFields);
  const [plan, setPlan] = useState<Planned>();
  const endpoint = () => origin(process.env.EXPO_PUBLIC_CUSTERRA_API_ORIGIN ?? process.env.EXPO_PUBLIC_CUSTERRA_ORIGIN, __DEV__);

  function field(key: keyof typeof fields, value: string) {
    setFields(previous => ({ ...previous, [key]: value }));
    if (key === 'origin' || key === 'destination') setPlan(undefined);
  }

  function clearAccount() {
    token.current = undefined;
    setIdentity(undefined);
    setUsername('');
    setPassword('');
    setSection('Places');
    setPlaces([]);
    setJourneys([]);
    setContacts([]);
    setReports([]);
    setPreferences(undefined);
    setPlan(undefined);
    setFields(emptyFields);
  }

  async function persist(base: string, next: SessionTokens) {
    try {
      await SecureStore.setItemAsync(storageKey, JSON.stringify({ origin: base, refreshToken: next.refreshToken }), options);
    } catch (failure) {
      await request(base, 'auth/native/revoke', 'POST', { refreshToken: next.refreshToken }).catch(() => {});
      throw failure;
    }
    token.current = next;
  }

  async function refresh(base: string, refreshToken: string) {
    try {
      const next = parseSession(await request(base, 'auth/native/refresh', 'POST', { refreshToken }));
      await persist(base, next);
      return next;
    } catch (failure) {
      if (failure instanceof MobileApiError && failure.status === 401) {
        clearAccount();
        await SecureStore.deleteItemAsync(storageKey, options);
      }
      throw failure;
    }
  }

  async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const base = endpoint();
    if (!token.current) throw new Error('Sign-in required');
    let current = token.current;
    if (Date.parse(current.accessUntil) - Date.now() < 20_000) current = await refresh(base, current.refreshToken);
    try { return await request<T>(base, path, method, body, current.accessToken); }
    catch (failure) {
      if (!(failure instanceof MobileApiError) || failure.status !== 401) throw failure;
      const next = await refresh(base, current.refreshToken);
      return request<T>(base, path, method, body, next.accessToken);
    }
  }

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try { await action(); }
    catch { setMessage('The account request could not be completed. Check your connection and session.'); }
    finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function load(next: Section) {
    setSection(next);
    if (next === 'Places') setPlaces(await call<Place[]>('locations'));
    if (next === 'Journeys') setJourneys(await call<Journey[]>('journeys'));
    if (next === 'Family') setContacts(await call<Contact[]>('family/contacts'));
    if (next === 'Community') setReports(await call<Report[]>('community/reports'));
    if (next === 'Privacy') setPreferences(await call<Preferences>('notifications/preferences'));
  }

  async function signedIn() {
    setIdentity(await call<Identity>('auth/me'));
    await load('Places');
  }

  function input(key: keyof typeof fields, placeholder: string, maxLength = 120) {
    return <TextInput style={styles.input} value={fields[key]} onChangeText={value => field(key, value)}
      placeholder={t(placeholder)} accessibilityLabel={t(placeholder)} autoCapitalize="none" maxLength={maxLength} editable={!busy} />;
  }

  const labels: Record<string,string> = {
    ACTIVE: 'Active', PAUSED: 'Paused', PLANNED: 'Planned', COMPLETED: 'Completed', CANCELLED: 'Cancelled',
    ACCEPTED: 'Accepted', PENDING: 'Pending', VERIFIED: 'Verified', REJECTED: 'Rejected', WITHDRAWN: 'Withdrawn', OTHER: 'Other',
  };
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.heading}>{t('Account')}</Text>
    {!identity ? <>
      <TextInput style={styles.input} placeholder={t('Username')} accessibilityLabel={t('Username')}
        value={username} onChangeText={setUsername} autoCapitalize="none" autoComplete="username" maxLength={40} />
      <TextInput style={styles.input} placeholder={t('Password')} accessibilityLabel={t('Password')}
        value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" maxLength={72} />
      <Button title={t('Sign in')} disabled={busy || !username.trim() || !password} action={() => void run(async () => {
        const base = endpoint();
        try {
          const fresh = parseSession(await request(base, 'auth/native/session', 'POST', { username: username.trim(), password }));
          await persist(base, fresh);
          await signedIn();
        } finally { setPassword(''); }
      })} />
      <Button title={t('Resume saved session')} disabled={busy} action={() => void run(async () => {
        const base = endpoint();
        const saved = await SecureStore.getItemAsync(storageKey, options);
        if (!saved) { setMessage('No saved session on this device.'); return; }
        const data = JSON.parse(saved) as { origin?: unknown; refreshToken?: unknown };
        if (data.origin !== base || typeof data.refreshToken !== 'string') throw new Error('Unknown session origin');
        await refresh(base, data.refreshToken);
        await signedIn();
      })} />
    </> : <>
      <Text style={styles.text}>{identity.username}</Text>
      <View style={styles.actions}>{(['Places', 'Journeys', 'Family', 'Community', 'Privacy'] as const).map(next =>
        <Button key={next} title={t(next)} disabled={busy} action={() => void run(() => load(next))} />)}</View>
      {section === 'Places' && <>
        {input('placeName', 'Place name', 80)}
        {input('placeCoordinates', 'Place latitude, longitude')}
        <Button title={t('Save to account watchlist')} disabled={busy || !fields.placeName.trim()}
          action={() => void run(async () => {
            const location = coordinate(fields.placeCoordinates);
            if (!location) { setMessage('Enter valid coordinates.'); return; }
            await call('locations', 'POST', { name: fields.placeName.trim(), ...location, radiusKm: 100, days: 7 });
            field('placeName', '');
            field('placeCoordinates', '');
            await load('Places');
          })} />
        {!places.length && <Text style={styles.text}>{t('No account watchlist entries.')}</Text>}
        {places.map(value => <View key={value.id} style={styles.group}>
          <Text style={styles.text}>{value.name}</Text>
          <Button title={t('Remove from account watchlist')} disabled={busy}
            action={() => Alert.alert(t('Remove from account watchlist'), value.name, [
              { text: t('Cancel') },
              { text: t('Remove'), style: 'destructive', onPress: () => void run(async () => {
                await call(`locations/${encodeURIComponent(value.id)}`, 'DELETE');
                await load('Places');
              }) },
            ])} />
        </View>)}
      </>}
      {section === 'Journeys' && <>
        {input('origin', 'Start latitude, longitude')}
        {input('destination', 'Destination latitude, longitude')}
        <Button title={t('Plan driving route')} disabled={busy} action={() => void run(async () => {
          const first = coordinate(fields.origin), last = coordinate(fields.destination);
          if (!first || !last) { setMessage('Enter valid coordinates.'); return; }
          setPlan(await call<Planned>('routes/plan', 'POST', { origin: first, destination: last, mode: 'DRIVING', corridorKm: 10, days: 7, minMagnitude: 4 }));
        })} />
        {plan && <>
          <Text style={styles.text}>{plan.distanceKm.toFixed(1)} km · {Math.round(plan.durationSeconds / 60)} {t('minutes')}</Text>
          {input('name', 'Journey name')}
          <Button title={t('Save journey')} disabled={busy || !fields.name.trim()} action={() => void run(async () => {
            await call('journeys/generated', 'POST', { name: fields.name.trim(), originName: fields.origin, destinationName: fields.destination,
              geometry: plan.geometry, corridorKm: 10, days: 7, minMagnitude: 4 });
            setPlan(undefined);
            await load('Journeys');
          })} />
        </>}
        {journeys.map(journey => <View key={journey.id} style={styles.group}>
          <Text style={styles.text}>{journey.name} · {t(labels[journey.status] ?? 'Other')}</Text>
          {['ACTIVE', 'PAUSED', 'PLANNED'].includes(journey.status) && <Button
            title={t(journey.status === 'ACTIVE' ? 'Pause monitoring' : 'Start monitoring')} disabled={busy}
            action={() => void run(async () => {
              await call(`journeys/${journey.id}`, 'PATCH', { status: journey.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' });
              await load('Journeys');
            })} />}
        </View>)}
      </>}
      {section === 'Family' && <>
        {input('contact', 'Trusted contact username', 40)}
        <Button title={t('Invite trusted contact')} disabled={busy || !fields.contact.trim()} action={() => void run(async () => {
          await call('family/contacts', 'POST', { username: fields.contact.trim() });
          field('contact', '');
          await load('Family');
        })} />
        {contacts.map(row => <View key={row.id} style={styles.group}>
          <Text style={styles.text}>{row.username} · {t(labels[row.status] ?? 'Other')}</Text>
          {row.incoming && row.status === 'PENDING' && <Button title={t('Accept invitation')} disabled={busy} action={() => void run(async () => {
            await call(`family/contacts/${row.id}`, 'PATCH', { decision: 'ACCEPT' });
            await load('Family');
          })} />}
        </View>)}
      </>}
      {section === 'Community' && <>
        <Text style={styles.text}>{t('Submit a current community observation for moderation.')}</Text>
        {input('reportLocation', 'Observation latitude, longitude')}
        {input('description', 'Observation description', 1200)}
        <Button title={t('Submit observation')} disabled={busy || fields.description.trim().length < 10} action={() => void run(async () => {
          const location = coordinate(fields.reportLocation);
          if (!location) { setMessage('Enter valid coordinates.'); return; }
          await call('community/reports', 'POST', { ...location, category: 'OTHER', observedAt: new Date().toISOString(), description: fields.description.trim() });
          field('description', '');
          await load('Community');
        })} />
        {reports.map(row => <Text key={row.id} style={styles.text}>{t(labels[row.status] ?? 'Other')}</Text>)}
      </>}
      {section === 'Privacy' && <>
        {preferences && <Button title={t(preferences.enabled ? 'Pause account notices' : 'Enable account notices')}
          disabled={busy} action={() => void run(async () => {
            setPreferences(await call<Preferences>('notifications/preferences', 'PATCH', { ...preferences, enabled: !preferences.enabled }));
          })} />}
        <Button title={t('Clear account location history')} disabled={busy} action={() => Alert.alert(
          t('Clear account location history'), t('This removes stored locations from your account history.'),
          [{ text: t('Cancel') }, { text: t('Clear history'), style: 'destructive', onPress: () => void run(async () => {
            await call('auth/account/location-history', 'DELETE');
            setMessage('Location history cleared.');
          }) }]
        )} />
      </>}
      <Button title={t('Sign out')} disabled={busy} action={() => void run(async () => {
        const current = token.current;
        clearAccount();
        const result = await endDeviceSession(() => SecureStore.deleteItemAsync(storageKey, options), async () => {
          if (current) await request(endpoint(), 'auth/native/revoke', 'POST', { refreshToken: current.refreshToken });
        });
        if (!result.localCleared) setMessage(result.serverRevoked ? 'Server session ended. Device storage could not be cleared.'
          : 'Device storage could not be cleared and server revocation could not be confirmed.');
        else if (!result.serverRevoked) setMessage('Signed out on this device. Server revocation could not be confirmed.');
      })} />
    </>}
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.text}>{t(message)}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  card: { gap: 12, backgroundColor: '#f4f7f2', padding: 16, borderWidth: 1, borderColor: '#c5d1c4', borderRadius: 12 },
  heading: { fontSize: 21, fontWeight: '700', color: '#234236' },
  text: { color: '#294538', fontSize: 16 },
  group: { gap: 8, paddingBottom: 8 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  button: { padding: 11, borderRadius: 8, borderWidth: 1, borderColor: '#587367', alignSelf: 'flex-start' },
  inactive: { opacity: 0.55 },
  buttonText: { fontSize: 16, color: '#294538' },
  input: { padding: 11, minHeight: 48, borderRadius: 7, borderWidth: 1, borderColor: '#84998b', color: '#18372b', fontSize: 16 },
});
