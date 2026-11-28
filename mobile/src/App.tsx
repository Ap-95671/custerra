import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View, Linking } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import AccountPanel from './AccountPanel';
import emergency from '../../frontend/public/emergency-reference.json';
import { type Bulletin, type Feed, type Point, https, nearby, officialWarnings, origin, point } from './hazards';

type Tab = 'Nearby' | 'Warnings' | 'Watchlist' | 'Emergency' | 'Account';
const hindi: Record<string,string> = {
  Account:'खाता', 'Username':'उपयोगकर्ता नाम', 'Password':'पासवर्ड', 'Sign in':'साइन इन करें', 'Sign out':'साइन आउट करें',
  'Resume saved session':'सहेजा गया सत्र फिर शुरू करें', 'Places':'स्थान', 'Journeys':'यात्राएँ', 'Family':'परिवार',
  'Community':'समुदाय', 'Privacy':'गोपनीयता', 'Clear account location history':'खाते का स्थान इतिहास मिटाएँ',
  Nearby:'आसपास', Watchlist:'निगरानी सूची', Emergency:'आपातकाल', 'Nearby hazard evidence':'आसपास के खतरों की जानकारी',
  'Latitude':'अक्षांश', 'Longitude':'देशांतर', 'Look up hazards':'खतरे खोजें', 'Use my location once':'एक बार मेरा स्थान इस्तेमाल करें',
  'Enter valid coordinates.':'मान्य निर्देशांक डालें।', 'Location permission is required for this lookup.':'यहाँ खोजने के लिए स्थान की अनुमति चाहिए।',
  'Location unavailable.':'स्थान उपलब्ध नहीं है।', 'Hazard evidence unavailable. Try again.':'खतरों की जानकारी उपलब्ध नहीं है। फिर कोशिश करें।',
  'Loading source records…':'स्रोत रिकॉर्ड लोड हो रहे हैं…', 'Save a point':'स्थान सहेजें', 'Place name':'स्थान का नाम',
  'View evidence':'जानकारी देखें', 'Remove':'हटाएँ', 'No saved points.':'कोई स्थान सहेजा नहीं गया है।',
  'Save location':'स्थान सहेजें', 'No matching source records. Coverage may be incomplete.':'कोई संबंधित स्रोत रिकॉर्ड नहीं मिला। जानकारी अधूरी हो सकती है।',
  'Evidence locations':'साक्ष्य के स्थान', 'Zoom in':'ज़ूम बढ़ाएँ', 'Zoom out':'ज़ूम घटाएँ',
  'Emergency information works offline. Follow instructions from local authorities.':'आपातकालीन जानकारी ऑफ़लाइन उपलब्ध है। स्थानीय अधिकारियों के निर्देशों का पालन करें।',
  'Emergency contacts':'आपातकालीन संपर्क', 'Official guidance':'आधिकारिक मार्गदर्शन', 'View source':'स्रोत देखें',
  'Read the official source':'आधिकारिक स्रोत पढ़ें', 'Local watchlist storage is unavailable.':'निगरानी सूची सहेजने की सुविधा उपलब्ध नहीं है।',
  Warnings:'चेतावनियाँ', 'Official warnings':'आधिकारिक चेतावनियाँ', 'India':'भारत',
  'U.S. state or territory code':'अमेरिकी राज्य या क्षेत्र का कोड', 'Load warnings':'चेतावनियाँ देखें',
  'Warning sources are unavailable.':'चेतावनी स्रोत उपलब्ध नहीं हैं।',
  'No current warnings were returned for this area.':'इस क्षेत्र के लिए कोई वर्तमान चेतावनी प्राप्त नहीं हुई।',
  'The bulletin is limited to the records shown.':'बुलेटिन यहाँ दिखाए गए रिकॉर्ड तक सीमित है।',
  'Retrieved':'प्राप्ति समय', 'Issued':'जारी करने का समय', 'Expires':'समाप्ति समय', 'Source language':'स्रोत की भाषा',
  'Complete coverage':'पूर्ण कवरेज', 'Partial coverage':'आंशिक कवरेज', 'Coverage unavailable':'कवरेज उपलब्ध नहीं है',
  'Clear device watchlist':'इस डिवाइस की निगरानी सूची मिटाएँ',
  'This removes all points saved only on this device.':'इससे केवल इस डिवाइस पर सहेजे गए सभी स्थान हट जाएँगे।',
  'Cancel':'रद्द करें', 'Clear watchlist':'निगरानी सूची मिटाएँ',
  'Place latitude, longitude':'स्थान का अक्षांश, देशांतर',
  'Save to account watchlist':'खाते की निगरानी सूची में सहेजें',
  'Remove from account watchlist':'खाते की निगरानी सूची से हटाएँ',
  'No account watchlist entries.':'खाते की निगरानी सूची में कोई स्थान नहीं है।',
  'Start latitude, longitude':'प्रस्थान का अक्षांश, देशांतर',
  'Destination latitude, longitude':'गंतव्य का अक्षांश, देशांतर',
  'Plan driving route':'वाहन का मार्ग तय करें', 'Journey name':'यात्रा का नाम',
  'Save journey':'यात्रा सहेजें', 'minutes':'मिनट', 'Pause monitoring':'निगरानी रोकें', 'Start monitoring':'निगरानी शुरू करें',
  'Trusted contact username':'विश्वसनीय संपर्क का उपयोगकर्ता नाम',
  'Invite trusted contact':'विश्वसनीय संपर्क को आमंत्रित करें', 'Accept invitation':'आमंत्रण स्वीकार करें',
  'Observation latitude, longitude':'अवलोकन का अक्षांश, देशांतर',
  'Observation description':'अवलोकन का विवरण', 'Submit observation':'अवलोकन भेजें',
  'Submit a current community observation for moderation.':'समीक्षा के लिए हाल का सामुदायिक अवलोकन भेजें।',
  'Pause account notices':'खाते की सूचनाएँ रोकें', 'Enable account notices':'खाते की सूचनाएँ चालू करें',
  'This removes stored locations from your account history.':'इससे खाते के इतिहास में सहेजे गए स्थान हट जाएँगे।',
  'Clear history':'इतिहास मिटाएँ', 'Location history cleared.':'स्थान का इतिहास मिटा दिया गया है।',
  'No saved session on this device.':'इस डिवाइस पर कोई सत्र सहेजा नहीं गया है।',
  'The account request could not be completed. Check your connection and session.':'खाते का अनुरोध पूरा नहीं हुआ। अपना कनेक्शन और सत्र जाँचें।',
  'Server session ended. Device storage could not be cleared.':'सर्वर का सत्र समाप्त हुआ। डिवाइस का सहेजा डेटा नहीं मिट सका।',
  'Device storage could not be cleared and server revocation could not be confirmed.':'डिवाइस का सहेजा डेटा नहीं मिट सका और सर्वर पर सत्र समाप्त होने की पुष्टि नहीं हुई।',
  'Signed out on this device. Server revocation could not be confirmed.':'इस डिवाइस से साइन आउट हो गया है। सर्वर पर सत्र समाप्त होने की पुष्टि नहीं हुई।',
  Active:'सक्रिय', Paused:'रुका हुआ', Planned:'नियोजित', Completed:'पूरा हो गया', Cancelled:'रद्द',
  Accepted:'स्वीकृत', Pending:'लंबित', Verified:'सत्यापित', Rejected:'अस्वीकृत', Withdrawn:'वापस लिया गया', Other:'अन्य',
};
type Saved = Point & { name: string };
const watchKey = 'custerra.mobile.watchlist.v1';
const localeKey = 'custerra.mobile.locale.v1';
const secure = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

function Button({ label, action, selected = false, disabled = false }: { label: string; action: () => void; selected?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
    onPress={action} style={[styles.button, selected && styles.active, disabled && styles.disabled]}>
    <Text style={[styles.buttonText, selected && styles.activeText]}>{label}</Text>
  </Pressable>;
}

function Screen() {
  const [tab,setTab] = useState<Tab>('Nearby');
  const [locale,setLocale] = useState<'en'|'hi'>('en');
  const [latitude,setLatitude] = useState('');
  const [longitude,setLongitude] = useState('');
  const [name,setName] = useState('');
  const [watchlist,setWatchlist] = useState<Saved[]>([]);
  const [storageReady,setStorageReady] = useState(false);
  const [feed,setFeed] = useState<Feed>();
  const [bulletin,setBulletin] = useState<Bulletin>();
  const [warningArea,setWarningArea] = useState('CA');
  const [bulletinArea,setBulletinArea] = useState('');
  const [warningBusy,setWarningBusy] = useState(false);
  const [warningError,setWarningError] = useState(false);
  const [center,setCenter] = useState<Point>();
  const [selection,setSelection] = useState('');
  const [span,setSpan] = useState(1);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const warningRequest = useRef<AbortController | null>(null);
  const t = (value: string) => locale === 'hi' ? hindi[value] ?? value : value;
  const endpoint = () => origin(process.env.EXPO_PUBLIC_CUSTERRA_API_ORIGIN ?? process.env.EXPO_PUBLIC_CUSTERRA_ORIGIN,__DEV__);

  useEffect(() => {
    let mounted = true;
    void Promise.all([SecureStore.getItemAsync(watchKey,secure),SecureStore.getItemAsync(localeKey,secure)]).then(([saved,language]) => {
      if (!mounted) return;
      if (language === 'hi') setLocale('hi');
      if (saved) {
        const data: unknown = JSON.parse(saved);
        if (Array.isArray(data)) setWatchlist(data.slice(0,10).filter(item => item && typeof item.name === 'string'
          && item.name.length <= 36 && point(item.latitude,item.longitude)));
      }
      setStorageReady(true);
    }).catch(() => { if (mounted) setError('Local watchlist storage is unavailable.'); });
    return () => { mounted = false; request.current?.abort(); warningRequest.current?.abort(); };
  }, []);

  function setCoordinates(location: Point) {
    setLatitude(String(location.latitude));
    setLongitude(String(location.longitude));
  }

  function currentPoint() {
    return latitude.trim() && longitude.trim() ? point(Number(latitude),Number(longitude)) : undefined;
  }

  async function search(location = currentPoint()) {
    if (!location) { setError('Enter valid coordinates.'); return; }
    request.current?.abort();
    const control = new AbortController();
    request.current = control;
    const timer = setTimeout(() => control.abort(),18000);
    setTab('Nearby');
    setBusy(true);
    setError('');
    setFeed(undefined);
    setSelection('');
    setSpan(1);
    setCenter(location);
    try {
      const result = await nearby(endpoint(),location,control.signal);
      if (request.current === control) setFeed(result);
    } catch {
      if (request.current === control) setError('Hazard evidence unavailable. Try again.');
    } finally {
      clearTimeout(timer);
      if (request.current === control) setBusy(false);
    }
  }

  async function loadWarnings(area: string) {
    warningRequest.current?.abort();
    const control = new AbortController();
    warningRequest.current = control;
    const timer = setTimeout(() => control.abort(),18000);
    setWarningBusy(true);
    setWarningError(false);
    setBulletin(undefined);
    setBulletinArea(area);
    try {
      const result = await officialWarnings(endpoint(),area,control.signal);
      if (warningRequest.current === control) setBulletin(result);
    } catch {
      if (warningRequest.current === control) setWarningError(true);
    } finally {
      clearTimeout(timer);
      if (warningRequest.current === control) setWarningBusy(false);
    }
  }

  async function useLocation() {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) { setError('Location permission is required for this lookup.'); return; }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      const location = point(Number(coords.latitude.toFixed(2)),Number(coords.longitude.toFixed(2)));
      if (!location) throw new Error('LOCATION_UNAVAILABLE');
      setCoordinates(location);
      await search(location);
    } catch { setError('Location unavailable.'); }
    finally { setBusy(false); }
  }

  async function save(next: Saved[]) {
    setBusy(true);
    try {
      if (next.length) await SecureStore.setItemAsync(watchKey,JSON.stringify(next),secure);
      else await SecureStore.deleteItemAsync(watchKey,secure);
      setWatchlist(next);
      setError('');
    } catch { setError('Local watchlist storage is unavailable.'); }
    finally { setBusy(false); }
  }
  function add() {
    const location = currentPoint();
    const title = name.trim();
    if (!location || !title) { setError('Enter valid coordinates.'); return; }
    void save([...watchlist,{ ...location, name:title }]);
  }
  function source(url: string) {
    const target = https(url);
    if (target) void Linking.openURL(target).catch(() => setError('Hazard evidence unavailable. Try again.'));
  }

  return <SafeAreaView style={styles.frame}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <View style={styles.bar}><Text accessibilityRole="header" style={styles.brand}>Custerra</Text>
      <Button label={locale==='hi'?'English':'हिन्दी'} action={() => {
        const next = locale==='hi'?'en':'hi';
        setLocale(next);
        void SecureStore.setItemAsync(localeKey,next,secure).catch(() => {});
      }} /></View>
    <View style={styles.actions}>{(['Nearby','Warnings','Watchlist','Emergency','Account'] as const).map(name =>
      <Button key={name} label={t(name)} selected={tab===name} action={() => { setTab(name); setError(''); }} />)}</View>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>}
    <View style={tab === 'Account' ? undefined : { display: 'none' }}><AccountPanel t={t} /></View>
    {(tab === 'Nearby' || tab === 'Watchlist') && <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>{t(tab==='Nearby'?'Nearby hazard evidence':'Save a point')}</Text>
      <View style={styles.actions}>
        <TextInput style={styles.input} accessibilityLabel={t('Latitude')} placeholder={t('Latitude')}
          value={latitude} onChangeText={setLatitude} keyboardType="numbers-and-punctuation" />
        <TextInput style={styles.input} accessibilityLabel={t('Longitude')} placeholder={t('Longitude')}
          value={longitude} onChangeText={setLongitude} keyboardType="numbers-and-punctuation" />
      </View>
      {tab==='Nearby' ? <View style={styles.actions}>
        <Button label={t('Look up hazards')} action={() => void search()} disabled={busy} />
        <Button label={t('Use my location once')} action={() => void useLocation()} disabled={busy} />
      </View> : <>
        <TextInput style={styles.input} accessibilityLabel={t('Place name')} placeholder={t('Place name')}
          value={name} onChangeText={setName} maxLength={36} />
        <Button label={t('Save location')} action={add} disabled={!storageReady || busy || watchlist.length>=10 || !name.trim()} />
      </>}
    </View>}
    {tab==='Watchlist' && <View style={styles.card}>
      {!watchlist.length && <Text style={styles.body}>{t('No saved points.')}</Text>}
      {watchlist.map((place,index) => <View key={index} style={styles.bar}>
        <Text style={styles.body}>{place.name}</Text>
        <View style={styles.actions}>
          <Button label={t('View evidence')} disabled={busy} action={() => { setCoordinates(place); void search(place); }} />
          <Button label={t('Remove')} disabled={busy} action={() => void save(watchlist.filter((_,current) => current!==index))} />
        </View>
      </View>)}
      {!!watchlist.length && <Button label={t('Clear device watchlist')} disabled={busy} action={() => Alert.alert(
        t('Clear device watchlist'), t('This removes all points saved only on this device.'),
        [{ text:t('Cancel') },{ text:t('Clear watchlist'),style:'destructive',onPress:() => void save([]) }]
      )} />}
    </View>}
    {tab==='Warnings' && <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>{t('Official warnings')}</Text>
      <View style={styles.actions}>
        <TextInput style={styles.input} accessibilityLabel={t('U.S. state or territory code')}
          placeholder={t('U.S. state or territory code')}
          value={warningArea} onChangeText={value => setWarningArea(value.toUpperCase())}
          autoCapitalize="characters" maxLength={2} editable={!warningBusy} />
        <Button label={t('Load warnings')} disabled={warningBusy || !/^[A-Z]{2}$/.test(warningArea)}
          action={() => void loadWarnings(warningArea)} />
        <Button label={t('India')} disabled={warningBusy} action={() => void loadWarnings('India')} />
      </View>
      {warningBusy && <Text accessibilityLiveRegion="polite" style={styles.body}>{t('Loading source records…')}</Text>}
      {warningError && <Text accessibilityRole="alert" style={styles.error}>{t('Warning sources are unavailable.')}</Text>}
      {bulletin && <>
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {t(bulletinArea)} · {t(bulletin.coverage==='COMPLETE' ? 'Complete coverage'
            : bulletin.coverage==='PARTIAL' ? 'Partial coverage' : 'Coverage unavailable')}
        </Text>
        {bulletin.retrievedAt && <Text style={styles.body}>{t('Retrieved')} · {new Date(bulletin.retrievedAt).toLocaleString(locale)}</Text>}
        {!bulletin.warnings.length && <Text style={styles.body}>{t(bulletin.coverage==='UNAVAILABLE'
          ? 'Warning sources are unavailable.' : 'No current warnings were returned for this area.')}</Text>}
        {bulletin.truncated && <Text style={styles.body}>{t('The bulletin is limited to the records shown.')}</Text>}
        {bulletin.warnings.map((warning,index) => <View style={styles.result} key={`${warning.sourceUrl}-${index}`}>
          <Text accessibilityRole="header" style={styles.heading}>{warning.title}</Text>
          <Text style={styles.body}>{warning.authority} · {warning.severity}</Text>
          <Text style={styles.body}>{warning.area}</Text>
          <Text style={styles.body}>{t('Issued')} · {new Date(warning.issuedAt).toLocaleString(locale)}</Text>
          <Text style={styles.body}>{t('Expires')} · {new Date(warning.expiresAt).toLocaleString(locale)}</Text>
          {!!warning.language && <Text style={styles.body}>{t('Source language')} · {warning.language}</Text>}
          {!!warning.instruction && <Text style={styles.body}>{warning.instruction}</Text>}
          {https(warning.sourceUrl) && <Button label={t('Read the official source')} action={() => source(warning.sourceUrl)} />}
        </View>)}
        {https(bulletin.sourceUrl) && <Button label={t('View source')} action={() => source(bulletin.sourceUrl)} />}
      </>}
    </View>}
    {tab==='Nearby' && busy && <Text accessibilityLiveRegion="polite" style={styles.body}>{t('Loading source records…')}</Text>}
    {tab==='Nearby' && feed && center && <View style={styles.card}>
      <Text style={styles.body}>{feed.coverage} · {new Date(feed.retrievedAt).toLocaleString(locale)}</Text>
      {!!feed.items.some(item => item.point) && <>
        <Text accessibilityRole="header" style={styles.heading}>{t('Evidence locations')}</Text>
        <Svg width="100%" height={220} viewBox="0 0 320 220">
          <Rect width={320} height={220} fill="#e4ece6" />
          <Line x1={160} x2={160} y1={0} y2={220} stroke="#839a89" />
          <Line x1={0} x2={320} y1={110} y2={110} stroke="#839a89" />
          {feed.items.flatMap(item => {
            if (!item.point) return [];
            const longitudeDelta = ((item.point.longitude-center.longitude+540)%360)-180;
            const x = 160+longitudeDelta*160/span, y = 110+(center.latitude-item.point.latitude)*110/span;
            if (x<0 || x>320 || y<0 || y>220) return [];
            return [<Circle key={item.id} cx={x} cy={y} r={selection===item.id?10:6} fill="#8f3d1f" onPress={() => setSelection(item.id)} />];
          })}
        </Svg>
        <View style={styles.actions}>
          <Button label={t('Zoom in')} disabled={span<=.25} action={() => setSpan(span/2)} />
          <Button label={t('Zoom out')} disabled={span>=8} action={() => setSpan(span*2)} />
        </View>
      </>}
      {!feed.items.length && <Text style={styles.body}>{t('No matching source records. Coverage may be incomplete.')}</Text>}
      {[...feed.items].sort((a,b) => Number(b.id===selection)-Number(a.id===selection)).map(item =>
        <View style={styles.result} key={item.id}>
          <Text accessibilityRole="header" style={styles.heading}>{item.title}</Text>
          <Text style={styles.body}>{item.source} · {item.kind} · {item.state}</Text>
          {Number.isFinite(Date.parse(item.updatedAt)) && <Text style={styles.body}>{new Date(item.updatedAt).toLocaleString(locale)}</Text>}
          {https(item.sourceUrl) && <Button label={t('Read the official source')} action={() => source(item.sourceUrl)} />}
        </View>)}
      {feed.limitations.map(limit => <Text key={limit} style={styles.body}>{limit}</Text>)}
    </View>}
    {tab==='Emergency' && <>
      <Text style={styles.body}>{t('Emergency information works offline. Follow instructions from local authorities.')}</Text>
      <View style={styles.card}><Text accessibilityRole="header" style={styles.heading}>{t('Emergency contacts')}</Text>
        {emergency.contacts.map(value => <View key={value.country} style={styles.result}>
          <Text style={styles.body}>{value.country} · {value.agency} · {value.number}</Text>
          <Button label={t('View source')} action={() => source(value.source)} />
        </View>)}
      </View>
      <View style={styles.card}><Text accessibilityRole="header" style={styles.heading}>{t('Official guidance')} · {emergency.reviewedOn}</Text>
        {emergency.guidance.map(value => <View key={value.hazard} style={styles.result}>
          <Text accessibilityRole="header" style={styles.heading}>{value.hazard}</Text>
          <Text style={styles.body}>{value.action}</Text>
          <Button label={t('View source')} action={() => source(value.source)} />
        </View>)}
      </View>
    </>}
  </ScrollView></SafeAreaView>;
}

export default function App() {
  return <SafeAreaProvider><Screen /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  frame: { flex:1, backgroundColor:'#f5f7f3' },
  content: { padding:18, gap:16, width:'100%', maxWidth:740, alignSelf:'center' },
  brand: { fontSize:30, fontWeight:'700', color:'#142f24' },
  bar: { flexDirection:'row', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:8 },
  actions: { flexDirection:'row', flexWrap:'wrap', alignItems:'center', gap:8 },
  button: { minHeight:48, paddingVertical:11, paddingHorizontal:13, borderWidth:1, borderColor:'#6a8275', borderRadius:6, alignSelf:'flex-start' },
  buttonText: { fontSize:16, fontWeight:'600', color:'#173d2e' },
  active: { backgroundColor:'#173d2e' }, activeText: { color:'#fff' }, disabled: { opacity:.52 },
  card: { backgroundColor:'#fff', padding:14, borderColor:'#d7e1db', borderWidth:1, borderRadius:8, gap:10 },
  input: { flexGrow:1, minWidth:104, paddingHorizontal:11, minHeight:48, fontSize:17, borderColor:'#81948a', borderRadius:5, borderWidth:1, color:'#162d24' },
  heading: { color:'#142f24', fontWeight:'700', fontSize:19 },
  body: { color:'#30433b', fontSize:16, lineHeight:24 },
  result: { gap:6, borderTopColor:'#d7e1db', borderTopWidth:1, paddingTop:10 },
  error: { color:'#952d1e', fontSize:16 },
});
