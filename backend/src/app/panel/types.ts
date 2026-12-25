// Panelin API sözleşmesi. Arka uç yanıtları ve arayüz aynı tipleri kullanır; şekil değişikliği yalnız burada yapılır.
export type Role = 'admin' | 'lead_editor' | 'editor';
export type Me = { id: string; email: string; displayName: string; role: Role; workspaceId: string };

/** Site iş akışının sekiz aşaması, sırasıyla. */
export const STAGES = [
  ['on_degerlendirme', 'Ön değerlendirme'], ['gelisim', 'Gelişim editörlüğü'], ['yazar_revizyonu', 'Yazar revizyonu'],
  ['redaksiyon', 'Redaksiyon'], ['yazar_onayi', 'Yazar onayı'], ['dizgi', 'Dizgi ve mizanpaj'],
  ['son_okuma', 'Son okuma'], ['baski_oncesi', 'Baskı öncesi'],
] as const;
export type StageCode = (typeof STAGES)[number][0];
export type StageStatus = 'pending' | 'active' | 'done' | 'skipped';

/** Eser ve ilgi alanı türleri. */
export const GENRES = [
  ['roman', 'Roman'], ['oyku', 'Öykü'], ['siir', 'Şiir'], ['ani', 'Anı'], ['biyografi', 'Biyografi'], ['nehir_soylesi', 'Nehir söyleşi'],
  ['deneme', 'Deneme'], ['akademik', 'Akademik kitap ve tez'], ['ilahiyat', 'İlahiyat'], ['felsefe', 'Felsefe ve düşünce'],
  ['cocuk', 'Çocuk'], ['genclik', 'Gençlik'], ['diger', 'Diğer'],
] as const;
export type GenreCode = (typeof GENRES)[number][0];

export type ServiceOption = { code: string; name: string; domain: 'editorial' | 'education' };

// ---- Uzmanlık: GET /api/expertise, PUT /api/expertise (yalnız kendi) ----
/** wants: özellikle isterim, open: olur, no: istemem. Listede yoksa belirtilmemiştir. */
export type InterestLevel = 'wants' | 'open' | 'no';
export type Expertise = {
  editorId: string; displayName: string; role: Role; headline: string | null; avatarUrl: string | null;
  intro: string; workingOn: string; openTo: string; capacityNote: string; acceptingWork: boolean;
  services: { code: string; level: InterestLevel }[]; genres: { code: GenreCode; level: InterestLevel }[];
  openTaskCount: number; version: number; updatedAt: string | null;
};
export type ExpertiseResponse = { services: ServiceOption[]; editors: Expertise[] };
export type ExpertiseInput = Pick<Expertise, 'intro' | 'workingOn' | 'openTo' | 'capacityNote' | 'acceptingWork' | 'services' | 'genres' | 'version'>;

// ---- İş panosu: GET /api/board ----
export type TaskStatus = 'planned' | 'in_progress' | 'ready_for_review' | 'completed' | 'cancelled';
export type BoardTask = {
  id: string; workId: string; workTitle: string; author: string; genre: GenreCode | null; serviceCode: string; serviceName: string;
  editorId: string; editorName: string; status: TaskStatus; dueOn: string | null; note: string; returnNote: string;
  version: number; updatedAt: string;
};
export type BoardWork = {
  id: string; title: string; author: string; genre: GenreCode | null; wordCount: number | null; doneServices: string[];
  stage: StageCode | null; createdAt: string;
};
export type BoardEditor = { id: string; displayName: string; role: Role; openTaskCount: number; acceptingWork: boolean };
/** unassigned: açık görevi olmayan etkin eserler. tasks: açık görevler + son 30 günde bitenler. */
export type BoardResponse = { canAssign: boolean; editors: BoardEditor[]; unassigned: BoardWork[]; tasks: BoardTask[] };
/** POST /api/assignments (yalnız yönetici) -> { task: BoardTask } */
export type AssignmentInput = { workId: string; serviceCode: string; editorId: string; dueOn: string; note: string; feeKurus?: number | null };
/** PATCH /api/board/[taskId] -> { task: BoardTask }. start ve submit görevlinin (yönetici de yapabilir); diğerleri yalnız yöneticinin. */
export type TaskAction =
  | { action: 'start' | 'submit' | 'accept' | 'cancel'; version: number }
  | { action: 'return'; version: number; returnNote: string }
  | { action: 'update'; version: number; editorId: string; dueOn: string; note: string };

// ---- Eser: GET /api/library-works, GET/PATCH /api/library-works/[workId] ----
export type WorkRow = BoardWork & { status: 'active' | 'archived'; version: number; openTasks: BoardTask[] };
export type WorksResponse = { canEdit: boolean; works: WorkRow[] };
/** POST /api/library-works (yalnız yönetici) -> { work: WorkRow } */
export type WorkInput = { title: string; author: string; genre: GenreCode | null; wordCount: number | null; brief: string; fileUrl: string | null };
export type WorkStage = { code: StageCode; status: StageStatus; completedOn: string | null };
export type WorkDetailResponse = {
  canEdit: boolean; canMessage: boolean; canReadMessages: boolean;
  work: WorkRow & { brief: string; fileUrl: string | null };
  stages: WorkStage[]; tasks: BoardTask[];
};
/** PATCH /api/library-works/[workId] (yalnız yönetici) -> WorkDetailResponse */
export type WorkPatch = { version: number } & Partial<WorkInput> & { stages?: { code: StageCode; status: StageStatus }[]; status?: 'active' | 'archived' };
/** GET /api/library-works/[workId]/messages -> { messages }, POST { body } -> { message } */
export type WorkMessage = { id: string; authorId: string; authorName: string; body: string; createdAt: string };

// ---- Muhasebe: tutarların hepsi kuruş, tamsayı ----
export type FinanceKind = 'source' | 'cash' | 'pool' | 'sink';
/** in/out: seçilen aralıkta yaprak + alt dalların toplamı; balance: cash ve pool için tüm zamanların bakiyesi (diğerlerinde 0). */
export type FinanceNode = {
  id: string; parentId: string | null; kind: FinanceKind; code: string; name: string; note: string; shareBp: number | null;
  monthlyPlanKurus: number | null; sortOrder: number; active: boolean; isLeaf: boolean; version: number;
  inKurus: number; outKurus: number; balanceKurus: number;
};
export type FinanceEdge = { fromId: string; toId: string; amountKurus: number; count: number };
export type FinanceProblem = {
  code: 'installment_overdue' | 'payable_overdue' | 'negative_balance' | 'work_loss' | 'pool_short' | 'over_plan' | 'work_without_deal';
  severity: 'critical' | 'warning'; title: string; detail: string; amountKurus: number;
  nodeId: string | null; workId: string | null; dealId: string | null; payableId: string | null;
};
export type FinanceWorkRow = { workId: string; title: string; agreedKurus: number; receivedKurus: number; editorCostKurus: number; otherCostKurus: number; profitKurus: number };
export type FinanceEditorRow = { editorId: string; displayName: string; earnedKurus: number; paidKurus: number; dueKurus: number; openTaskCount: number };
/** GET /api/finance/summary?from=YYYY-MM-DD&to=YYYY-MM-DD (yönetici ve baş editör) */
export type FinanceSummary = {
  canEdit: boolean; from: string; to: string; nodes: FinanceNode[]; edges: FinanceEdge[];
  totals: { incomeKurus: number; expenseKurus: number; netKurus: number; cashKurus: number; poolKurus: number; receivableKurus: number; payableKurus: number };
  monthly: { month: string; incomeKurus: number; expenseKurus: number }[];
  works: FinanceWorkRow[]; editors: FinanceEditorRow[]; problems: FinanceProblem[];
};
/** POST /api/finance/nodes -> { node }, PATCH /api/finance/nodes/[nodeId] -> { node } (version zorunlu; active:false kapatır) */
export type FinanceNodeInput = { parentId: string; name: string; note?: string; shareBp?: number | null; monthlyPlanKurus?: number | null };
export type MovementKind = 'income' | 'transfer' | 'expense' | 'refund';
/** GET /api/finance/movements?from&to&nodeId&workId&editorId&cursor -> { movements, nextCursor } */
export type FinanceMovement = {
  id: string; kind: MovementKind; fromId: string; fromName: string; toId: string; toName: string; amountKurus: number; occurredOn: string; note: string;
  workId: string | null; workTitle: string | null; editorId: string | null; editorName: string | null; dealId: string | null; installmentId: string | null; payableId: string | null;
  reversesId: string | null; reversedById: string | null; createdAt: string;
};
/** POST /api/finance/movements -> { movement }. POST /api/finance/movements/[id]/reverse { note } -> { movement } (silme yok, ters kayıt) */
export type MovementInput = {
  kind: MovementKind; fromId: string; toId: string; amountKurus: number; occurredOn: string; note?: string; workId?: string | null; workshopId?: string | null;
  editorId?: string | null; installmentId?: string | null; payableId?: string | null; idempotencyKey: string;
};
/** POST /api/finance/distribute { cashNodeId, amountKurus, occurredOn, idempotencyKey } -> { movements }: tutarı havuzlara shareBp oranında böler. */
export type FinanceInstallment = { id: string; dueOn: string; amountKurus: number; paidKurus: number; status: 'waiting' | 'partial' | 'paid' | 'overdue' };
/** GET/POST /api/finance/deals, PATCH /api/finance/deals/[dealId]. Anlaşma: müşteriden alınacak ücret ve taksitleri. */
export type FinanceDeal = {
  id: string; workId: string | null; workTitle: string | null; workshopId: string | null; clientName: string; serviceCode: string | null; description: string;
  totalKurus: number; receivedKurus: number; agreedOn: string; status: 'active' | 'closed' | 'cancelled'; version: number; installments: FinanceInstallment[];
};
export type DealInput = {
  workId: string | null; workshopId?: string | null; clientName: string; serviceCode: string | null; description: string; totalKurus: number; agreedOn: string;
  installments: { dueOn: string; amountKurus: number }[];
};
export type DealsResponse = { canEdit: boolean; deals: FinanceDeal[] };
/** GET/POST /api/finance/payables, PATCH /api/finance/payables/[payableId] { version, amountKurus?, dueOn?, status?:'cancelled', description? } */
export type FinancePayable = {
  id: string; editorId: string; editorName: string; taskId: string | null; workId: string | null; workTitle: string | null; description: string;
  amountKurus: number; paidKurus: number; dueOn: string | null; status: 'planned' | 'earned' | 'paid' | 'cancelled'; version: number;
};
export type PayableInput = { editorId: string; workId: string | null; taskId?: string | null; description: string; amountKurus: number; dueOn: string | null };
export type PayablesResponse = { canEdit: boolean; payables: FinancePayable[] };
/** GET /api/finance/mine: oturumdaki kişinin kendi kazancı */
export type MyFinance = {
  earnedKurus: number; paidKurus: number; dueKurus: number; plannedKurus: number;
  payables: Omit<FinancePayable, 'editorId' | 'editorName'>[]; payments: { id: string; amountKurus: number; occurredOn: string; note: string }[];
};
