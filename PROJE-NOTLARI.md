# Editör Bakış Admin Paneli

## Ekip ve amaç

- Editör Bakış ekibi için ortak kullanılacak bir admin paneli yapılacak.
- Kullanıcı: Editör Bakış ekibinin yazılımcısı ve editörler.
- Editörler hizmetlerle ilgili tablo, takvim ve çalışma durumu bilgilerini panelden güncelleyecek.
- Yapılan güncellemeler tüm editörler tarafından görülebilecek.

## İlk kapsam

- Ortak veri alanı
- Hizmetlerle ilgili tablolar
- Takvim / çalışma planı
- Çalışma durumu takibi
- Ekip üyelerinin güncellemeleri görebilmesi

## Açık kararlar

- Kullanıcı rolleri ve yetkiler
- Hizmet ve çalışma kaydının alanları
- Takvimde tutulacak bilgiler ve durum akışı
- Kullanılacak teknoloji, veritabanı ve yayın ortamı
- Gerçek zamanlı güncelleme gereksinimi

## Planlama

- Sistem ön hazırlığı ve hayata geçirme yol haritası: `SISTEM-PLANI.md`
- Derin araştırma ve Editör Bakış'a özel operasyon ihtiyaçları: `DERIN-ARASTIRMA-RAPORU.md`
- UI/UX tasarım dili, token'lar ve ekran standartları: `UI-UX-TASARIM-STANDARTLARI.md`
- Bilgi mimarisi: 5 ana bölüm, 14 görünür sekme; masaüstü çalışma sistemi yaklaşımı
- MVP tasarımı ve ilk sürüm kapsamı: `MVP-TASARIMI.md`
- Editoryal operasyon mimarisi ve hizmet/izin modeli: `reports\Yayın Yolu Operasyon Mimarisi.md`
- Araştırma notları: `research_notes\Yayın Yolu Operasyon Mimarisi\`
- UI/UX ekran kayıt defteri ve kontrol sistemi: `UI-UX-KONTROL-SISTEMI.md`
- Tam sistem tasarım brifi ve uygulama ana planı: `SISTEM-TASARIM-BRIFI.md`

## Atölye ve kişisel panel zorunlulukları

Editörler yalnızca ekip özetini izleyen kullanıcılar değildir; her editör kendi
çalışma alanını yönetebilmelidir. Atölye dikey diliminin kabul kapsamı:

- Editör profili: görünen profil, hizmet/program türleri, kapasite, çalışma günleri,
  saat aralıkları ve IANA saat dilimi.
- Atölye/kohort: kendi kohortunu oluşturma, düzenleme, arşivleme ve kapasite/tarih
  sınırlarını belirleme.
- Öğrenci: kendi kohortuna öğrenci ekleme, gerekli profil/veli-rıza durumlarını
  owner görünümünde yönetme, ayrılan öğrenciyi arşivleme.
- Plan: haftalık gün ve saat aralığı tanımlama, oturumları üretme, takvime taşıma,
  çakışma ve saat dilimi doğrulaması.
- Görünürlük: `Benim atölyelerim` kişisel yönetim yüzüdür; `Tümünü gör` ekip
  görünümüdür. Ekip görünümü öğrenci/veli/yoklama/ödev/özel not gibi hassas alanları
  üretmez. Her editör yalnız kendi profili ve sahibi olduğu cohort üzerinde yazabilir.

Bu maddeler görsel prototip özelliği değil, gerçek session → policy → DB transaction
→ audit → refresh zinciriyle kanıtlanması gereken release kriterleridir.
