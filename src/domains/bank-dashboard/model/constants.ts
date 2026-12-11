 
export const BANK_TO_SOURCE_IDS: Record<string, string[]> = {
  bspb: ['21', '7', '42'],  // Все source_id теперь у bspb
  // sber: [],  // пусто, потому что все сделки у bspb
  // vtb: [],
};


export const SOURCE_ID_TO_BANK: Record<string, string> = Object.fromEntries(
  Object.entries(BANK_TO_SOURCE_IDS).flatMap(([bank, ids]) =>
    ids.map((id) => [id, bank])
  )
) as Record<string, string>;

export const INTERNAL_SOURCE_IDS: string[] = [
  // '99',   // пример: раскомментируйте и добавьте нужный source_id
];



export const INTERNAL_TITLE_PATTERNS: string[] = [
  'ТЕСТ',
  'TEST',
  '[TEST]',
  '[ТЕСТ]',
];

// Обратный маппинг для использования в API (bspb → '21')
export const BANK_TO_SOURCE_ID: Record<string, string> = Object.fromEntries(
  Object.entries(BANK_TO_SOURCE_IDS).map(([bank, ids]) => [bank, ids[0]])
) as Record<string, string>;

// 1. Централизованный маппинг всех UF-полей Битрикса
export const B24_FIELDS = {
  INN: 'UF_CRM_1605269817',
  NEW_INN: 'UF_CRM_1745403299',
  SITE: 'UF_CRM_1696587488771',
  CMS: 'UF_CRM_1696587549662',
  CERT_DATE: 'UF_CRM_1780931799',
  TEST_DATE_OLD: 'UF_CRM_1780931836',
  TEST_DATE_NEW: 'UF_CRM_1783350532054',
  LAUNCH_DATE_OLD: 'UF_CRM_1780931855',
  LAUNCH_DATE_NEW: 'UF_CRM_1783350542617',
  NEED_OK: 'UF_CRM_1777549192165',
  CLOUD: 'UF_CRM_1780931961',
  CLOUD_TEST_DATE: 'UF_CRM_1780932003',
  CLOUD_TEST_DATE_NEW: 'UF_CRM_1783350550684',
  SSL_STATUS: 'UF_CRM_1777549089614',
  OK_TYPE: 'UF_CRM_1777552279762',
  NEXT_CONTACT_DATE: 'UF_CRM_1696588034362',
  LAST_COMMENT_DATE: 'UF_CRM_LAST_TIMELINE_COMMENT_DATE',
} as const;

// 2. Словари для UI
export const BANK_NAMES: Record<string, string> = {
  bspb: 'Банк СПБ',
  sber: 'СберБанк',
  vtb: 'ВТБ',
  alfa: 'Альфа-Банк',
  tinkoff: 'Т-Банк',
  raiff: 'Райффайзен',
  otkritie: 'Открытие',
  psb: 'Промсвязьбанк',
};

export const STAGE_MAP: Record<string, string> = {
  'C26:NEW': '1. Новая заявка',
  'C26:1': '2. Лид думает',
  'C26:PREPARATION': '3. Счёт выставлен, ожидается оплата',
  'C26:EXECUTING': '4. Настройка кассы в ЛК/ФНС',
  'C26:UC_7ZSU68': '5. Интеграция Пейкипер/Прямая',
  'C26:UC_F8TPLV': '6. Интеграция CMS/ПС',
  'C26:WON': '7. Сделка завершена',
  'C26:LOSE': '8. Сделка провалена',
};

export const STAGE_COLORS: Record<string, string> = {
  'C26:NEW': 'bg-[#A6DC00] text-black',
  'C26:1': 'bg-[#FFA900] text-black',
  'C26:PREPARATION': 'bg-[#2FC6F6] text-black',
  'C26:EXECUTING': 'bg-[#47e4c2] text-black',
  'C26:UC_7ZSU68': 'bg-[#f69ac1] text-black',
  'C26:UC_F8TPLV': 'bg-[#c4baed] text-black',
  'C26:WON': 'bg-[#7bd500] text-black',
  'C26:LOSE': 'bg-[#FF5752] text-white',
};

// Новый объединённый стиль для DealTable (фон + граница + лейбл)
export const STAGE_STYLES: Record<string, { bg: string; border: string; label: string }> = {
  'C26:NEW': { bg: 'bg-[#A6DC00]/15', border: '#A6DC00', label: 'Новая заявка' },
  'C26:1': { bg: 'bg-[#FFA900]/15', border: '#FFA900', label: 'Лид думает' },
  'C26:PREPARATION': { bg: 'bg-[#2FC6F6]/15', border: '#2FC6F6', label: 'Счёт выставлен' },
  'C26:EXECUTING': { bg: 'bg-[#47e4c2]/15', border: '#47e4c2', label: 'Настройка кассы' },
  'C26:UC_7ZSU68': { bg: 'bg-[#f69ac1]/15', border: '#f69ac1', label: 'Интеграция Paykeeper' },
  'C26:UC_F8TPLV': { bg: 'bg-[#c4baed]/15', border: '#c4baed', label: 'Интеграция CMS' },
  'C26:WON': { bg: 'bg-[#7bd500]/20', border: '#7bd500', label: 'Сделка завершена' },
  'C26:LOSE': { bg: 'bg-[#FF5752]/20', border: '#FF5752', label: 'Сделка провалена' },
};

export const STAGE_STATUS_MAP: Record<string, { label: string; color: string; status: string }> = {
  'C26:NEW': { label: 'Новая заявка', color: 'bg-yellow-100 text-yellow-800', status: 'В процессе' },
  'C26:1': { label: 'Лид думает', color: 'bg-yellow-100 text-yellow-800', status: 'В процессе' },
  'C26:PREPARATION': { label: 'Счёт выставлен', color: 'bg-yellow-100 text-yellow-800', status: 'В процессе' },
  'C26:EXECUTING': { label: 'Настройка кассы', color: 'bg-blue-100 text-blue-800', status: 'В процессе' },
  'C26:UC_7ZSU68': { label: 'Интеграция Пейкипер', color: 'bg-yellow-100 text-yellow-800', status: 'В процессе' },
  'C26:UC_F8TPLV': { label: 'Интеграция CMS', color: 'bg-yellow-100 text-yellow-800', status: 'В процессе' },
  'C26:WON': { label: 'Сделка завершена', color: 'bg-green-100 text-green-800', status: 'Подключена' },
  'C26:LOSE': { label: 'Сделка провалена', color: 'bg-red-100 text-red-800', status: 'Отклонена' },
};

export const SSL_STATUSES: Record<string, string> = {
  '539': 'Выпущен',
  '540': 'Не выпущен',
};

export const OK_TYPES: Record<string, string> = {
  '543': 'Первый ККМ',
  '544': 'Сторонняя',
  '545': 'Уточнить',
  '546': 'Не нужна',
};

export const CLOUD_KASSA_CATEGORY_ID = '26';
 
export function extractInnFromTitle(title: string | null): string | null {
  if (!title) return null;
  const m = title.match(/\b(\d{10}(?:\d{2})?)\b/);
  return m ? m[1] : null;
}