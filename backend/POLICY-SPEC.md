# Editör Bakış — P0-1 Policy Sözleşmesi

**Durum:** Tasarım kilidi / implementation contract  
**Default:** deny  
**Kapsam:** `workspace + identity + role + relation + dataClass + action + field + transition`

## 1. Policy sonucu

Her karar şu yapıyı üretir:

```ts
type PolicyDecision = {
  allowed: boolean;
  reasonCode: string;
  visibleFields: string[];
  redaction: 'none' | 'team_summary' | 'owner_summary' | 'safe_denial';
  auditRequired: boolean;
};
```

`allowed=false` sonucu kayda değer bir erişim denemesinde mutlaka denial audit üretir. UI’nın buton gizlemesi bu kararı değiştirmez.

## 2. Temel kararlar

| Kaynak | Owner editör | Baş editör | Koordinatör | Yönetici |
|---|---|---|---|---|
| Kendi `EditorTask` alanları | Güncelle | Atanmış kapsamda | Salt okunur özet | Salt okunur özet |
| Başkasının `EditorTask` alanları | Red | Yetkili atama/review alanı | Redakte özet | Redakte özet |
| `ProjectService` kapsamı | Red | Atanmış proje kapsamı | Görüntüle | Metadata/grant |
| Özel manuscript/dosya | İzinli owner | İzinli review | Red | Break-glass |
| Çocuk öğrenci/veli | Kendi kohortu | Açıkça atanmış kapsam | Red | Break-glass |
| `AuditEvent` | Görüntüle | Görüntüle | Görüntüle | Yönetimsel filtre |
| `owner_id`, `workspace_id`, classification | Red | Policy üzerinden | Red | Ayrı grant |

## 3. Alan whitelist’leri

### Editör görevi

Editörün genel görev PATCH’i yalnız şu alanları güncelleyebilir:

`progress`, `progress_note`.

Durum geçişi, blocker ve çıktı dosyası genel PATCH alanı değildir; sırasıyla ayrı
`transitionEditorTask`, `openBlocker/resolveBlocker` ve `attachTaskOutput`
komutlarıyla, kendi policy ve audit kapıları üzerinden yürür.

Şu alanlar istemciden gelen PATCH’ten tamamen çıkarılır ve reddedilir:

`id`, `workspace_id`, `project_operation_id`, `assignee_id`, `owner_id`, `committed_due`, `data_class`, `reviewer_id`, `review_decision`, `status`, `blocker`, `blocker_id`, `output_file_id`.

### Proje hizmeti

Owner editör kapsamı, reviewer, kanonik teslim tarihi veya müşteri kabulünü değiştiremez. Baş editör de yalnız atanmış workspace ve yetkili project scope içinde işlem yapar.

## 4. Güvenli projeksiyonlar

### Ekip takvimi

İzinli alanlar: güvenli event türü, başlangıç/bitiş, süre, redakte durum, sahiplik özeti.

Üretilmeyecek alanlar: manuscript başlığı, özel not, öğrenci adı/ID, veli referansı, toplantı linki, hassas açıklama.

### Ekip atölye özeti

İzinli alanlar: kohort için güvenli etiket, yaş bandı yerine program sınıfı gerekiyorsa sınıf etiketi, kapasite, oturum zamanı, meşguliyet durumu.

Üretilmeyecek alanlar: öğrenci adları, yoklama, ödev, geri bildirim, veli, rıza kanıtı, özel editör notu.

## 5. Zorunlu negatif testler

1. Editör A, Editör B’nin iş ID’siyle GET/PATCH yapar → güvenli red, veri sızıntısı yok, denial audit var.
2. Editör PATCH gövdesine `owner_id`, `project_id`, `classification`, `committed_due` ekler → mass assignment reddi.
3. Koordinatör özel not/öğrenci route’una gider → güvenli erişim ekranı; hassas alan DOM/response’a girmez.
4. Yönetici break-glass olmadan manuscript/çocuk gözlemine gider → red.
5. Üretici kendini zorunlu reviewer yapar → separation-of-duty reddi.
6. Pasif kullanıcı eski token veya signed URL ile erişir → red.
7. Arama/dashboard/export aynı hassas ID’yi dener → redakte projection veya güvenli yok sonucu.
8. İki istemci aynı version ile mutation yapar → conflict; son yazan sessizce kazanmaz.

## 6. Uygulama kapısı

Bu sözleşme gerçek Route Handler/Server Action ve integration testlerine bağlanmadan `ProjectService`, `FileVersion`, çocuk verisi veya teslim endpoint’i canlıya açılmaz.
