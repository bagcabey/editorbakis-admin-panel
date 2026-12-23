# Brif E — Gerçek görsel QA: taze DB + örnek veri + Playwright (EB-006)

## Bağlam
- `npm run test:db` (1eb2390) yerel PG 17'de (127.0.0.1:55432) geçici DB açıp 001–045 göçlerini uyguluyor; 194/198 test geçiyor.
- `npm run qa:visual` (0af8998) DB olmadığında SKIPPED raporluyor; gerçek ekran görüntüsü hiç üretilmedi.

## İstenen
1. `npm run qa:visual:db`: test-db.mjs'in geçici DB mantığını yeniden kullan (kopyalama, ortak modüle çıkar). Geçici DB'ye **yalnız test için** örnek veri bas: 1 CEO, 1 baş editör, 2 editör; her biri için iş, takvim, atölye, yazar, belge ve bildirim kayıtları. Parolalar ve anahtarlar her çalıştırmada rastgele üretilir, dosyaya yazılmaz.
2. `next start` ile yerel geçici porta kalk, her rolle oturum aç. Bütün aktif ekranları (route manifesti) 1440/820/390 genişliklerinde gez. Her ekranda ölç: yatay taşma, konsol hatası, başarısız ağ isteği, odak görünürlüğü, boş/yükleme/hata durumları, açık ve koyu tema. Rapor: `reports/visual/<zaman>/summary.md` + ekran görüntüleri. Raporlar gitignore'da olsun, commit'e girmesin.
3. Bulunan gerçek UI hatalarını kökünden düzelt (CSS/bileşen) ve her biri için kontrat ya da regresyon testi ekle. Testi gevşetmek veya ekranı listeden çıkarmak YASAK.
4. Belgeler: BUG_TRACKER (EB-006 durumu), UI_AUDIT, WORK_STATE.

## Kabul
- `npm run qa:visual:db` sıfır taşma, sıfır konsol hatası ile biter; ya da kalan her bulgu BUG_TRACKER'da gerekçeli açık madde olur.
- `npm test`, `npm run test:db`, `npm run typecheck`, `npm run next:build` 0 ile biter.
- Production'a bağlantı yok, `.env` yazılmaz, push yok. Commit at.
- Dokunma: `backend/src/app/workspace-app.tsx` içindeki Ayarlar ve Arşiv/Kurtarma bölümleri (paralel Brif F orada çalışıyor). Gerekirse yalnız CSS ve diğer ekranlar.
