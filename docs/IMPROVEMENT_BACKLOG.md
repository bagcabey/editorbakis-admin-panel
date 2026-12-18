# İyileştirme kuyruğu

## P0

- Yok. Work-file kapsam kapısı ve ilişkili kontratlar tam regresyonda geçti.

## P1

- Gerçek PostgreSQL RLS, davet SMTP ve deploy smoke ortamlarında doğrula.
- Üçüncü taraf tarayıcıya ihtiyaç duymayan bir canlı UI QA çalışma yolu kur.

## P2

- Eski `Shell`/legacy ekranları aktif Enhanced ağacından ayır ve kaldırmadan önce
  route kontratlarıyla güvenceye al. Mevcut doğrulama: bu bileşenler aktif route ağacında
  çağrılmıyor; fiziksel silme sonraki kontrollü temizlik adımıdır.
- Tema seçicisini açıkça kullanıcı ayarlarına bağla.
  Kapsam notu: backend API/migration değişmeden önce cihaz-başına tema tercihi ve tam
  koyu token eşlemesi birlikte tasarlanmalı; mevcut `color-scheme: light` tek başına
  koyu tema gibi kullanılmamalı.
- Platform ayarları ile arşiv/kurtarma ekranlarını gerçek API yetenekleriyle eşleştir.

Her madde tamamlanırken ilgili matris, bug tracker ve changelog aynı commit içinde
güncellenir.
