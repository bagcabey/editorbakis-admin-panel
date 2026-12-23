export const VISUAL_QA_ROUTE_MANIFEST = [
  ['home', 'Çalışma masası', ['admin', 'lead_editor', 'editor']],
  ['my-work', 'Bana ait işler', ['admin', 'lead_editor', 'editor']],
  ['works', 'Tüm işler', ['admin', 'lead_editor', 'editor']],
  ['authors', 'Yazarlar', ['admin', 'lead_editor', 'editor']],
  ['tasks', 'Görevler', ['admin', 'lead_editor', 'editor']],
  ['calendar', 'Takvimim', ['admin', 'lead_editor', 'editor']],
  ['shared-calendar', 'Ortak takvim', ['admin', 'lead_editor', 'editor']],
  ['reports', 'Raporlar', ['admin', 'lead_editor', 'editor']],
  ['deliveries', 'Teslim & onay', ['admin', 'lead_editor', 'editor']],
  ['workshops', 'Atölyeler', ['admin', 'lead_editor', 'editor']],
  ['messages', 'Mesajlar', ['admin', 'lead_editor', 'editor']],
  ['announcements', 'Duyurular', ['admin', 'lead_editor', 'editor']],
  ['help', 'Yardım merkezi', ['admin', 'lead_editor', 'editor']],
  ['library', 'Kurum kütüphanesi', ['admin', 'lead_editor', 'editor']],
  ['catalog', 'Hizmet kataloğu', ['admin', 'lead_editor', 'editor']],
  ['team', 'Editörler & yetki', ['admin', 'lead_editor', 'editor']],
  ['audit', 'Denetim merkezi', ['admin']],
  ['earnings', 'Kazançlarım', ['admin', 'lead_editor', 'editor']],
  ['leave', 'İzin & uygunluk', ['admin', 'lead_editor', 'editor']],
  ['documents', 'Belgelerim', ['admin', 'lead_editor', 'editor']],
  ['notifications', 'Bildirimler', ['admin', 'lead_editor', 'editor']],
  ['profile', 'Profilim', ['admin', 'lead_editor', 'editor']],
  ['settings', 'Ayarlar', ['admin', 'lead_editor', 'editor']],
];

export function routesForRole(role) {
  return VISUAL_QA_ROUTE_MANIFEST.filter(([, , roles]) => roles.includes(role));
}
