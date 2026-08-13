import { PrismaClient } from '@prisma/client';
import { BITRIX_WEBHOOK_URL } from '@/lib/constants';

const prisma = new PrismaClient();

// Маппинг UF полей из твоей памяти
const UF_MAP = {
  'UF_CRM_1605269817': 'inn',
  'UF_CRM_1745403299': 'newInn',
  'UF_CRM_1696587488771': 'siteUrl',
  'UF_CRM_1696587549662': 'cms',
  'UF_CRM_1780931799': 'certDate',
  'UF_CRM_1780931836': 'testDate',
  'UF_CRM_1780931855': 'launchDate',
  'UF_CRM_1777549192165': 'needOk',
  'UF_CRM_1780931961': 'cloud',
  'UF_CRM_1780932003': 'cloudTestDate',
  'UF_CRM_1777549089614': 'sslStatus',
  'UF_CRM_1777552279762': 'okType',
  'UF_CRM_1696588034362': 'nextContactDate',
} as const;

// Маппинг SOURCE_ID → organization_id
// Заполнишь после создания организаций в БД
const SOURCE_TO_ORG: Record<string, number> = {
  'bspb': 1,
  'sber': 2,
  'vtb': 3,
  'alfa': 4,
  'tinkoff': 5,
  'raiff': 6,
  'otkritie': 7,
  'psb': 8,
};

interface B24Deal {
  ID: string;
  TITLE: string;
  STAGE_ID: string;
  CATEGORY_ID: string;
  ASSIGNED_BY_ID: string;
  CONTACT_ID: string;
  COMPANY_ID: string;
  SOURCE_ID: string;
  DATE_CREATE: string;
  DATE_MODIFY: string;
  COMMENTS: string;
  [key: string]: any; // UF поля
}

export async function syncDeals(mode: 'full' | 'incremental' = 'incremental') {
  const syncState = await prisma.syncState.upsert({
    where: { entityType: 'deals' },
    create: { entityType: 'deals', lastSyncAt: new Date(0), status: 'idle' },
    update: {},
  });

  if (syncState.status === 'running') {
    console.log('Sync already running, skip');
    return { skipped: true };
  }

  await prisma.syncState.update({
    where: { entityType: 'deals' },
    data: { status: 'running', errorMessage: null },
  });

  try {
    let total = 0;
    let updated = 0;
    let created = 0;
    const startTime = Date.now();

    // Определяем фильтр
    const filter: Record<string, any> = {
      'CATEGORY_ID': 26,
    };

    if (mode === 'incremental' && syncState.lastSyncAt > new Date(0)) {
      // Инкрементальная: только изменённые с последней синхронизации
      // Б24 фильтр по DATE_MODIFY не всегда стабилен, используем ID > lastB24Id как fallback
      // или DATE_MODIFY > lastSyncAt
      filter['>DATE_MODIFY'] = syncState.lastSyncAt.toISOString().replace('T', ' ').substring(0, 19);
    }

    // Загружаем пачками по 50 (как у тебя сейчас)
    let start = 0;
    const batchSize = 50;
    let hasMore = true;
    let maxB24Id = syncState.lastB24Id || 0;

    while (hasMore) {
      const params = new URLSearchParams({
        'filter[CATEGORY_ID]': '26',
        'select[0]': 'ID',
        'select[1]': 'TITLE',
        'select[2]': 'STAGE_ID',
        'select[3]': 'CATEGORY_ID',
        'select[4]': 'ASSIGNED_BY_ID',
        'select[5]': 'CONTACT_ID',
        'select[6]': 'COMPANY_ID',
        'select[7]': 'SOURCE_ID',
        'select[8]': 'DATE_CREATE',
        'select[9]': 'DATE_MODIFY',
        'select[10]': 'COMMENTS',
        // Все UF поля — критически важно, как ты помнишь
        'select[11]': 'UF_CRM_1605269817',
        'select[12]': 'UF_CRM_1745403299',
        'select[13]': 'UF_CRM_1696587488771',
        'select[14]': 'UF_CRM_1696587549662',
        'select[15]': 'UF_CRM_1780931799',
        'select[16]': 'UF_CRM_1780931836',
        'select[17]': 'UF_CRM_1780931855',
        'select[18]': 'UF_CRM_1777549192165',
        'select[19]': 'UF_CRM_1780931961',
        'select[20]': 'UF_CRM_1780932003',
        'select[21]': 'UF_CRM_1777549089614',
        'select[22]': 'UF_CRM_1777552279762',
        'select[23]': 'UF_CRM_1696588034362',
        'start': String(start),
      });

      // Добавляем фильтр DATE_MODIFY для инкрементальной
      if (mode === 'incremental' && syncState.lastSyncAt > new Date(0)) {
        params.append('filter[>DATE_MODIFY]', syncState.lastSyncAt.toISOString().replace('T', ' ').substring(0, 19));
      }

      const res = await fetch(`${BITRIX_WEBHOOK_URL}crm.deal.list?${params.toString()}`);
      const data = await res.json();

      if (!data.result || data.result.length === 0) {
        hasMore = false;
        break;
      }

      for (const b24Deal of data.result) {
        const result = await upsertDeal(b24Deal);
        if (result.created) created++;
        else updated++;
        total++;

        const b24Id = parseInt(b24Deal.ID);
        if (b24Id > maxB24Id) maxB24Id = b24Id;
      }

      // Проверяем, есть ли ещё
      if (data.result.length < batchSize) {
        hasMore = false;
      } else {
        start += batchSize;
      }

      // Защита от бесконечного цикла
      if (start > 50000) {
        console.warn('Safety break at 50k');
        hasMore = false;
      }
    }

    const duration = Date.now() - startTime;

    await prisma.syncState.update({
      where: { entityType: 'deals' },
      data: {
        status: 'idle',
        lastSyncAt: new Date(),
        lastB24Id: maxB24Id,
        totalSynced: { increment: total },
      },
    });

    console.log(`Sync completed: ${total} deals (${created} created, ${updated} updated) in ${duration}ms`);
    return { total, created, updated, duration };

  } catch (error) {
    await prisma.syncState.update({
      where: { entityType: 'deals' },
      data: {
        status: 'error',
        errorMessage: error instanceof Error ? error.message : String(error),
      },
    });
    throw error;
  }
}

async function upsertDeal(b24Deal: B24Deal) {
  const b24Id = parseInt(b24Deal.ID);
  const existing = await prisma.deal.findUnique({
    where: { b24Id },
    include: { history: { take: 1, orderBy: { changedAt: 'desc' } } },
  });

  // Парсим UF поля
  const parsed = {
    b24Id: b24Id,
    title: b24Deal.TITLE || null,
    stageId: b24Deal.STAGE_ID || null,
    categoryId: b24Deal.CATEGORY_ID ? parseInt(b24Deal.CATEGORY_ID) : null,
    assignedById: b24Deal.ASSIGNED_BY_ID ? parseInt(b24Deal.ASSIGNED_BY_ID) : null,
    contactId: b24Deal.CONTACT_ID ? parseInt(b24Deal.CONTACT_ID) : null,
    companyId: b24Deal.COMPANY_ID ? parseInt(b24Deal.COMPANY_ID) : null,
    sourceId: b24Deal.SOURCE_ID || null,
    organizationId: b24Deal.SOURCE_ID ? SOURCE_TO_ORG[b24Deal.SOURCE_ID] || null : null,
    inn: b24Deal.UF_CRM_1605269817 || null,
    newInn: b24Deal.UF_CRM_1745403299 || null,
    siteUrl: b24Deal.UF_CRM_1696587488771 || null,
    cms: b24Deal.UF_CRM_1696587549662 || null,
    certDate: parseDate(b24Deal.UF_CRM_1780931799),
    testDate: parseDate(b24Deal.UF_CRM_1780931836),
    launchDate: parseDate(b24Deal.UF_CRM_1780931855),
    needOk: parseBool(b24Deal.UF_CRM_1777549192165),
    cloud: parseBool(b24Deal.UF_CRM_1780931961),
    cloudTestDate: parseDate(b24Deal.UF_CRM_1780932003),
    sslStatus: b24Deal.UF_CRM_1777549089614 || null,
    okType: b24Deal.UF_CRM_1777552279762 || null,
    nextContactDate: parseDate(b24Deal.UF_CRM_1696588034362),
    comments: b24Deal.COMMENTS || null,
    b24DateCreate: b24Deal.DATE_CREATE ? new Date(b24Deal.DATE_CREATE) : null,
    b24DateModify: b24Deal.DATE_MODIFY ? new Date(b24Deal.DATE_MODIFY) : null,
    rawData: b24Deal as any,
    deleted: false,
    lastSyncAt: new Date(),
  };

  if (!existing) {
    // Создаём новую
    const deal = await prisma.deal.create({
      data: parsed,
    });

    // Audit: создание
    await prisma.dealHistory.create({
      data: {
        dealId: deal.id,
        changedAt: new Date(),
        fieldName: 'CREATED',
        oldValue: null,
        newValue: JSON.stringify({ stageId: parsed.stageId, sourceId: parsed.sourceId }),
        b24EventType: 'CREATE',
      },
    });

    return { created: true, deal };
  }

  // Проверяем изменения для audit trail
  const changes: Array<{ field: string; old: string | null; new: string | null }> = [];

  const fieldsToCheck = [
    { key: 'stageId', label: 'STAGE_ID' },
    { key: 'assignedById', label: 'ASSIGNED_BY_ID' },
    { key: 'inn', label: 'INN' },
    { key: 'certDate', label: 'CERT_DATE' },
    { key: 'testDate', label: 'TEST_DATE' },
    { key: 'launchDate', label: 'LAUNCH_DATE' },
    { key: 'needOk', label: 'NEED_OK' },
    { key: 'cloud', label: 'CLOUD' },
    { key: 'sslStatus', label: 'SSL_STATUS' },
    { key: 'okType', label: 'OK_TYPE' },
    { key: 'comments', label: 'COMMENTS' },
  ] as const;

  for (const { key, label } of fieldsToCheck) {
    const oldVal = existing[key as keyof typeof existing];
    const newVal = parsed[key as keyof typeof parsed];
    
    // Сравниваем как строки (для дат тоже подходит)
    const oldStr = oldVal === null ? null : String(oldVal);
    const newStr = newVal === null ? null : String(newVal);
    
    if (oldStr !== newStr) {
      changes.push({ field: label, old: oldStr, new: newStr });
    }
  }

  // Обновляем
  const deal = await prisma.deal.update({
    where: { b24Id },
    data: parsed,
  });

  // Пишем историю
  if (changes.length > 0) {
    await prisma.dealHistory.createMany({
      data: changes.map(c => ({
        dealId: deal.id,
        changedAt: new Date(),
        fieldName: c.field,
        oldValue: c.old,
        newValue: c.new,
        b24EventType: 'UPDATE',
      })),
    });
  }

  return { created: false, deal };
}

function parseDate(val: any): Date | null {
  if (!val) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

function parseBool(val: any): boolean | null {
  if (val === true || val === 'Y' || val === '1' || val === 1) return true;
  if (val === false || val === 'N' || val === '0' || val === 0) return false;
  return null;
}