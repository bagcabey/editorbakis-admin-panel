# Cycle 9 — sürekli ürün yönetimi ve gerçek kullanıcı deneyi

**Durum:** Aktif / NO-GO
**Yönetici:** Ana Codex ajanı
**Kapsam:** Canlıya hazır profesyonel admin paneli için kod, veri, yetki, kullanıcı deneyimi ve işletim kapılarının birlikte denetlenmesi.

## Katı çalışma kuralları

1. Hiçbir ajan raporu kanıtlanmadan kabul edilmez. Kaynak dosya, test çıktısı veya canlı davranış gerekir.
2. Her bulgu `blocker`, `high`, `medium` veya `low` olarak sınıflandırılır; yeniden üretim adımı olmadan `done` yapılamaz.
3. Bir düzeltme yalnızca arayüzde değil, gerekiyorsa Route Handler → politika → PostgreSQL transaction → audit → refresh zincirinde tamamlanır.
4. Hassas öğrenci, veli, müşteri, özel not ve davet tokenı ekip özeti, hata, bildirim, DOM, export veya log yüzüne sızamaz.
5. Her mutation sahiplik/workspace kontrolü, whitelist, optimistic version/idempotency ve audit ile doğrulanır.
6. Bir kapı geçilmeden sistem canlıya hazır ilan edilmez. Saf domain testi, gerçek DB ve canlı kullanıcı kanıtının yerine geçmez.
7. Dört deneyci aynı senaryoyu düzeltme sonrasında tekrar çalıştırır. Sorun çözülmeden ajan raporu kapanmaz.

## Çalışan denetim kurulu

- **Editör 1 — editoryal kullanıcı:** Eser, hizmet seçimi, iş kapsamı, görev, durum, review ve teslim akışını dener.
- **Editör 2 — atölye yürütücüsü:** Profil, uygunluk, cohort, öğrenci, oturum, haftalık plan, yoklama, ödev ve geri bildirim akışını dener.
- **Editör 3 — takvim/kapasite kullanıcısı:** Takvim CRUD, timezone, çakışma, seri taşıma, kapasite ve ekip özeti sınırlarını dener.
- **Editör 4 — operasyon/yeni davetli:** Giriş, davet, yetki, güvenli ekip projeksiyonu, hata ve erişilebilirlik akışını dener.
- **CEO / baş mimar:** 17 yıllık deneyimli mimari ve şirket işletimi bakışıyla güvenlik, veri, maliyet, ölçek, geri dönüş ve release veto kapısını denetler.
- **Ana ajan:** Bulguyu yeniden üretir, görev atar, patch’i gözden geçirir, test ve canlı kanıtı toplar; son release kararını verir.

## Her bulgu için zorunlu kayıt

```text
ID / persona / tarih
Yeniden üretim adımları
Beklenen / gerçekleşen davranış
Önem ve kullanıcı etkisi
Güvenlik veya veri etkisi
Sorumlu görev ve değişen dosyalar
Test kanıtı
Canlı tekrar sonucu
Kapanış kararı veya BLOCKED nedeni
```

## Bu döngünün mevcut kanıtı

- Yerel kalite: `npm run typecheck` geçti; `npm test` 67 testte 52 geçti, 0 hata, 15 ortam bağımlı skip.
- SMTP çekirdeği: Güzel Hosting SMTP, fail-closed güvenlik ayarları, idempotent invitation id’si ve teslimat durum kaydı kodlandı.
- Git: son kod `cb92608`; GitHub `main` dalına gönderildi.
- Vercel Production: SMTP’nin hassas olmayan değişkenleri eklendi; posta kutusu parolası henüz Secret olarak eklenmedi.
- Neon Production: `001–004` doğrulandı; `005_invitation_delivery.sql` canlıda çalıştırılmayı bekliyor. Neon MFA kapısı aşılmadan şema tamamlandı kabul edilmez.

## Release kapıları

| Kapı | Durum | Kanıt / eksik |
|---|---|---|
| Kod derleme ve statik sözleşme | PASS | Typecheck ve testler yeşil |
| Dört persona uçtan uca gerçek kullanım | OPEN | Her persona canlı veri ve ikinci oturumla tekrar çalışmalı |
| PostgreSQL migration/checksum/RLS | BLOCKED | Neon MFA ve gerçek bağlantı kanıtı bekliyor |
| SMTP gerçek teslimat | BLOCKED | Vercel Secret parola ve deploy sonrası gerçek alıcı testi bekliyor |
| Yetki/tenant/özel veri izolasyonu | OPEN | Gerçek PostgreSQL negatif testleri skip olmadan geçmeli |
| Rollback/backup/restore | OPEN | Tatbikat ve runbook kanıtı eksik |
| CEO release veto | NO-GO | Kırmızı kapı kapanmadan değişmez |

## Sonraki yönetici turu

1. Ajan raporlarını topla ve her bulguyu kaynakla yeniden üret.
2. Bağımsız düzeltmeleri dosya çakışması olmadan ilgili ajana geri dağıt.
3. Yerel test, Next build ve canlı deployment kontrolünü çalıştır.
4. Neon MFA ve Vercel Secret kapısını tamamla; 005 migrasyonunu yalnız Production Neon’da çalıştır.
5. Dört persona ile sentetik bir haftalık akışı baştan sona tekrar et.
6. Tüm kapılar kanıtlanana kadar `NO-GO` durumunu koru ve yeni döngüyü aç.
