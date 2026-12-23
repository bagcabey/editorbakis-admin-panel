# Brif D — Tek komutla gerçek PostgreSQL test hattı (`npm run test:db`)

## Sorun (Claude ölçtü, 24 Ara 2026)
- Yerel PostgreSQL 17, `127.0.0.1:55432`, `pg_hba` trust. Veri dizini: `.postgres/data` (sunucu şu an açık).
- `npm test` veritabanısız: 192 test, 170 geçiyor, 22 atlanıyor (DB testleri hiç koşmuyor).
- `EDITORBAKIS_DATABASE_URL` eski `editorbakis_release_test` veritabanına verilince 16 test kırılıyor. Neden: o veritabanında göçler eski sağlamalarla ve yarım (001–004) uygulanmış (`postgres.integration.mjs:146` checksum farkı). Kod hatası değil, bayat ortam.
- Önceki ajanlar her seferinde elle yeni veritabanı açmış: 20+ artık `editorbakis_*` veritabanı birikti.

## İstenen
1. `backend/scripts/test-db.mjs` + `npm run test:db`:
   - Yalnız yerel hostu kabul et (127.0.0.1/localhost, port 55432 ya da `EDITORBAKIS_TEST_PG_PORT`). Başka host verilirse kapalı başarısız ol.
   - Benzersiz geçici veritabanı aç (`editorbakis_t_<zaman>_<rastgele>`). Testlerin beklediği rolleri ve izinleri kur, mevcut göç çalıştırıcısıyla 001–045'i uygula.
   - Gerekli ortamı (DATABASE_URL, TRUSTED_DATABASE_URL, `EDITORBAKIS_REQUIRE_POSTGRES_INTEGRATION=1`, test şifreleme anahtarı rastgele üretilir) yalnız alt sürece ver, dosyaya yazma. `npm test`'i koştur, sonunda veritabanını düşür (`--keep` bayrağı hariç).
2. Bu hatta DB testlerini yeşile getir. Kırmızı kalan gerçek bir ürün/RLS hatasıysa kökünden düzelt; testi gevşetmek, atlamak, beklenen değeri ürüne uydurmak YASAK.
3. `npm run test:db:temizle`: adı `editorbakis_` ile başlayan, `editorbakis_test` dışındaki artık yerel test veritabanlarını listeler; yalnız `--evet` ile düşürür. Production'a asla bağlanmaz.
4. Belgeler: `docs/WORK_STATE.md`, `docs/TEST_MATRIX.md`, `backend/tests/QA-NOTES.md` (yeni komut ve sonuç). Gizli değer belgeye yazılmaz.

## Kabul kriteri
- `npm run test:db`: atlanan yalnız SMTP/deploy/UI-URL/auth-smoke gerektirenler; fail 0.
- `npm test` (DB'siz) eskisi gibi geçer. `npm run typecheck` ve `npm run next:build` 0.
- Vercel build'i ve migration guard değişmez (`Vercel build is migration-free` testi yeşil).
- Production DB'ye bağlanan, `.env`'e yazan ya da push eden hiçbir adım yok. Commit at, push etme.
