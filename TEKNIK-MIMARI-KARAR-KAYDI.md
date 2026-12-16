# Editör Bakış — Teknik Mimari Karar Kaydı

**Durum:** P0-1 hazırlığı / uygulama öncesi  
**Tarih:** 16 Aralık 2026  
**Karar sahibi:** Ana Codex ajanı, CEO/mimar release planı doğrultusunda

## 1. Seçilen omurga

İlk gerçek dikey dilim için şu mimari kullanılacak:

- **Uygulama:** TypeScript tabanlı Next.js App Router uygulaması.
- **Sunucu sınırı:** Server Components, Server Actions ve Route Handlers; her mutation ve handler kendi session + policy kontrolünü yapacak.
- **Veritabanı:** PostgreSQL; ilişkisel bütünlük, enum/status sözleşmeleri, foreign key, unique/check constraint ve audit indeksleri veritabanında korunacak.
- **Veri erişimi:** Drizzle ORM + versioned SQL migrations; domain şeması `Work → Project → ProjectService → ProjectOperation → EditorTask` zincirine göre ayrılacak.
- **Dosyalar:** Uygulama sunucusundan ayrı S3-uyumlu nesne depolama; kısa ömürlü signed URL, MIME/uzantı/boyut allowlist, virüs taraması ve indirme audit’i olmadan dosya açılmayacak.
- **Kimlik:** OIDC/SSO adapter sınırı; parola veya MFA sırrı bu uygulamada tutulmayacak. Sağlayıcı seçimi ayrı karar kaydıyla kilitlenecek.
- **Test:** Unit/domain policy, API/route integration, negative authorization, Playwright persona journeys ve restore tatbikatı.
- **Ortamlar:** `development`, `test`, `production` ayrı veritabanı, dosya bucket’ı, secret seti ve audit namespace kullanacak.

## 2. Neden bu seçim

Bu seçim, mevcut prototipin tek dosyalı yapısını canlıya taşımak için değil; aynı kullanıcı deneyimini sunucu tarafı yetki, kalıcı veri ve audit ile yeniden kurmak için yapıldı. Kayıt sahipliği ve hassasiyet kararları yalnızca istemciye bırakılmayacak. Liste, dashboard, arama, bildirim, dosya ve export aynı policy/projection katmanını kullanacak.

## 3. Zorunlu uygulama kuralları

### Session ve policy

Her Route Handler/Server Action:

1. Session’ı doğrular.
2. Workspace üyeliğini doğrular.
3. Capability + sahiplik + veri sınıfı + işlem + alan + status geçişini policy ile değerlendirir.
4. Reddedilirse güvenli `401/403` sonucu döner ve `AuditEvent` üretir.
5. İzinli alanları whitelist ile ayırır; istemciden gelen `owner_id`, `workspace_id`, `classification`, `committed_due`, reviewer ve kabul kararını doğrudan patch etmez.

### Veri ve transaction

- Status transition tablo üzerinden izinli olmalı; serbest metin status kabul edilmez.
- Katalog değişikliği kabul edilmiş `ProjectService` snapshot’ını değiştirmez.
- Görev güncellemesi optimistic locking/version kontrolüyle yapılır.
- Çakışma, atama ve kritik geçişler transaction içinde kalır; son yazan sessizce kazanmaz.
- Audit append-only’dir; düzeltme yeni olayla yapılır.

### Dosya ve hassas veri

- Ham bucket URL’si hiçbir response’a girmez.
- Signed URL kullanıcı, kayıt, amaç, süre ve action scope’u ile üretilir.
- Çocuk verisi, özel editör notu, manuscript ve finans ayrı data class olarak projekte edilir.
- Ekip görünümünde hassas alanlar hiç üretilmez; sonradan CSS ile gizlenmez.

## 4. İlk dikey dilim

İlk backend+frontend dilimi yalnız şu akışı kapsar:

```text
Giriş → workspace → işler listesi
→ yeni Project + çoklu ProjectService
→ sahiplik/policy kararı
→ proje detayı
→ EditorTask güncellemesi
→ audit/aktivite
→ yenileme sonrası aynı veri
```

Dosya yükleme, review/teslim ve atölye hassas verisi bu dilime ancak kendi kapıları eklenerek girer; sahte placeholder ile canlı kabul edilmez.

## 5. Açık kararlar ve sahipleri

| Karar | Durum | Canlıya etkisi |
|---|---|---|
| OIDC sağlayıcısı | Açık teknik seçim | Auth entegrasyonu başlamadan kilitlenmeli |
| PostgreSQL barındırma | Açık operasyon seçimi | Backup/RPO/RTO planından önce kilitlenmeli |
| S3-uyumlu depolama ve antivirüs | Açık tedarik/işletim seçimi | Dosya dilimi başlamadan kilitlenmeli |
| Domain/e-posta/bildirim sağlayıcısı | Sonraki dilim | Bildirim canlı kapısından önce kilitlenmeli |
| Pilot kullanıcı ve gerçek rol listesi | Ömer/ekip operasyon kararı | Default-deny fixture’ından önce sağlanmalı |

Bu açık kararlar gizlenmez. Kod içine sağlayıcı adı veya geçici sabit credential gömülmez; adapter sınırlarıyla ilerlenir.

## 6. Release veto koşulları

- UI’daki sahiplik banner’ı backend policy olmadan canlıya çıkamaz.
- Kalıcı verisi olmayan bir mutation “çalışıyor” sayılmaz.
- Dosya/çocuk verisi retention ve restore kanıtı olmadan açılamaz.
- Negatif yetki testleri geçmeden role/capability tamamlanmış sayılmaz.
- Restore tatbikatı ve ölçülmüş RPO/RTO olmadan üretim onayı verilemez.
