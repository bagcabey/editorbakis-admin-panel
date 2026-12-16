# Editör Bakış — İlk Editoryal Dikey Dilim Sözleşmesi

**Sürüm:** 0.1 / 16 Aralık 2026  
**Durum:** Domain portu ve contract testleri çalışıyor; PostgreSQL entegrasyonu ve üretim kabulü yok.

## Amaç

Bir editörün yalnız kendisine atanmış `EditorTask` kaydında ilerleme bilgisini
güncellemesini ve geçerli durum geçişlerini güvenli biçimde yapmasını sağlamak.
Bu dilim, hizmet sahibi (`ProjectService.ownerId`), operasyon yürütücüsü
(`ProjectOperation.assigneeId`) ve görev uygulayıcısını (`EditorTask.assigneeId`)
aynı kavram saymaz.

## Kimlik ve kapsam sırası

Her istek şu sırayla değerlendirilir:

1. Oturum var mı ve kullanıcı aktif mi?
2. Kullanıcı hedef workspace üyesi mi?
3. Hedef görev gerçekten o workspace’e mi bağlı?
4. İşlem için görev assignee sahipliği var mı?
5. Alan/komut whitelistesi ve durum makinesi geçerli mi?
6. `If-Match` sürümü güncel mi?
7. Mutation ve audit aynı transaction’da başarıyla yazılabiliyor mu?

UI’daki buton gizleme bu zincirin yerine geçmez. ID bilen kullanıcı, policy’den
geçmeden kaydı okuyamaz veya değiştiremez.

## Komutlar

### 1. İlerleme PATCH’i

`PATCH /api/editor-tasks/{taskId}`

Header:

```text
If-Match: "{version}"
X-Request-Id: {correlation-id}   # yoksa sunucu üretir
```

İzinli body:

```json
{
  "progress": 65,
  "progressNote": "İlk okuma tamamlandı."
}
```

İstemcinin yazamayacağı alanlar: `status`, `assigneeId`, `ownerId`,
`projectOperationId`, `workspaceId`, `dataClass`, `reviewerId`, `blocker`,
`outputFileVersionIds`, `version`, `committedDue` ve bilinmeyen tüm alanlar.

Başarılı sonuç `200`, yeni projection ve yeni `ETag` döndürür. Her başarılı
mutation bir `editor_task.update` audit olayı üretir.

### 2. Durum geçişi

`POST /api/editor-tasks/{taskId}/transition`

Header aynı `If-Match` kuralına tabidir.

```json
{
  "to": "in_progress",
  "reason": "Çalışma planına alındı."
}
```

Durum genel PATCH’e konulamaz. Geçiş matrisi sunucu tarafındadır. `blocked` için
Blocker kaydı, `waiting_for_input` için input request kaydı gerekir. `in_progress
→ ready_for_review` için çıktı dosyası ve DoD bağlanana kadar güvenli biçimde
`409 OUTPUT_AND_DOD_REQUIRED` döner; bu kapılar UI’da gizlenerek aşılmaz.

### 3. Henüz açılmayan komutlar

- `openBlocker` / `resolveBlocker`: serbest metin yerine ayrı Blocker kaydı.
- `attachTaskOutput`: temiz ve ilgili operation kapsamındaki immutable FileVersion.
- `requestReview`: bağımsız reviewer ataması ve separation-of-duty.
- `decideReview`: yalnız atanmış reviewer.

Bu komutlar açılmadan görev teslim edilmiş, review onaylanmış veya dosya teslim
edilmiş sayılmaz.

## Hata sözleşmesi

| Durum | HTTP | Dış kod | Not |
|---|---:|---|---|
| Oturum yok | 401 | `UNAUTHENTICATED` | Repository’ye gitmez |
| Kayıt yok / scope yok / sahiplik yok | 404 | `NOT_FOUND` | Enumeration azaltılır |
| Bilinmeyen veya korunan alan | 400 | `INVALID_PATCH` | Kısmi yazma yok |
| `If-Match` yok/geçersiz | 428 | `IF_MATCH_REQUIRED` | Mutation yok |
| Sürüm eskimiş | 409 | `VERSION_CONFLICT` | Sessiz overwrite yok |
| Geçiş/DoD engeli | 409 | `INVALID_TRANSITION` | Sonraki eylem açıklanır |

Conflict audit’i başarısız denemeyi kaybıtmez; hassas içerik veya başka editörün
özel notu response’a konulmaz.

## Workshop izolasyonu

Bu dilimde `Cohort`, `StudentRecord`, veli, yoklama, ödev, feedback, consent ve
retention tablolarına join yapılmaz. `CalendarEntry.kind = workshop` için bu
policy aktif değilse istek reddedilir; ekip görünümü yalnız güvenli busy/team
summary projection’ı döndürebilir. Atölye dikey dilimi ayrı release gate’tir.

## Kabul kapısı

İlk dilim “tamamlandı” sayılmadan önce aşağıdakiler ayrıca kanıtlanmalıdır:

- gerçek session + aktif kullanıcı + workspace membership adaptörü;
- PostgreSQL migration’ının temiz veritabanında çalışması ve rollback provası;
- `SELECT ... FOR UPDATE` veya eşdeğer atomik optimistic lock;
- uygulama rolünün audit UPDATE/DELETE yetkisi olmaması;
- iki workspace’li negatif integration testleri;
- UI’da loading, empty, permission, API error ve conflict durumları;
- gerçek route ile prototype detail ekranının fixture’sız bağlanması.

Şu an domain portu 14 testle geçmiştir. PostgreSQL integration testi veritabanı
bağlanmadığında bilinçli olarak atlanır; bu atlama canlı kanıtı sayılmaz. Toplam
test görünümü 14 geçti / 1 atlandı durumundadır ve release hükmü **NO-GO**’dur.
