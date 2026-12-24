# Yeni panel sözleşmesi

Onaylı tasarım: `docs/yeni-panel/onayli-taslak.html` (görsel ve davranış referansı; sarı önizleme şeridi gerçek panelde yok). JSON şekillerinin tek kaynağı: `backend/src/app/panel/types.ts`. Tip değişikliği gerekiyorsa değiştirme, teslim notunda yaz.

## Roller (kesin)
- **Yönetici (`admin`)**: yalnız Ömer, bir tane, eklenemez. Her şeyi yapar.
- **Baş editör (`lead_editor`)**: yalnız Meliha, bir tane. Muhasebe, dosya bağlantıları ve mesajlar dahil her şeyi GÖRÜR, hiçbir ortak kaydı DEĞİŞTİREMEZ, Yönetim ekranına giremez. Yalnız kendi hesabını (profil, uzmanlık, izin isteği, bildirim, oturum) yönetir.
- **Editör (`editor`)**: sınırsız. Başkasının işini salt izler. Yalnız kendi görevini ilerletir, kendi profilini ve uzmanlığını düzenler. Muhasebeyi görmez, yalnız kendi kazancını görür.
- Yetki sunucuda ve RLS'te denetlenir; arayüzde düğme gizlemek yetki değildir. Yazamayan kullanıcıya düğme hiç gösterilmez.
- Yazarın adını tüm ekip görür. Yazarın iletişim bilgisi: yönetici ve baş editör. Eserin dosya bağlantısı, notu ve mesajları: yönetici, baş editör, o eserde görevi olan editör. Mesaj yazan: yönetici ve görevli editör.
- Kimin iş alacağına yönetici karar verir: otomatik öneri, sıralama ya da "en uygun" etiketi YOK.

## Arka uç kalıbı (backend/)
- Rota: `withAuthenticatedRequest(request, async (auth, workspaceId) => …)`, `requireRole(auth, workspaceId, ['admin'])`, `ApiError(code,status,detay)`, `parseJson`, `correlationId`, `withTransaction`, `query`. `export const dynamic='force-dynamic'`, yanıt `cache-control: private, no-store`, `vary: Cookie`. Bilinmeyen alan 400, `version` eksik 428 `VERSION_REQUIRED`, eski 409 `VERSION_CONFLICT`. Yazmalarda `eb_audit.append_event(...)`. Tablo yoksa 503 `DATABASE_MIGRATION_REQUIRED`. Mevcut rotaları örnek al (`src/app/api/calendar`, `src/app/api/earnings`).
- Migration: `backend/` kökünde numaralı SQL; 024 ve 045'teki RLS kalıbı: tablo sahibi `eb_owner`, enable + force RLS, `revoke all`, `<tablo>_trusted_owner` politikası, `eb_app` politikaları `eb_security.request_workspace_id()`, `request_user_id()`, `has_workspace_role(...)` ile, dar grant. Eski migration dosyaları DEĞİŞMEZ. Canlıda veri var: migration veriyi korur, yeniden çalıştırmaya ve dolu tabloya dayanıklıdır.
- Kişi kimliği her yerde `app_user.id`. Para kuruş cinsinden bigint; JSON'da number. Tarihler `YYYY-MM-DD` metni (`to_char`), anlar ISO.
- Test: `node scripts/test-db.mjs tests/<ad>.integration.mjs` geçici veritabanı kurar, tüm migration'ları uygular, yalnız o testi koşar (yerel PostgreSQL 127.0.0.1:55432 açık, ortam değişkeni gerekmez). Üç rol için izin ve ret testleri RLS düzeyinde yazılır.
- Yeni hizmet kodları (048): `editorial.fiction` Roman ve Öykü Editörlüğü, `editorial.academic` Akademik Kitap ve Tez Redaksiyonu, `editorial.thought` İlahiyat, Felsefe ve Düşünce Kitapları Editörlüğü, `editorial.children` Çocuk ve Gençlik Kitabı Editörlüğü, `editorial.life_story` Anı, Biyografi ve Nehir Söyleşi Editörlüğü. Mevcut: `editorial.first_read|developmental|copy_edit|line_edit|proofread|publishing_prep`, `education.author_consulting|one_to_one|group_five|children_workshop`.
- `finance_payable` (050) sütunları: `id, workspace_id, editor_id, work_id, task_id, description, amount_kurus, due_on, status, version, created_by, created_at, updated_at`; `task_id` → `editor_task(id)`, unique. Görev verilirken ücret girilirse 049 rotası bu tabloya `status='planned'` satır ekler. 050'deki tetikleyici: görev tamamlanınca `earned`, iptalde (ödenmemişse) `cancelled`, görevli değişince (ödenmemişse) yeni editöre geçer.

## Arayüz kalıbı (backend/src/app/panel/)
- `ui.tsx`: `usePanel()` (me, route, go, notify), `useApi`, `Loadable`, `PageHead`, `Dialog`, `Cover`, `Avatar`, `Badge`, `Empty`, `Icon`. `api.ts`: `api(path, method, body)`, `errorText`. `format.ts`: tarih, para, ad biçimleri. Bunları kullan, kopyalama, değiştirme.
- `panel.css` onaylı taslağın sınıflarıdır; önce onları kullan. Ekrana özgü stil `screens/<ad>.css` dosyasında, ekran önekli sınıfla; renkler yalnız `var(--…)` (açık ve koyu tema). `:root` ve genel seçici yazma.
- Gövde yazısı en az 16px, hiçbir yazı 14px altı değil (mobil alt menü hariç), dokunma alanı en az 44px, 390px genişlikte yatay taşma yok, klavye ile tam kullanım, sürükle bırakın düğmeli karşılığı var.
- Dil: sade Türkçe, cümle düzeni. Teknik sözcük, İngilizce durum kodu, BÜYÜK HARF etiket, orta nokta dizisi, düğme sonunda ok, uzun çizgi yok. Düğme ne yapacağını söyler ("Görevi ver", "Taksiti ekle"). Boş durum ne yapılacağını söyler. Hata alanın yanında ya da pencerenin içinde, kullanıcının yazdığı kaybolmadan gösterilir.
- Kayıttan sonra `notify('…')` ve veri yenileme. Çift gönderim engellenir. Silme, iptal ve geri çevirme pencerede ikinci adımla onaylanır; `alert/confirm/prompt` yok.
- Yükleniyor, hata, boş ve dolu durumların dördü de yapılır.

## Çalışma kuralları
- Kendi çalışma kopyandasın; yalnız brifte sahip olduğun dosyalara dokun. Commit, push, paket kurma, `next build`, canlı sisteme bağlanma yok. `node_modules` bir bağlantıdır: silme, içine yazma.
- `.env`, anahtar, gerçek kişi verisi arama. Test verisi uydurma adlarla.
- Mevcut testi silme, atlama, gevşetme. Davranış sözleşme gereği değiştiyse testi yeni kurala göre güncelle ve notta yaz.
- Bitirme kapısı: `npx tsc -p tsconfig.json --noEmit --incremental false` temiz; arka uçta kendi testlerin ve etkilediğin mevcut testler geçiyor. Son mesaj kısa: ne yapıldı, koşan komutlar ve gerçek sonuçları, açık kalan ya da sözleşmeyle çelişen nokta.
