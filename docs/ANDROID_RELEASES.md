# OMINO Android production releases

OMINO ships three separately identified Android applications from the Expo workspace:

| App | Variant | Android application ID |
| --- | --- | --- |
| Client | `client` | `com.arcorganization.omino.client` |
| Admin | `admin` | `com.arcorganization.omino.admin` |
| Rider | `rider` | `com.arcorganization.omino.rider` |

Publisher branding is ArcOrganization. The existing customer application remains the client variant. Admin and Rider use native React Native screens and the existing authenticated API routes.

## Required GitHub configuration

Set this repository variable:

- `OMINO_API_URL`: HTTPS base URL of the production OMINO API, without a trailing slash.

Set these repository Actions secrets:

- `ANDROID_KEYSTORE_BASE64`: base64-encoded Android upload/release keystore.
- `ANDROID_KEYSTORE_PASSWORD`: keystore password.
- `ANDROID_KEY_ALIAS`: signing key alias.
- `ANDROID_KEY_PASSWORD`: key password.

Create and retain the keystore outside the repository. Back it up securely. Never commit the keystore or passwords. The workflow fails closed if the production API URL or signing secrets are missing.

Example encoding command (run locally; do not commit the resulting text):

```bash
base64 -w 0 omino-release.keystore
```

## Build and publish

- Run **Actions → OMINO Android Release → Run workflow** to build all three variants and store APK/AAB files as workflow artifacts.
- Push a version tag such as `v1.0.0` to build all three signed variants and publish them as assets in a GitHub Release.
- Each variant receives a unique Android application ID. Keep those IDs stable after publishing; changing them creates a different Android app.

The workflow builds optimized Gradle `release` variants, verifies APK/AAB signatures, and publishes both formats. It does not publish to Google Play.

## Versioning

Tag releases with semantic versions such as `v1.0.0`. Android versionCode is generated from the GitHub Actions run number and is therefore increasing for workflow runs in this repository. For Play Store releases, retain the same signing identity and ensure versionCode remains greater than every previously uploaded build.

## Release readiness

A successful CI typecheck is not a substitute for device testing. Before public distribution, test sign-in, checkout, admin operations, rider OTP, COD cash collection, production API connectivity, app links, and upgrade installation on supported Android devices.
