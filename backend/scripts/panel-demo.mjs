// Önizleme verisi: runScenario'dan sonra çalışır, paneli birkaç aylık gerçekçi kayıtla doldurur.
// Her kayıt gerçek API üzerinden girer. Yazar, öğrenci ve eser adlarının tamamı uydurmadır.
import { randomUUID } from 'node:crypto';
import { TEAM } from './panel-scenario.mjs';

export const DEMO_TEAM = [
  ...TEAM,
  { key: 'e4', role: 'editor', name: 'Onur Satırbaşı' },
  { key: 'e5', role: 'editor', name: 'Nehir Paragraf' },
];

const day = (offset) => new Date(Date.now() + 3 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const at = (offset, time) => `${day(offset)}T${time}:00+03:00`;

export async function runDemo(baseUrl, people, scenario) {
  const { cookies, works } = scenario;
  const problems = [];
  const call = async (who, method, path, body) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { origin: baseUrl, 'content-type': 'application/json', cookie: cookies[who] },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      problems.push(`${method} ${path} ${response.status} ${JSON.stringify(json).slice(0, 200)}`);
      return null;
    }
    return json;
  };
  const id = (key) => people[key].id;

  // Uzmanlık kartları.
  const cards = {
    e3: ['Çocuk ve gençlik kitaplarında dil düzeyi ve ritim üzerine çalışıyorum.', '8-11 yaş için bir macera dizisi', 'Resimli kitap metinleri ve ilk gençlik romanları', ['editorial.children', 'editorial.proofread'], ['editorial.first_read'], ['cocuk', 'genclik'], ['oyku'], true],
    e4: ['Anı ve biyografi dosyalarında kaynak ve zaman sırası denetimi yapıyorum.', 'Bir aile tarihi dosyası', 'Nehir söyleşiler ve kurum tarihleri', ['editorial.life_story', 'editorial.copy_edit'], ['editorial.publishing_prep'], ['ani', 'biyografi'], ['nehir_soylesi', 'deneme'], true],
    e5: ['Redaksiyon ve son okuma benim alanım; tutarlılık listesi çıkararak ilerlerim.', 'Bir felsefe derlemesinin son okuması', 'Uzun soluklu kurgu dışı dosyalar', ['editorial.proofread', 'editorial.copy_edit'], ['editorial.thought'], ['felsefe', 'deneme'], ['ilahiyat', 'akademik'], false],
  };
  for (const [key, [intro, workingOn, openTo, wants, open, genreWants, genreOpen, acceptingWork]] of Object.entries(cards)) {
    const list = await call(key, 'GET', '/api/expertise');
    await call(key, 'PUT', '/api/expertise', {
      intro, workingOn, openTo, capacityNote: acceptingWork ? 'Ayda iki dosya' : 'Şubat ortasına kadar doluyum', acceptingWork,
      services: [...wants.map((code) => ({ code, level: 'wants' })), ...open.map((code) => ({ code, level: 'open' }))],
      genres: [...genreWants.map((code) => ({ code, level: 'wants' })), ...genreOpen.map((code) => ({ code, level: 'open' }))],
      version: list?.editors.find((editor) => editor.editorId === id(key))?.version ?? 0,
    });
  }

  // Eserler, aşamaları ve görevleri. stop: görevin bırakıldığı yer.
  const plans = [
    ['bahce', 'Dedemin Bahçesi', 'Suna Kurmaca', 'ani', 46_000, 'Üç kuşağın anlatıldığı aile anıları. Tarihler tek tek denetlenecek.', 'editorial.life_story', 'e4', 6, 550_000, 'start'],
    ['tren', 'Son Tren Kars\'a', 'Tolga Düşsel', 'roman', 97_000, 'İki zamanlı roman. Geçişlerin okuru yormaması önemli.', 'editorial.copy_edit', 'e5', 2, 480_000, 'submit'],
    ['gokyuzu', 'Gökyüzü Kulübü', 'İpek Masalcı', 'cocuk', 14_000, '8-11 yaş dizisinin ilk kitabı.', 'editorial.children', 'e3', 1, 260_000, 'start'],
    ['tuz', 'Tuz ve Ekmek', 'Hakan Sözde', 'oyku', 28_500, 'On iki öykülük dosya; sıralama önerisi de bekleniyor.', 'editorial.proofread', 'e5', 2, 220_000, 'accept'],
    ['sessiz', 'Sessizliğin Ahlakı', 'Defne Farazi', 'felsefe', 61_000, 'Deneme ile inceleme arasında bir dosya. Kaynakça düzenlenecek.', 'editorial.thought', 'e2', 16, 520_000, 'none'],
    ['kiyi', 'Kıyıda Bir Ömür', 'Mert Tasarı', 'biyografi', 73_000, 'Bir denizcinin yaşam öyküsü.', 'editorial.first_read', 'e4', 3, 150_000, 'accept'],
    ['harita', 'Kayıp Harita', 'Zeynep Olası', 'genclik', 39_000, 'İlk gençlik için macera romanı.', null, null, 0, null, 'none'],
  ];
  const tasks = {};
  for (const [key, title, author, genre, wordCount, brief, serviceCode, editor, due, feeKurus, stop] of plans) {
    works[key] = (await call('admin', 'POST', '/api/library-works', { title, author, genre, wordCount, brief, fileUrl: `https://example.com/${key}` }))?.work;
    if (!works[key] || !serviceCode) continue;
    let task = (await call('admin', 'POST', '/api/assignments', { workId: works[key].id, serviceCode, editorId: id(editor), dueOn: day(due), note: 'Notlarını eserin mesajlarına yaz.', feeKurus }))?.task;
    const steps = { none: [], start: ['start'], submit: ['start', 'submit'], accept: ['start', 'submit', 'accept'] }[stop];
    for (const action of steps) {
      if (!task) break;
      task = (await call(action === 'accept' ? 'admin' : editor, 'PATCH', `/api/board/${task.id}`, { action, version: task.version }))?.task;
    }
    tasks[key] = task;
  }
  // Eserler iş akışının farklı aşamalarında dursun; aşama panelden de böyle ilerletilir.
  const order = ['on_degerlendirme', 'gelisim', 'yazar_revizyonu', 'redaksiyon', 'yazar_onayi', 'dizgi', 'son_okuma', 'baski_oncesi'];
  for (const [key, current] of [['bahce', 'gelisim'], ['tren', 'redaksiyon'], ['gokyuzu', 'yazar_revizyonu'], ['tuz', 'baski_oncesi'], ['sessiz', 'gelisim']]) {
    if (!works[key]) continue;
    const version = (await call('admin', 'GET', `/api/library-works/${works[key].id}`))?.work?.version;
    const reached = order.indexOf(current);
    await call('admin', 'PATCH', `/api/library-works/${works[key].id}`, { version, stages: order.map((code, index) => ({ code, status: index < reached ? 'done' : index === reached ? 'active' : 'pending' })) });
  }
  const talk = (key, who, body) => works[key] && call(who, 'POST', `/api/library-works/${works[key].id}/messages`, { body });
  await talk('tren', 'e5', 'Redaksiyon bitti. Tutarlılık listesini dosyanın sonuna ekledim, iki karakterin yaşı düzeltildi.');
  await talk('bahce', 'e4', 'Dördüncü bölümdeki göç tarihi yazarın notuyla uyuşmuyor. Yazardan belge istenebilir mi?');
  await talk('bahce', 'admin', 'Yazara sordum, yarın dönecek. Beşinci bölümle devam edebilirsin.');
  await talk('gokyuzu', 'e3', 'Son iki bölüm kaldı, yarına yetişiyor.');

  // Atölyeler: süren yetişkin grubu, süren çocuk grubu, yaklaşan birebir çalışma.
  const groups = [
    [{ title: 'Yaratıcı Yazarlık, kış grubu', kind: 'adult', location: 'Çevrim içi', description: 'On iki haftalık yetişkin grubu.', startsOn: day(-22), endsOn: day(56), timezone: 'Europe/Istanbul', capacity: 5, firstSessionAt: at(-22, '20:00'), weeks: 12, durationMinutes: 90 },
      ['Nil Hayal', 'Efe Kurgu', 'Sude Temsil', 'Arda Varsay'], ['Sahne kurmak', 'Bakış açısı', 'Diyalog ve sessizlik', 'Çatışma', 'Zaman ve geçiş']],
    [{ title: 'Çocuk Yazarlık Atölyesi, 8-11 yaş', kind: 'child', ageBand: '8-11', location: 'Çevrim içi', description: 'Altı haftalık küçük grup.', startsOn: day(-10), endsOn: day(25), timezone: 'Europe/Istanbul', capacity: 5, firstSessionAt: at(-10, '11:00'), weeks: 6, durationMinutes: 90 },
      ['Ada M.', 'Kuzey T.', 'Elif S.'], ['Bir kahraman uydurmak', 'Kahramanın derdi', 'Yardımcı karakter']],
    [{ title: 'Birebir çalışma, roman dosyası', kind: 'one_to_one', location: 'Çevrim içi', description: 'Tek yazarla on iki hafta.', startsOn: day(5), endsOn: day(82), timezone: 'Europe/Istanbul', capacity: 1, firstSessionAt: at(5, '19:00'), weeks: 12, durationMinutes: 60 },
      ['Berk Tasavvur'], ['Dosyanın haritası']],
  ];
  const cohorts = [];
  for (const [input, students, objectives] of groups) {
    const workshop = (await call('admin', 'POST', '/api/workshops', input))?.workshop;
    if (!workshop) continue;
    cohorts.push(workshop);
    const root = `/api/workshops/${workshop.id}`;
    const enrolled = [];
    for (const [index, displayName] of students.entries()) {
      const student = (await call('admin', 'POST', `${root}/students`, { displayName, ...(input.kind === 'child' ? { guardianRef: `Veli ${index + 1}` } : {}) }))?.student;
      if (student) enrolled.push(student);
    }
    const planIds = [];
    for (const [index, objective] of objectives.entries()) {
      const plan = (await call('admin', 'POST', `${root}/plans`, { weekNumber: index + 1, objective, version: 0 }))?.plan;
      if (plan) planIds.push(plan);
    }
    const sessions = (await call('admin', 'GET', `${root}/sessions`))?.sessions ?? [];
    for (const [s, session] of sessions.filter((row) => new Date(row.endsAt) < new Date()).entries()) {
      for (const [i, student] of enrolled.entries()) {
        const status = (s + i) % 5 === 3 ? 'absent' : (s + i) % 5 === 4 ? 'late' : 'present';
        await call('admin', 'POST', `${root}/attendance`, { sessionId: session.id, studentId: student.id, status, version: 0 });
      }
    }
    // Ödev, teslim ve geri bildirim: ilk iki öğrenci teslim etmiş, birine dönüş yapılmış.
    if (planIds[1]) for (const [index, student] of enrolled.entries()) {
      const homework = (await call('admin', 'POST', `${root}/homework`, { weeklyPlanId: planIds[1].id, studentId: student.id, title: 'Bir sayfalık sahne', instructions: 'Tek mekânda geçen, en çok 300 sözcüklük bir sahne yaz.', dueAt: at(4, '20:00') }))?.homework;
      if (!homework || index > 1) continue;
      const submissions = `${root}/homework/${homework.id}/submissions`;
      const submission = (await call('admin', 'POST', submissions, { text: 'Kapı aralık kalmıştı. İçeriden gelen ses, kimsenin olmadığı bir odadan geliyordu.' }))?.submission;
      if (submission && index === 0) await call('admin', 'POST', `${submissions}/${submission.id}/feedback`, { body: 'Sesin kaynağını geç vermen iyi çalışıyor. İkinci paragrafta mekânı bir ayrıntıyla göster.', visibility: 'student_visible' });
      await call('admin', 'GET', submissions);
      await call('admin', 'GET', `${root}/homework/${homework.id}`);
    }
    await call('admin', 'GET', `${root}/homework`);
  }

  // Rol sınırı: baş editör bütün atölyeleri ayrıntıyla, editör yalnız özetini görür.
  for (const [who, detailed] of [['lead', true], ['e1', false]]) {
    const list = (await call(who, 'GET', '/api/workshops'))?.workshops ?? [];
    if (list.length !== cohorts.length) problems.push(`${who}: atölye listesi ${list.length}/${cohorts.length}`);
    for (const row of list) {
      if (Boolean(row.canView) !== detailed || row.canManage) problems.push(`${who}: atölye yetkisi yanlış (${row.safeLabel})`);
      if (!detailed && ('studentCount' in row || 'location' in row || 'description' in row)) problems.push(`${who}: atölye özetinde gizli alan var`);
      const detail = await call(who, 'GET', `/api/workshops/${row.id}`);
      if (!detail?.workshop?.title || !detail.sessions?.length) problems.push(`${who}: atölye ayrıntısı eksik`);
      if (!detailed && (detail?.plans?.length || 'students' in (detail ?? {}))) problems.push(`${who}: atölye ayrıntısında gizli alan var`);
    }
  }

  // Muhasebe: dört aya yayılan tahsilat, dağıtım ve ödemeler.
  const books = await call('admin', 'GET', `/api/finance/summary?from=${day(-150)}&to=${day(0)}`);
  const node = (kind, name) => books?.nodes.find((row) => row.kind === kind && row.isLeaf && row.name === name);
  const bank = node('cash', 'Banka');
  const move = (kind, from, to, tl, offset, extra = {}) => call('admin', 'POST', '/api/finance/movements', { kind, fromId: from?.id, toId: to?.id, amountKurus: tl * 100, occurredOn: day(offset), idempotencyKey: randomUUID(), ...extra });
  const distribute = (tl, offset) => call('admin', 'POST', '/api/finance/distribute', { cashNodeId: bank?.id, amountKurus: tl * 100, occurredOn: day(offset), idempotencyKey: randomUUID() });
  const sell = async (target, clientName, serviceCode, source, description, agreed, parts) => {
    const deal = (await call('admin', 'POST', '/api/finance/deals', {
      ...target, clientName, serviceCode, description, agreedOn: day(agreed), totalKurus: parts.reduce((sum, [, tl]) => sum + tl * 100, 0),
      installments: parts.map(([due, tl]) => ({ dueOn: day(due), amountKurus: tl * 100 })),
    }))?.deal;
    for (const [index, [due, tl, paid]] of parts.entries()) {
      if (paid && deal) await move('income', node('source', source), bank, tl, due, { ...target, installmentId: deal.installments[index].id });
    }
  };
  const work = (key) => ({ workId: works[key]?.id });
  await sell(work('kiyi'), 'Mert Tasarı', 'editorial.first_read', 'İlk okuma ve değerlendirme', 'İlk okuma raporu', -105, [[-100, 6_500, true]]);
  await sell(work('tuz'), 'Hakan Sözde', 'editorial.proofread', 'Son okuma', 'Öykü dosyası son okuma', -78, [[-75, 9_000, true]]);
  await sell(work('bahce'), 'Suna Kurmaca', 'editorial.life_story', 'Anı biyografi nehir söyleşi', 'Anı kitabı editörlüğü', -52, [[-50, 12_000, true], [-12, 12_000, true]]);
  await sell(work('tren'), 'Tolga Düşsel', 'editorial.copy_edit', 'Redaksiyon', 'Roman redaksiyonu', -40, [[-38, 11_000, true], [10, 11_000, false]]);
  await sell(work('gokyuzu'), 'İpek Masalcı', 'editorial.children', 'Çocuk ve gençlik', 'Çocuk kitabı editörlüğü', -26, [[-25, 7_500, true]]);
  await sell(work('sessiz'), 'Defne Farazi', 'editorial.thought', 'İlahiyat felsefe düşünce', 'Düşünce kitabı editörlüğü', -8, [[-7, 10_000, true], [25, 10_000, false]]);
  if (cohorts[0]) for (const name of groups[0][1]) await sell({ workshopId: cohorts[0].id }, name, 'education.creative_writing', 'Yaratıcı yazarlık', '12 haftalık atölye kaydı', -24, [[-23, 8_000, name !== 'Arda Varsay']]);
  if (cohorts[1]) for (const name of groups[1][1]) await sell({ workshopId: cohorts[1].id }, `${name} velisi`, 'education.children_workshop', 'Çocuk atölyeleri', '6 haftalık atölye kaydı', -13, [[-11, 5_000, true]]);
  if (cohorts[2]) await sell({ workshopId: cohorts[2].id }, 'Berk Tasavvur', 'education.one_to_one', 'Birebir özel ders', 'Birebir 12 hafta, iki parça', -3, [[-2, 10_000, true], [40, 10_000, false]]);
  for (const [tl, offset] of [[6_500, -99], [9_000, -74], [23_000, -36], [31_500, -20], [27_000, -10]]) await distribute(tl, offset);

  const payables = (await call('admin', 'GET', '/api/finance/payables'))?.payables ?? [];
  const pay = async (key, tl, offset) => {
    const row = payables.find((item) => item.taskId === tasks[key]?.id);
    if (row) await move('expense', node('pool', 'Editör ödemeleri'), node('sink', 'Editör ödemeleri'), tl, offset, { workId: works[key].id, editorId: row.editorId, payableId: row.id });
  };
  await pay('kiyi', 1_500, 0);
  await pay('tuz', 1_200, 0);
  const spend = (pool, sink, tl, offset, note) => move('expense', node('pool', pool), node('sink', sink), tl, offset, { note });
  await spend('Reklam', 'Reklam: Google Ads', 600, -95, 'Eylül arama reklamı');
  await spend('Reklam', 'Reklam: Google Ads', 850, -70, 'Ekim arama reklamı');
  await spend('Reklam', 'Reklam: Instagram', 1_200, -34, 'Atölye tanıtımı');
  await spend('Reklam', 'Reklam: Google Ads', 3_900, -9, 'Aralık arama reklamı');
  await spend('Vergi ve yasal', 'Vergi ve harç', 5_200, -30, 'Üç aylık vergi');
  await spend('İşletme kârı', 'Yazılım ve alan adı', 1_450, -33, 'Alan adı ve yazılım yenileme');
  await spend('İşletme kârı', 'Atölye giderleri', 900, -18, 'Atölye okuma dosyaları');

  // Takvim, izin, duyuru, bilgi ve yardım.
  for (const [who, title, offset, from, to, eventKind] of [
    ['admin', 'Aylık yayın toplantısı', 3, '10:30', '11:30', 'meeting'], ['admin', 'Son Tren Kars\'a teslim görüşmesi', 1, '14:00', '14:45', 'delivery'],
    ['e4', 'Dedemin Bahçesi, bölüm 5 ve 6', 2, '09:30', '12:30', 'work'], ['e2', 'Tez kaynakça denetimi', 4, '13:00', '16:00', 'work'], ['e3', 'Gökyüzü Kulübü son bölümler', 0, '15:00', '18:00', 'work'],
  ]) await call(who, 'POST', '/api/calendar', { title, startsAt: at(offset, from), endsAt: at(offset, to), eventKind, visibility: 'team_summary', timezone: 'Europe/Istanbul' });
  await call('e2', 'POST', '/api/leave-requests', { startsOn: day(24), endsOn: day(28), reason: 'Aile ziyareti' });
  await call('admin', 'POST', '/api/collaboration/announcements', { title: 'Yeni panel kullanımda', body: 'Teslimlerinizi artık eser sayfasındaki görevden yapın. Notlarınızı da aynı sayfadaki mesajlara yazın.', status: 'published' });
  await call('admin', 'POST', '/api/collaboration/library', { category: 'workflow', title: 'Teslimden önce bakılacaklar', body: 'Özel ad listesi, zaman sırası, tekrar eden sözcükler ve bölüm başlıkları denetlenir. Eksik kalan nokta teslim mesajında yazılır.', status: 'published' });
  await call('e3', 'POST', '/api/collaboration/help-requests', { category: 'workflow', title: 'Resimli kitapta sözcük sayısı', body: 'Resim altı metinleri sözcük sayısına katıyor muyuz?' });
  return problems;
}
