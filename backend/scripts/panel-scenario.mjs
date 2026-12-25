// Uçtan uca panel senaryosu: üç rol gerçek giriş ve gerçek API ile bir ay çalışır.
// Görsel QA dolu ekranları bu veriyle denetler. Bütün adlar uydurmadır.
import { randomBytes, randomUUID, scrypt as nodeScrypt } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(nodeScrypt);
export const TEAM = [
  { key: 'admin', role: 'admin', name: 'Deniz Yönetici' },
  { key: 'lead', role: 'lead_editor', name: 'Selin Başeditör' },
  { key: 'e1', role: 'editor', name: 'Aylin Örnek' },
  { key: 'e2', role: 'editor', name: 'Kerem Deneme' },
  { key: 'e3', role: 'editor', name: 'Mina Taslak' },
];

const day = (offset) => new Date(Date.now() + 3 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);

export async function seedTeam(pool, team = TEAM) {
  const workspaceId = randomUUID();
  const people = {};
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role eb_owner');
    await client.query('insert into workspace (id, name) values ($1::uuid, $2)', [workspaceId, 'Editör Bakış']);
    for (const person of team) {
      const id = randomUUID();
      const password = person.password ?? `Qa-${randomBytes(18).toString('base64url')}!`;
      const salt = randomBytes(16);
      const hash = await scrypt(password, salt, 64, { N: 16_384, r: 8, p: 1 });
      const email = person.email ?? `${person.key}-${randomUUID().slice(0, 8)}@example.test`;
      await client.query(
        `insert into app_user (id, external_subject, display_name, email, status, password_hash, password_updated_at)
         values ($1::uuid, $2, $3, $4, 'active', $5, now())`,
        [id, `password:${email}`, person.name, email, `scrypt$${salt.toString('base64url')}$${Buffer.from(hash).toString('base64url')}`],
      );
      await client.query(
        `insert into workspace_membership (workspace_id, user_id, role, membership_status, version) values ($1::uuid, $2::uuid, $3, 'active', 1)`,
        [workspaceId, id, person.role],
      );
      await client.query(
        `insert into editor_profile (id, workspace_id, user_id, display_name, headline, bio, timezone)
         values ($1::uuid, $2::uuid, $3::uuid, $4, 'Editör', '', 'Europe/Istanbul')`,
        [randomUUID(), workspaceId, id, person.name],
      );
      people[person.key] = { ...person, id, email, password };
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return { workspaceId, people };
}

export async function runScenario(baseUrl, people) {
  const results = [];
  const check = (name, passed, detail = '') => results.push({ name, passed: Boolean(passed), detail: passed ? '' : String(detail).slice(0, 400) });
  const cookies = {};
  const call = async (who, method, path, body) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { origin: baseUrl, 'content-type': 'application/json', ...(cookies[who] ? { cookie: cookies[who] } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, json: await response.json().catch(() => ({})), headers: response.headers };
  };
  /** Başarılı olması gereken adım; değilse senaryo durur. */
  const must = async (name, who, method, path, body) => {
    const answer = await call(who, method, path, body);
    const ok = answer.status >= 200 && answer.status < 300;
    check(name, ok, `${answer.status} ${JSON.stringify(answer.json)}`);
    if (!ok) throw new Error(`SCENARIO_STEP_FAILED:${name}:${answer.status}:${JSON.stringify(answer.json)}`);
    return answer.json;
  };
  /** Reddedilmesi gereken adım. */
  const denied = async (name, who, method, path, body, statuses = [403, 404]) => {
    const answer = await call(who, method, path, body);
    check(name, statuses.includes(answer.status), `${answer.status} ${JSON.stringify(answer.json)}`);
  };
  const equal = (name, actual, expected) => check(name, actual === expected, `beklenen ${expected}, gelen ${actual}`);

  for (const [key, person] of Object.entries(people)) {
    const answer = await call(key, 'POST', '/api/auth/login', { email: person.email, password: person.password });
    cookies[key] = answer.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
    check(`${key} giriş`, answer.status === 200, answer.status);
    const { me } = await must(`${key} kimliği`, key, 'GET', '/api/me');
    equal(`${key} rolü`, me.role, person.role);
  }

  // Uzmanlık: herkes yalnız kendisini tanıtır.
  const profiles = {
    lead: ['Baş editör olarak dosyaların tutarlılığına bakıyorum.', 'Edebiyat dosyaları', ['editorial.developmental'], ['roman', 'oyku']],
    e1: ['On yıldır kurmaca metinlerle çalışıyorum.', 'Bir ilk roman dosyası', ['editorial.fiction', 'editorial.developmental'], ['roman', 'oyku']],
    e2: ['Akademik metin ve tez redaksiyonu yapıyorum.', 'Tarih alanında iki tez', ['editorial.academic', 'editorial.copy_edit'], ['akademik', 'deneme']],
  };
  for (const [key, [intro, workingOn, services, genres]] of Object.entries(profiles)) {
    const list = await must(`${key} uzmanlık okur`, key, 'GET', '/api/expertise');
    const mine = list.editors.find((editor) => editor.editorId === people[key].id);
    await must(`${key} uzmanlığını kaydeder`, key, 'PUT', '/api/expertise', {
      intro, workingOn, openTo: 'Yeni yazarlarla çalışmaya açığım.', capacityNote: 'Ayda iki dosya', acceptingWork: true,
      services: services.map((code) => ({ code, level: 'wants' })), genres: genres.map((code) => ({ code, level: 'open' })), version: mine?.version ?? 0,
    });
  }
  const directory = await must('yönetici uzmanlıkları görür', 'admin', 'GET', '/api/expertise');
  check('siteyle aynı 15 hizmet', directory.services.length >= 15, directory.services.length);

  // Eserler ve görevler.
  const workInput = (title, author, genre, wordCount) => ({ title, author, genre, wordCount, brief: 'Yazarın ilk dosyası; olay örgüsüne özellikle bakılacak.', fileUrl: 'https://example.com/dosya' });
  const works = {};
  for (const [key, ...values] of [
    ['roman', 'Sisli Liman', 'Ece Uydurma', 'roman', 82_000], ['tez', 'Kervan Yolları Üzerine', 'Can Varsayım', 'akademik', 54_000],
    ['oyku', 'Pencere Önü', 'Lale Örnekoğlu', 'oyku', 31_000], ['cocuk', 'Uçurtma Dükkânı', 'Bora Hayali', 'cocuk', 9_000],
  ]) works[key] = (await must(`eser eklenir: ${values[0]}`, 'admin', 'POST', '/api/library-works', workInput(...values))).work;
  await denied('baş editör eser ekleyemez', 'lead', 'POST', '/api/library-works', workInput('Olmaz', 'Kimse', 'roman', 1));
  await denied('editör eser ekleyemez', 'e1', 'POST', '/api/library-works', workInput('Olmaz', 'Kimse', 'roman', 1));

  const assign = (work, serviceCode, editor, due, feeKurus) => ({ workId: works[work].id, serviceCode, editorId: people[editor].id, dueOn: day(due), note: 'Önce ilk üç bölümü oku.', feeKurus });
  let task = (await must('görev verilir (roman)', 'admin', 'POST', '/api/assignments', assign('roman', 'editorial.developmental', 'e1', 12, 600_000))).task;
  const tezTask = (await must('görev verilir (tez)', 'admin', 'POST', '/api/assignments', assign('tez', 'editorial.academic', 'e2', 20, 450_000))).task;
  await must('görev verilir (öykü)', 'admin', 'POST', '/api/assignments', assign('oyku', 'editorial.fiction', 'e1', 5, null));
  await denied('aynı işe ikinci görev verilmez', 'admin', 'POST', '/api/assignments', assign('roman', 'editorial.developmental', 'e2', 12, null), [409]);
  await denied('baş editör görev veremez', 'lead', 'POST', '/api/assignments', assign('cocuk', 'editorial.children', 'e1', 9, null));
  await denied('editör görev veremez', 'e1', 'POST', '/api/assignments', assign('cocuk', 'editorial.children', 'e1', 9, null));

  // Gizli alanlar.
  const detail = (key) => `/api/library-works/${works[key].id}`;
  check('görevli dosya bağlantısını görür', (await must('görevli eseri açar', 'e1', 'GET', detail('roman'))).work.fileUrl);
  check('baş editör dosya bağlantısını görür', (await must('baş editör eseri açar', 'lead', 'GET', detail('roman'))).work.fileUrl);
  const outsider = await must('ilgisiz editör eseri izler', 'e2', 'GET', detail('roman'));
  check('ilgisiz editör dosya ve notu görmez', !outsider.work.fileUrl && !outsider.work.brief && !outsider.canReadMessages, JSON.stringify(outsider.work));
  await denied('ilgisiz editör mesajları okuyamaz', 'e2', 'GET', `${detail('roman')}/messages`);
  await must('görevli mesaj yazar', 'e1', 'POST', `${detail('roman')}/messages`, { body: 'İlk üç bölümü okudum, notlarım hazır.' });
  await must('yönetici yanıtlar', 'admin', 'POST', `${detail('roman')}/messages`, { body: 'Teşekkürler, geliştirme notuyla birlikte bekliyorum.' });
  equal('baş editör mesajları okur', (await must('baş editör mesajları açar', 'lead', 'GET', `${detail('roman')}/messages`)).messages.length, 2);
  await denied('baş editör mesaj yazamaz', 'lead', 'POST', `${detail('roman')}/messages`, { body: 'Yazamam' });

  // Teslim, geri çevirme, kabul.
  const act = (name, who, body) => must(name, who, 'PATCH', `/api/board/${task.id}`, { ...body, version: task.version }).then((answer) => { task = answer.task; });
  await denied('başkasının görevi ilerletilemez', 'e2', 'PATCH', `/api/board/${task.id}`, { action: 'start', version: task.version });
  await denied('baş editör görevi ilerletemez', 'lead', 'PATCH', `/api/board/${task.id}`, { action: 'start', version: task.version });
  await act('görevli başlar', 'e1', { action: 'start' });
  await act('görevli teslim eder', 'e1', { action: 'submit' });
  await denied('editör kendi işini kabul edemez', 'e1', 'PATCH', `/api/board/${task.id}`, { action: 'accept', version: task.version });
  await act('yönetici geri çevirir', 'admin', { action: 'return', returnNote: 'İkinci bölümde zaman sırası karışıyor.' });
  equal('geri çevirme notu saklanır', task.returnNote, 'İkinci bölümde zaman sırası karışıyor.');
  await denied('eski sürümle yazılamaz', 'e1', 'PATCH', `/api/board/${task.id}`, { action: 'submit', version: task.version - 1 }, [409]);
  await act('yeniden teslim', 'e1', { action: 'submit' });
  await act('yönetici kabul eder', 'admin', { action: 'accept' });
  equal('görev tamamlandı', task.status, 'completed');
  await must('tez görevi başlar', 'e2', 'PATCH', `/api/board/${tezTask.id}`, { action: 'start', version: tezTask.version });

  // Muhasebe.
  const range = `from=${day(-60)}&to=${day(30)}`;
  const summary = (name = 'özet okunur', who = 'admin') => must(name, who, 'GET', `/api/finance/summary?${range}`);
  let books = await summary();
  const leaf = (kind, name) => {
    const found = books.nodes.find((node) => node.kind === kind && node.isLeaf && node.active && node.name === name);
    if (!found) throw new Error(`SCENARIO_NODE_MISSING:${kind}:${name}:${books.nodes.filter((node) => node.kind === kind).map((node) => node.name).join(',')}`);
    return found;
  };
  for (const [name, shareBp] of [['Editör ödemeleri', 5000], ['Vergi ve yasal', 2000], ['Reklam', 1000], ['Yedek akçe', 1000], ['İşletme kârı', 1000]]) {
    const pool = leaf('pool', name);
    await must(`havuz oranı: ${name}`, 'admin', 'PATCH', `/api/finance/nodes/${pool.id}`, { version: pool.version, shareBp });
  }
  const deal = (await must('anlaşma eklenir', 'admin', 'POST', '/api/finance/deals', {
    workId: works.roman.id, clientName: 'Ece Uydurma', serviceCode: 'editorial.developmental', description: 'Geliştirici editörlük', totalKurus: 2_000_001, agreedOn: day(-20),
    installments: [{ dueOn: day(-10), amountKurus: 1_000_001 }, { dueOn: day(20), amountKurus: 1_000_000 }],
  })).deal;
  await must('gecikecek anlaşma eklenir', 'admin', 'POST', '/api/finance/deals', {
    workId: works.tez.id, clientName: 'Can Varsayım', serviceCode: 'editorial.academic', description: 'Tez redaksiyonu', totalKurus: 900_000, agreedOn: day(-30),
    installments: [{ dueOn: day(-3), amountKurus: 900_000 }],
  });
  const move = (kind, from, to, amountKurus, offset, extra = {}) => ({ kind, fromId: from.id, toId: to.id, amountKurus, occurredOn: day(offset), idempotencyKey: randomUUID(), ...extra });
  const bank = leaf('cash', 'Banka');
  const income = move('income', leaf('source', 'Geliştirici editörlük'), bank, 1_000_001, -9, { workId: works.roman.id, installmentId: deal.installments[0].id });
  const first = (await must('taksit tahsil edilir', 'admin', 'POST', '/api/finance/movements', income)).movement;
  const again = await call('admin', 'POST', '/api/finance/movements', income);
  check('aynı anahtar ikinci kayıt açmaz', again.json.movement?.id === first.id || again.status === 409, `${again.status} ${JSON.stringify(again.json)}`);
  await must('para havuzlara dağıtılır', 'admin', 'POST', '/api/finance/distribute', { cashNodeId: bank.id, amountKurus: 1_000_001, occurredOn: day(-8), idempotencyKey: randomUUID() });
  books = await summary();
  equal('dağıtımda kuruş kaybolmaz', books.totals.poolKurus, 1_000_001);
  const payable = (await must('hak edişler okunur', 'admin', 'GET', '/api/finance/payables')).payables.find((row) => row.taskId === task.id);
  equal('kabul edilen iş hak ediş olur', payable?.status, 'earned');
  await must('editöre kısmi ödeme işlenir', 'admin', 'POST', '/api/finance/movements', move('expense', leaf('pool', 'Editör ödemeleri'), leaf('sink', 'Editör ödemeleri'), 400_000, -1, { workId: works.roman.id, editorId: people.e1.id, payableId: payable.id }));
  await denied('hak edişten fazla ödenemez', 'admin', 'POST', '/api/finance/movements', move('expense', leaf('pool', 'Editör ödemeleri'), leaf('sink', 'Editör ödemeleri'), 300_000, 0, { editorId: people.e1.id, payableId: payable.id }), [409]);
  const wrong = (await must('yanlış gider işlenir', 'admin', 'POST', '/api/finance/movements', move('expense', leaf('pool', 'Reklam'), leaf('sink', 'Reklam: Google Ads'), 70_000, -2))).movement;
  await must('yanlış gider ters kayıtla düzelir', 'admin', 'POST', `/api/finance/movements/${wrong.id}/reverse`, { note: 'Yanlış tutar' });
  await must('reklam gideri işlenir', 'admin', 'POST', '/api/finance/movements', move('expense', leaf('pool', 'Reklam'), leaf('sink', 'Reklam: Google Ads'), 60_000, -2));
  await denied('gelirden doğrudan gidere yazılamaz', 'admin', 'POST', '/api/finance/movements', move('expense', leaf('source', 'Diğer gelir'), leaf('sink', 'Diğer gider'), 100, 0), [400, 409, 422]);

  books = await summary();
  equal('gelir toplamı', books.totals.incomeKurus, 1_000_001);
  equal('gider toplamı', books.totals.expenseKurus, 460_000);
  equal('net', books.totals.netKurus, 540_001);
  equal('kasa ve havuz toplamı nete eşit', books.totals.cashKurus + books.totals.poolKurus, books.totals.netKurus);
  check('geciken taksit sorun olarak görünür', books.problems.some((problem) => problem.code === 'installment_overdue' && problem.workId === works.tez.id), JSON.stringify(books.problems));
  const leadBooks = await summary('baş editör muhasebeyi görür', 'lead');
  check('baş editörde düzenleme kapalı', leadBooks.canEdit === false, leadBooks.canEdit);
  equal('baş editör aynı rakamı görür', leadBooks.totals.netKurus, books.totals.netKurus);
  equal('baş editör aynı editör dökümünü görür', JSON.stringify(leadBooks.editors), JSON.stringify(books.editors));
  check('editör dökümü dolu', books.editors.length >= 3, books.editors.length);
  for (const [path, key] of [['payables', 'payables'], [`movements?${range}`, 'movements']]) {
    const own = await must(`yönetici okur: ${key}`, 'admin', 'GET', `/api/finance/${path}`);
    const seen = await must(`baş editör okur: ${key}`, 'lead', 'GET', `/api/finance/${path}`);
    equal(`baş editörde aynı liste: ${key}`, JSON.stringify(seen[key]), JSON.stringify(own[key]));
  }
  const history = await must('eser geçmişi okunur', 'admin', 'GET', `/api/works/${works.roman.id}/audit`);
  check('eser geçmişi dolu', Object.values(history).some((value) => Array.isArray(value) && value.length > 0), JSON.stringify(history).slice(0, 200));
  await denied('baş editör hareket yazamaz', 'lead', 'POST', '/api/finance/movements', move('expense', leaf('pool', 'Reklam'), leaf('sink', 'Reklam: Google Ads'), 100, 0));
  await denied('baş editör ağacı değiştiremez', 'lead', 'PATCH', `/api/finance/nodes/${bank.id}`, { version: bank.version, name: 'Olmaz' });
  await denied('baş editör anlaşma ekleyemez', 'lead', 'POST', '/api/finance/deals', { workId: null, clientName: 'x', serviceCode: null, description: 'x', totalKurus: 1, agreedOn: day(0), installments: [{ dueOn: day(1), amountKurus: 1 }] });
  for (const path of [`summary?${range}`, `movements?${range}`, 'deals', 'payables']) await denied(`editör muhasebeyi okuyamaz: ${path.split('?')[0]}`, 'e1', 'GET', `/api/finance/${path}`);
  const mine = await must('editör kazancını görür', 'e1', 'GET', '/api/finance/mine');
  equal('editörün hak edişi', mine.earnedKurus, 600_000);
  equal('editörün aldığı', mine.paidKurus, 400_000);
  equal('editörün kalanı', mine.dueKurus, 200_000);
  equal('başkasının kazancı karışmaz', (await must('öbür editör kazancını görür', 'e3', 'GET', '/api/finance/mine')).payables.length, 0);
  await denied('girişsiz muhasebe kapalı', 'nobody', 'GET', `/api/finance/summary?${range}`, undefined, [401]);

  // Son durum: teslim bekleyen iş ve sahipsiz eser pano ekranını doldurur.
  const board = await must('pano okunur', 'admin', 'GET', '/api/board');
  check('sahipsiz eser panoda', board.unassigned.some((work) => work.id === works.cocuk.id), JSON.stringify(board.unassigned));
  check('editör panosunda görev verme kapalı', (await must('editör panoyu izler', 'e3', 'GET', '/api/board')).canAssign === false);
  return { results, works, cookies };
}
