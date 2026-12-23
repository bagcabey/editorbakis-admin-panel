# Brif A (24 Ara gece): EB-005 eski bileşen temizliği + tema seçicisi (P2)

Depo: bu klasör (Editör Bakış Çalışma Merkezi). Önce AGENTS.md, docs/WORK_STATE.md, docs/IMPROVEMENT_BACKLOG.md, docs/BUG_TRACKER.md (EB-005) oku. AGENTS.md'deki değişmez sınırlar geçerli.

## İş 1: EB-005 legacy temizliği
- `backend/src` altında aktif route ağacında (Next app router) hiç çağrılmayan eski `Shell`/legacy ekran bileşenlerini tespit et (import grafiği ile, tahminle değil).
- Silmeden önce route kontratı testi yaz: aktif her route'un render ettiği kök bileşenin Enhanced ağacından geldiğini doğrulasın; legacy bileşen import edilirse test kırılsın.
- Sonra legacy bileşenleri fiziksel olarak sil; aynı dosyada karışık eski+Enhanced kod varsa eski kısmı ayıkla.
- Kabul: `npm test` (backend), `npm run typecheck`, `npm run next:build` geçer; silinen dosya listesi docs/CHANGELOG.md'de; EB-005 BUG_TRACKER'da TESTED.

## İş 2: Tema seçicisi
- Kullanıcı ayarlarında açık/koyu/sistem seçimi. Backend/migration değişikliği YOK: tercih cihaz başına (localStorage) tutulur; SSR'da yanıp sönme olmaması için `<html data-theme>` erken script ile set edilir.
- Tam koyu token eşlemesi: docs/DESIGN_SYSTEM.md token'larının hepsi için koyu değer; kontrast WCAG AA (metin 4.5:1). `color-scheme` buna göre.
- Kabul: kontrat testi (token eşlemesinin eksiksiz olduğu, ayar bileşeninin var olduğu), build geçer, docs/UI_AUDIT.md + DESIGN_SYSTEM.md güncel.

## Genel
- Yerel PostgreSQL testleri için mevcut `.postgres` kurulumu ve backend/README.md yönergeleri. DB yoksa ilgili test sonucu SKIPPED yazılır, başarı denmez.
- Geçici çözüm, test atlama, hata yutma yok. Her iş ayrı commit, mesaj Türkçe. Push YOK.
- Bitince docs/WORK_STATE.md "Son doğrulama" bölümüne gerçek komut çıktılarıyla satır ekle.
