# Brif C (24 Ara gece): Kimliksiz canlı smoke + yerel görsel QA kapısı (IMPROVEMENT_BACKLOG P1)

Depo: bu klasör. Önce AGENTS.md, docs/WORK_STATE.md, docs/TEST_MATRIX.md, backend/scripts/verify-production.mjs oku.

## 1. Kimliksiz canlı smoke (`npm run smoke:public`)
- `backend/scripts/smoke-public.mjs`: hedef `EDITORBAKIS_SMOKE_URL` (varsayılan YOK; https zorunlu, verify-production ile aynı doğrulama).
- Kontroller: `/` 200 ve `<title>`; korumalı API uçları (workspace, works, team, tasks, calendar, workshops, authors, earnings, documents, admin/*) kimliksiz 401 ve gövdede yalnız güvenli hata kodu; `/api/auth/me` 401 + `authenticated:false`; hiçbir yanıtta hassas anahtar (verify-production'daki liste) yok; güvenlik başlıkları (CSP, HSTS, X-Content-Type-Options, Referrer-Policy, frame-ancestors) var; `Cache-Control` API'de no-store.
- Çıktı: her kontrol PASS/FAIL, sonunda özet; başarısızlıkta çıkış kodu 1. Token/URL içeriği yazdırılmaz.
- Kontrat testi: script'in uç listesi `src/app/api` altındaki gerçek route'larla eşleşsin (yeni route eklenince test uyarsın).

## 2. Yerel görsel QA kapısı (`npm run qa:visual`)
- Üçüncü taraf tarayıcı eklentisine bağlı olmadan: Playwright (zaten bağımlılıksa onu, değilse devDependency) ile `next build && next start` üzerinde, test kullanıcısıyla (yerel PostgreSQL seed; gerçek kişi/şifre değil) ana ekranların 1440/820/390 px ekran görüntüleri `reports/visual/<tarih>/` altına.
- Otomatik kontroller: yatay taşma (scrollWidth > clientWidth), görünür olmayan odak, console error, 4xx/5xx ağ isteği, boş metinli düğme. Her ekran PASS/FAIL raporu.
- DB yoksa SKIPPED yaz, başarı deme.

## Kabul
`npm test`, `npm run typecheck`, `npm run next:build` geçer; `npm run smoke:public` canlı https://editorbakis-admin-panel.vercel.app üzerinde çalıştırılıp çıktısı docs/WORK_STATE.md'ye yazılır; docs/TEST_MATRIX.md, IMPROVEMENT_BACKLOG, CHANGELOG güncel. Ayrı commit, Türkçe, push YOK.
