# App Release Guide (Expo + EAS)

## 1) One-time setup

```bash
npm install
npx eas-cli login
```

If this is your first EAS project:

```bash
npx eas-cli project:init
```

## 2) Configure app env for cloud builds

Your cloud builds do not automatically use local `.env`.
Set production env values in EAS:

```bash
npx eas-cli env:create --name EXPO_PUBLIC_API_URL --value https://checkin-api.yoonpub0.workers.dev --environment production --visibility plaintext
npx eas-cli env:create --name EXPO_PUBLIC_ALERT_SMS_FROM --value "+1 (267) 440-7862" --environment production --visibility plaintext
npx eas-cli env:create --name EXPO_PUBLIC_ALERT_EMAIL_FROM --value "alerts@check-alive.cloud" --environment production --visibility plaintext
```

## 3) Store build (release)

Android AAB:

```bash
npm run eas:build:android
```

iOS IPA:

```bash
npm run eas:build:ios
```

## 4) Submit to stores

```bash
npm run eas:submit:android
npm run eas:submit:ios
```

## Notes

- Current identifiers are set to:
  - iOS bundle id: `com.yoonpub0.checkin`
  - Android package: `com.yoonpub0.checkin`
- Change identifiers now if needed (before first public release).
- iOS build/submission needs an Apple Developer account.
- Android submission needs Google Play Console app created.
