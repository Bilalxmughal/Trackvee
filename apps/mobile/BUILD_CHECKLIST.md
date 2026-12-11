# Native build checks

- Launcher icons use the Trackvee website favicon, exported as square 1024px PNGs. Android uses a separate foreground asset with safe padding.
- Android maps require Maps SDK for Android enabled and a key restricted to `com.trackvee.mobile` plus the signing certificate SHA-1. Set `GOOGLE_MAPS_ANDROID_API_KEY` in the EAS environment used by the build. `app.config.js` passes it to the react-native-maps plugin and blocks Android EAS builds when missing. Do not commit the key.
- Android push delivery needs both the Firebase client `google-services.json` and an FCM V1 service-account key in EAS Credentials. The client JSON is a File environment variable named `GOOGLE_SERVICES_JSON`; the service-account JSON is assigned under EAS Android Credentials → Google Service Account. These are separate credentials. The `preview-production` profile was checked on 2026-12-11 and had no FCM V1 service-account key assigned, so Android push is not ready for handset delivery. Never commit or paste either credential into chat.
- When Android app keys are held in EAS `production` variables but an internal APK is needed, use the `preview-production` profile. It keeps the preview channel/internal APK distribution while selecting production build variables; it does not switch the app's update channel.
- Native configuration and launcher changes require a new binary. Ignored local `android/` output is generated; do not upload stale native output to EAS.
- The commit hash identifies source, not an EAS build. Retain the EAS build URL/ID when testing an installed binary.
- iOS App Store submission requires the real App Store Connect app ID, Apple team, and Apple credentials. Configure those in EAS Submit when supplied; do not keep placeholder IDs in `eas.json`.
- For an app that closes at launch, capture Android `adb logcat -b crash -d` after reproducing. A successful JS export does not validate native startup.
- Offline-map operations using `cacheDirectory`, `getInfoAsync`, `downloadAsync`, and `FileSystemSessionType` must import `expo-file-system/legacy` for SDK 57. Keep modern `File`/`Directory` callers on the modern import.
