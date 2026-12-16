# Editör Bakış — Codex Ajan Yönetim Kuralı

Bu proje için yönetici çalışma kuralıdır.

## Katı kural

Kapsamı birden fazla uzmanlık gerektiren her önemli görev, ana Codex ajanı tarafından en fazla beş bağımsız Codex ajanına bölünür. Ana ajan yöneticidir; görev dağıtır, çakışmaları önler, çıktıları doğrular, fikirleri karşılaştırır ve son kararı verir.

## Uygulama

1. Görevler bilgi mimarisi/UX, alan modeli, atölye-takvim, frontend kalite ve güvenlik/teslim gibi ayrık sorumluluklara bölünür.
2. Her ajana kapsam, okunacak kaynaklar, beklenen çıktı ve ortak dosyalara dokunmama sınırı yazılır.
3. Ajanlar ortak üretim dosyalarını doğrudan değiştirmez; kendi `agent_notes/` raporlarını üretir.
4. Ana ajan her raporu kaynak dosyalarla karşılaştırır; çelişen önerileri otomatik kabul etmez.
5. Doğrulanan kararlar tek bir sentez raporuna aktarılır; uygulama sırası P0/P1/P2 olarak belirlenir.
6. Ortak dosyalara yapılacak değişiklikler yalnız sentezden sonra, ana ajan tarafından uygulanır ve tarayıcı/test doğrulamasından geçirilir.
7. Ajan işi bitmemişse yönetici beklemez: bağımsız raporları toplar, geciken işi `BLOCKED` olarak izler ve güvenli alternatifle ilerler.

## Kabul kapısı

Bir ajan çıktısı ancak şu dört koşul sağlanırsa karara girer:

- Kaynak dosyalara dayalı somut bulgu içeriyor.
- Etki ve öncelik seviyesi belirtilmiş.
- Öneri mevcut sahiplik, gizlilik ve veri modeliyle çelişmiyor.
- Ana ajan tarafından ilgili prototip/komut/test ile doğrulanmış.

Bu kural, bu projede “tek ajanın varsayımıyla ortak mimari değiştirme” davranışını engeller.

## Sürekli denetim döngüsü

Sistem canlıya hazır olana kadar her ana çalışma turu şu döngüyle yürütülür:

```text
Planla → Uygula → 4 persona ile kullan → Bulguları sınıflandır
→ CEO/mimar denetimi → Görevleri dağıt → Düzelt → Tarayıcı/test doğrulaması
→ Release gate → Bir sonraki risk turu
```

### Deneyci kurul

Her turda dört ayrı editör personası sistemi gerçek kullanıcı gibi kullanır:

- Editoryal editör: kendi işini baştan sona yürütür ve sahiplik sınırını test eder.
- Atölye editörü: kohort, oturum, haftalık plan, yoklama, ödev ve rıza akışını test eder.
- Baş editör/reviewer: hizmet, kalite, review, revizyon ve teslim kararlarını test eder.
- Operasyon koordinatörü: ekip kapasitesi, takvim, gecikme, erişim ve güvenli özetleri test eder.

Her deneyci yalnızca kendi raporunu üretir. Bulgular; `blocker`, `high`, `medium`, `low` olarak önemlendirilir ve yeniden üretim adımı olmadan kabul edilmez.

### CEO/mimar denetçisi

17 yıllık yazılım ve mimari mühendislik deneyimine sahip CEO personası; ürün, veri modeli, güvenlik, işletim, maliyet, ölçeklenebilirlik ve canlıya çıkış risklerini bağımsız denetler. Bu persona güzel görünen fakat işletilemeyen, güvenliği yalnızca UI’da kalan veya veri modeli çelişkili işleri veto edebilir; gerekçesi ve kabul kapısı yazılı olmak zorundadır.

### Geri besleme ve tekrar kuralı

1. Deneyci veya CEO bulgusu ana ajana gelir.
2. Ana ajan bulguyu mevcut brif ve kodla karşılaştırır; yanlış pozitifleri kanıtla eler.
3. Doğru bulgu için alt görev açılır ve sorumlu atanır.
4. Düzeltme yapılır; aynı persona aynı senaryoyu tekrar çalıştırır.
5. Sorun çözülmeden `Done` verilmez. Üç turdan sonra hâlâ açık kalan konu `BLOCKED` olarak kaydedilir ama bağımsız işler devam eder.
6. Release gate geçmeden sistem canlıya hazır ilan edilmez.
