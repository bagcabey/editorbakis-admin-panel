# Brif F — Platform ayarları ve Arşiv/Kurtarma ekranları gerçek API ile eşleşsin (Backlog P2)

## Bağlam
IMPROVEMENT_BACKLOG P2: "Platform ayarları ile arşiv/kurtarma ekranlarını gerçek API yetenekleriyle eşleştir." Arşiv/geri alma API'si (EB-019, 031 migration) ve ayarlar API'si (`/api/settings`, EB-009) var, ama UI'nin hepsini sunup sunmadığı doğrulanmadı.

## İstenen
1. Envanter: `/api/settings`, arşiv/restore uçları (iş, atölye, yazar, katalog) ve platform/CEO ayarları için route → yetenek → UI yüzeyi tablosunu `docs/FEATURE_MATRIX.md`'ye yaz. Eksik, ölü ya da yanlış bağlanmış her yüzeyi işaretle.
2. Eksik yüzeyleri ekle. Mevcut desenleri kullan: ActionDialog/PromptDialog, sürüm kontrolü (409 → yenile akışı), idempotency anahtarı, busy/aria-busy, 403 açıklaması, boş/yükleme/hata durumları. Yetkisiz rolde yüzey görünmesin ya da açıklamalı kilitli dursun; API sınırıyla aynı kural.
3. API'de karşılığı olmayan UI kontrolü varsa ya kaldır ya da gerçek uca bağla; sahte başarı mesajı YASAK.
4. Her yüzey için kontrat testi.

## Kabul
- `npm test`, `npm run test:db`, `npm run typecheck`, `npm run next:build` 0.
- Push yok, production'a bağlantı yok. Commit at.
- Bu iş ayrı worktree'de: `C:/Users/omerb/OneDrive/Desktop/eb-admin-ayar-arsiv` (dal `gece-ayar-arsiv`). Görsel QA betiklerine (`backend/scripts/qa-*`) dokunma; paralel Brif E orada çalışıyor.
