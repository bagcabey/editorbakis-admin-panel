# Editör Bakış — P0 Kaynak Gerçek ve Release Karar Kaydı

**Durum:** Aktif / NO-GO  
**Tarih:** 16 Aralık 2026  
**Karar sahibi:** Ana Codex ajanı

Bu dosya, eski taslaklarla çelişen noktaları release süresince bağlayan kısa kaynak-gerçek kaydıdır. Ayrıntılı gerekçe ve kabul testleri [AGENT-SENTEZ-RAPORU.md](AGENT-SENTEZ-RAPORU.md) ile [next-ceo-release-plan.md](agent_notes/next-ceo-release-plan.md) içindedir.

## 1. Canlı ürün sınırı

### Bu panelde

- Çalışma Masası
- Eserler & İşler
- Takvim
- Atölyeler
- Yetkili kullanıcılar için Ekip & Yetki ve Ayarlar

### Bu panelde değil

- Yayın Yolu route’u, dashboard kartı veya hizmet seed’i
- Finans ve ödeme
- Öğrenci/veli portalı
- Harici WhatsApp, Zoom veya takvim entegrasyonu
- AI/transkripsiyon ve gelişmiş analiz

Yayın Yolu ayrı ürün/faz olarak ayrı backlog, veri sahibi ve release gate ile tutulur.

## 2. Kanonik veri sözlüğü

```text
Work
└── Project
    └── ProjectService
        └── ProjectOperation
            └── EditorTask
```

Yan varlıklar:

`FileVersion`, `QualityCheck`, `Review`, `RevisionRound`, `DeliverableDefinition`, `DeliveryEvent`, `OperationDependency`, `CalendarEntry`, `Notification`, `AuditEvent`.

`ProjectItemSelection` yalnız migration alias olabilir. `WorkItem` kalıcı ikinci görev tablosu olamaz; gerekiyorsa backlog projection olarak kalır.

## 3. Yetki kararı

Her işlem şu bileşimle değerlendirilir:

`active identity + workspace membership + role/capability + ownership/record relation + data classification + action + field + state transition`

- Editör: kendi görevini, izinli dosya sürümünü ve kendi takvim ayrıntısını yönetir.
- Kohort sahibi: kendi kohortunun öğrenci/oturum/plan/yoklama/geri bildirim akışını yönetir.
- Baş editör: atanmış kapsamda review, kalite, atama ve teslim kararlarını verir; üretici kendini zorunlu reviewer yapamaz.
- Koordinatör: redakte ekip özeti, kapasite ve teslim görünürlüğü alır; özel manuscript/öğrenci notuna otomatik erişemez.
- Yönetici: kullanıcı/rol/workspace/grant metadata yönetir; hassas içerik için süreli, gerekçeli break-glass gerekir.

UI’da buton gizlemek güvenlik değildir. Aynı kural API, dosya, arama, dashboard, bildirim ve export projeksiyonlarında uygulanır.

## 4. Durum ve karar ayrımı

- `Bu hafta` status değildir; `WeekPlanItem` ilişkisidir.
- `Review`, `revision`, `delivered` proje status’u değildir.
- Görev tamamlanması review veya müşteri kabulü değildir.
- Takvim çalışma bloğu kanonik teslim tarihini değiştiremez.
- Kalite kapısı geçmeden review/teslim kararı açılamaz.

## 5. P0 teslim kapıları

1. Kapsam ve tüm dokümanlar çelişkisiz.
2. Identity/workspace/default-deny policy ve negatif yetki fixture’ı çalışıyor.
3. Kanonik veri ve her katmanın status geçişleri sabit.
4. İlk editoryal dikey dilim UI → policy → kalıcı veri → audit → test zinciriyle çalışıyor.
5. Takvim kişisel/ekip redaksiyonu, çakışma ve erteleme kapsamıyla çalışıyor.
6. Atölye çocuk verisi, rıza, retention ve owner/read-only sınırlarıyla çalışıyor.
7. Dosya güvenliği, backup/restore, audit ve pilot kanıtı tamam.

Bu kapılardan biri eksikse release kararı **NO-GO** kalır.
