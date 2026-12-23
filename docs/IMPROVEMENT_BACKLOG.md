# İyileştirme kuyruğu

## P0

- Yok. Work-file kapsam kapısı ve ilişkili kontratlar tam regresyonda geçti.

## P1

- [ ] Gerçek PostgreSQL RLS, davet SMTP ve deploy smoke ortamlarında doğrula.
- [x] Üçüncü taraf tarayıcıya ihtiyaç duymayan yerel UI QA çalışma yolu kuruldu:
  `npm run qa:visual`, yerel seed, Next production server, Playwright ve 1440/820/390
  screenshot kapısı hazır. Bu koşuda PostgreSQL bağlantısı olmadığı için gerçek screenshot
  koşusu `SKIPPED/UNVERIFIED` kaldı.
- [x] Kimliksiz canlı smoke kapısı kuruldu: `npm run smoke:public`; route manifesti gerçek
  `src/app/api` kökleriyle kontratlı, HTTPS/güvenlik başlıkları/cache/error gövdesi kontrolü var.
  Canlı deploy çalıştırmasında anonim sınır geçti; mevcut deploy CSP başlığı taşımadığı için
  güvenlik başlığı kontrolleri `FAIL` oldu ve sonuç `UNVERIFIED` kaldı.

## P2

- Platform ayarları ile arşiv/kurtarma ekranlarını gerçek API yetenekleriyle eşleştir.

### Tamamlananlar — 2026-12-24

- Legacy `Shell`/ekran bileşenleri aktif route import grafiği kontratıyla güvenceye alınıp
  fiziksel olarak kaldırıldı.
- Tema seçicisi kullanıcı ayarlarına bağlandı; cihaz-başına tercih, erken SSR uygulaması,
  eksiksiz koyu token eşlemesi ve WCAG AA kontratı tamamlandı.

Her madde tamamlanırken ilgili matris, bug tracker ve changelog aynı commit içinde
güncellenir.
