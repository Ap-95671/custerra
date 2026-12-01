# Custerra native foundation

This Expo SDK 58 project shares React Native code across iOS and Android and uses Custerra's existing Java API. It provides coordinate searches, explicitly requested foreground device lookups with reduced precision, NWS and India bulletin details, an interactive reported-point view, device and account watchlists, an offline emergency directory and English/Hindi navigation. The point view uses a coordinate grid. Provider coverage and original warning instructions appear alongside the records.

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

Offline access covers the bundled emergency reference and device-only lookup points, which can be removed individually or together. Request warnings on demand and use the retrieval, coverage and source issue times shown on the bulletin. Native APNs/FCM registration, gateway and device verification, and offline synchronization of private account data remain open.

## Cycle 6 account flows

The Account tab can add and remove saved places, plan and monitor driving journeys, manage contact invitations, submit community observations and control account notifications and location history. The V30 device-session endpoints provide sign-in, rotation and revocation. Expo SecureStore holds the refresh credential scoped to the configured origin. The access credential stays in memory. Sign-out clears the local session and reports the outcome of separate server revocation.

The Expo fingerprint subdependency uses a scoped override for `minimatch` 11.0.1 while retaining SDK 58. The local dependency audit and fingerprint verification passed. [Build dependency advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)

Run `npm run test`, `npm run typecheck`, `npm run export:android` and `npm run export:ios`. See the [ownership and tooling requirements](../docs/release-acceptance/cycle-6-provider-actions.md) for native compilation, signing and external push. Generated Hermes bundles and platform source projects are build inputs and offline verification evidence. The device build and installation gate remains separate.
