# Custerra native foundation

This Expo SDK 58 project shares native React Native code across iOS and Android and uses Custerra's Java public intelligence API. It supports coordinate-based lookups, an explicit one-time device lookup with reduced precision, original warning text and advisory links, an interactive reported-point view, a device-only encrypted watchlist, an offline emergency directory and English/Hindi navigation. The point view has no basemap. Provider coverage and limitations appear alongside the records.

```sh
cd mobile
npm ci
npm run typecheck
npm test
CI=1 npx expo export --platform all
CI=1 npx expo prebuild --no-install --platform all
```

Set `EXPO_PUBLIC_CUSTERRA_API_ORIGIN` to an HTTPS app origin. Development builds additionally allow loopback HTTP. The iOS simulator can use `http://127.0.0.1:3001`; the Android emulator uses `http://10.0.2.2:3001` and may also need an explicit debug cleartext permission. A physical handset needs a reachable trusted HTTPS origin. The application never requests background location. Emergency content is built from the same source file as the web application.

Type checking, project generation, and separate iOS/Android Hermes exports run without a paid service. The host has macOS Command Line Tools and JDK 21. Full Xcode, an iOS simulator, Android SDK and ADB are unavailable. The next Android verification can use a free, isolated SDK on the existing Apple Silicon host after the operator accepts Android SDK terms, then `npx expo run:android`. An iOS development build requires Xcode and the simulator runtime, then `npx expo run:ios`. Signed device and store distribution have separate developer identity and signing requirements. [Expo native project generation](https://docs.expo.dev/workflow/continuous-native-generation/) · [Local builds](https://docs.expo.dev/guides/local-app-development/) · [Android SDK licenses](https://developer.android.com/tools/sdkmanager)

Account authentication, secure server-session storage, account-synced watchlists, journeys, family, community and APNs/FCM integration are remaining native engineering. Offline use currently covers the emergency reference and locally saved lookup points. The Expo fingerprint tooling still resolves `minimatch` 10.2.6 within its declared range. The current advisory requires 11.0.1 or newer, outside that range. The npm recommendation proposed an older Expo major, so the audit remains open. [Build dependency advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)

## Cycle 6 account flows

The Account tab uses the existing application API for personal places, driving journeys, contacts, community submissions and privacy. It uses the V30 device-session endpoints for sign-in, rotation and sign-out. The refresh credential is stored with Expo SecureStore and scoped to the configured origin. The access credential stays in memory. Development permits HTTP only at an explicit loopback address. Use an authorized TLS origin for staged devices.

Run `npm run test`, `npm run typecheck`, `npm run export:android` and `npm run export:ios`. See the [ownership and tooling requirements](../docs/release-acceptance/cycle-6-provider-actions.md) for native compilation, signing and external push. Generated Hermes bundles and platform source projects are build inputs and offline verification evidence. The device build and installation gate remains separate.
