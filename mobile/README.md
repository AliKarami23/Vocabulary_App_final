# LuminaLex Mobile (React Native + Expo + TypeScript)

Cross-platform Android and iOS English–Persian vocabulary application built with Expo Router, Reanimated 3D Flashcards, FSRS Spaced Repetition, SQLite local-first persistence, Expo Speech pronunciation, and optional Firebase / Gemini AI backend integration.

## 1. Local Development Setup

```bash
cd mobile
npm install
npx expo start
```

- Press `a` for Android emulator or `i` for iOS simulator.
- All 110 bilingual vocabulary words and 17 collections work **100% offline** via `expo-sqlite`.

## 2. Building a Standalone Installable Android APK

The project is pre-configured in `eas.json` with both `preview` and `production-apk` profiles set to `"android": { "buildType": "apk" }` so the output is a direct `.apk` file (not `.aab`) installable on physical Android phones without Expo Go, Android Studio, or a dev server.

### Option A — Cloud Build via Expo Application Services (Recommended)

```bash
npm install -g eas-cli
eas login
cd mobile
eas build:configure
eas build --platform android --profile production-apk
```

When the build completes, download the generated `.apk` link directly to an Android phone and install it (enable *Install unknown apps* if prompted).

### Option B — Local Android Gradle Build (Requires Android SDK + JDK 17)

```bash
cd mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

The signed release APK will be output at:
`mobile/android/app/build/outputs/apk/release/app-release.apk`

## 3. Building for iOS (TestFlight / App Store)

Requires an Apple Developer account and macOS (or EAS cloud macOS runners):

```bash
cd mobile
eas build --platform ios --profile production
```

## 4. Environment Variables (`.env`)

Copy `.env.example` to `.env` if you want optional AI explanation support or Firebase cloud sync:

- `EXPO_PUBLIC_AI_BACKEND_URL` — URL of the deployed Express server (`/api/ai/explain`) hosting `GEMINI_API_KEY` securely on the server.
- `EXPO_PUBLIC_FIREBASE_*` — Optional Firebase client keys for multi-device synchronization.

The app remains fully functional offline without configuring any cloud credentials.
