# Checkin Prototype (Expo + Cloudflare Worker)

This project is a prototype for a safety check-in flow:
- The user must press check-in within 48 hours.
- If they miss 48 hours, an alert is scheduled for the next day at a configured local hour.

Current scope:
- Storage: Cloudflare D1
- Email: Resend API integration
- Auth: per-device session token (`X-Session-Token`)

## 1) Install

```bash
npm install
```

## 2) Deploy Worker

```bash
npx wrangler login
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put ADMIN_API_TOKEN
npm run worker:deploy
```

Set worker vars in `wrangler.toml`:

```toml
# wrangler.toml
[vars]
ALLOWED_ORIGIN = "http://localhost:8081,https://your-app-domain.com"
ENABLE_DEBUG_ENDPOINTS = "false"
RESEND_FROM = "Checkin Alert <alerts@your-verified-domain.com>"
```

If `RESEND_FROM` is missing or still `onboarding@resend.dev`, this Worker will reject sending because Resend test mode only allows your own email address.

Copy the generated `https://...workers.dev` URL.

## 3) Configure Expo env

```bash
cp .env.example .env
```

Edit `.env`:

```env
EXPO_PUBLIC_API_URL=https://checkin-api.<your-subdomain>.workers.dev
EXPO_PUBLIC_ALERT_SMS_FROM=+1 (267) 440-7862
EXPO_PUBLIC_ALERT_EMAIL_FROM=Checkin Alert <alerts@check-alive.cloud>
EXPO_PUBLIC_ADMIN_API_TOKEN=<admin-token-for-debug-only>
```

`EXPO_PUBLIC_ALERT_EMAIL_FROM` is shown in the "긴급 연락처" info popup and should match Worker `RESEND_FROM`.
`sessionToken` is issued by `POST /v1/users/bootstrap` and the app stores it automatically in secure storage.

## 4) Run app

```bash
npm run start
```

## 5) Quick test flow

1. 설정 패널에서 이름/긴급 이메일을 저장합니다.
2. 메인 원형 버튼으로 체크인합니다.
3. 테스트 윈도우(현재 10분) 이후 cron 실행을 기다리거나, `Authorization: Bearer <ADMIN_API_TOKEN>`로 `POST /v1/alerts/process`를 호출합니다.
4. `Authorization: Bearer <ADMIN_API_TOKEN>`로 `GET /v1/alerts/sent`를 호출해 실제 발송 이력을 확인합니다.

## Worker API

- `GET /health`
- `POST /v1/users/bootstrap`
- `GET /v1/users/:userId`
- `PUT /v1/users/:userId/settings`
- `POST /v1/users/:userId/emails`
- `DELETE /v1/users/:userId/emails?email=...`
- `POST /v1/users/:userId/checkin`
- `POST /v1/users/:userId/debug/set-last-checkin` (admin token + `ENABLE_DEBUG_ENDPOINTS=true` required)
- `POST /v1/alerts/process` (admin token required)
- `GET /v1/alerts/sent?limit=20` (admin token required)

## Next production steps

1. Move from per-device token auth to account-based auth (JWT/OAuth).
2. Delivery retry backoff / dead-letter queue.
3. Observability (logs, metrics, alerting).
4. Template/localization management for email contents.
