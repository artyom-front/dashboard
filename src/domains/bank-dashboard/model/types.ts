// src/domains/bank-dashboard/model/types.ts

export interface B24Contact {
  ID: string;
  NAME: string;
  LAST_NAME: string;
  PHONE?: Array<{ VALUE: string; VALUE_TYPE?: string }>;
  EMAIL?: Array<{ VALUE: string; VALUE_TYPE?: string }>;
}

export interface B24User {
  ID: string;
  NAME: string;
  LAST_NAME: string;
  EMAIL: string;
}

export interface B24Deal {
  ID: string;
  TITLE: string;
  STAGE_ID: string;
  DATE_CREATE: string;
  DATE_MODIFY?: string;
  // LAST_ACTIVITY_TIME?: string;
  UF_CRM_LAST_TIMELINE_COMMENT_DATE?: string;
  ASSIGNED_BY_ID?: string;
  ASSIGNED_BY_NAME?: string;
  CONTACT_ID?: string;
  CONTACT_NAME?: string;
  CONTACT_PHONE?: string;
  CONTACT_EMAIL?: string;
  // COMMENTS?: string;
  UF_CRM_LAST_TIMELINE_COMMENT?: string;  

  // ИНН / сайт / CMS
  UF_CRM_1605269817?: string;   // ИНН / КПП / ОГРН
  UF_CRM_1745403299?: string;   // ИНН (новое)
  UF_CRM_1696587488771?: string;// Сайт
  UF_CRM_1696587549662?: string;// CMS

  // Даты — старые ID (оставлены для обратной совместимости)
  UF_CRM_1780931799?: string;   // DB_Сертификат
  UF_CRM_1780931836?: string;   // DB_Тест (старый)
  UF_CRM_1780931855?: string;   // DB_Запуск (старый)
  UF_CRM_1780932003?: string;   // DB_ОблачнаяКассаТест (старый)

  // Даты — новые ID (куда сейчас пишутся данные в Б24)
  UF_CRM_1783350532054?: string; // Дата теста (новая)
  UF_CRM_1783350542617?: string; // Дата запуска (новая)
  UF_CRM_1783350550684?: string; // OK тест / Облачная касса тест (новая)

  // Булевы / enum
  UF_CRM_1777549192165?: string; // Облачная касса (bool)
  UF_CRM_1780931961?: string;   // DB_ОблачнаяКасса (bool)
  UF_CRM_1777549089614?: string;// SSL статус (enum: 539/540)
  UF_CRM_1777552279762?: string;// Тип ОК (enum: 543-546)
  UF_CRM_1696588034362?: string;// Дата следующего контакта

  // Прочее
  UF_CRM_BANK_CODE?: string;    // Код банка

  // Защита от новых полей — не вырезает неизвестные UF
  [key: string]: unknown;
}

export type StageStat = {
  stageId: string;
  count: number;
};

export type DealDashboardSummary = {
  total: number;
  inWorkCount: number;
  newCount: number;
  todayCount: number;
  stageStats: StageStat[];
  suggestedWorkingStageId?: string;
};

export type FetchDealsResult = {
  deals: B24Deal[];
  total: number;
  page: number;
  perPage: number;
  hasNext: boolean;
  summary: DealDashboardSummary;
};

export interface ParsedDeal {
  id: string | number;
  dateCreate: string;
  title: string;
  inn: string;
  assignedName: string;
  site: string;
  contacts: string;
  integration: string;
  certDate: string;
  sslStatus: string;
  testDate: string;
  launchDate: string;
  needOk: string;
  okType: string;
  installedOk: string;
  okTestDate: string;
  lastContact: string;
  comments: string;
  stage: string;
  stageColor: string;
  stageStatus: string;
}