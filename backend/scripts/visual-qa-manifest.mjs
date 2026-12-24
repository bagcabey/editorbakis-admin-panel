export const VISUAL_QA_ROUTE_MANIFEST = [
  ['pano', 'İş panosu', ['admin', 'lead_editor', 'editor']],
  ['islerim', 'İşlerim', ['editor']],
  ['eserler', 'Eserler', ['admin', 'lead_editor']],
  ['eser', 'Eser ayrıntısı', ['admin', 'lead_editor', 'editor']],
  ['takvim', 'Takvim', ['admin', 'lead_editor', 'editor']],
  ['atolyeler', 'Atölyeler', ['admin', 'lead_editor', 'editor']],
  ['ekip', 'Ekip', ['admin', 'lead_editor']],
  ['kisi', 'Kişi ayrıntısı', ['admin', 'lead_editor', 'editor']],
  ['profil', 'Profilim', ['editor']],
  ['muhasebe', 'Muhasebe', ['admin', 'lead_editor']],
  ['kazanc', 'Kazancım', ['editor']],
  ['yonetim', 'Yönetim', ['admin']],
  ['bilgi', 'Bilgi', ['lead_editor', 'editor']],
  ['bildirimler', 'Bildirimler', ['admin', 'lead_editor', 'editor']],
  ['ayarlar', 'Ayarlar', ['admin', 'lead_editor', 'editor']],
];

export function routesForRole(role) {
  return VISUAL_QA_ROUTE_MANIFEST.filter(([, , roles]) => roles.includes(role));
}
