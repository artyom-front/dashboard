import { prisma } from '@/lib/prisma';
import { env } from '@/domains/shared/config/env';
import { B24_FIELDS, SOURCE_ID_TO_BANK, INTERNAL_SOURCE_IDS, INTERNAL_TITLE_PATTERNS, extractInnFromTitle } from '../model/constants';import type { Prisma } from '@prisma/client';
import { z } from 'zod';
 
const B24DealRawSchema = z.object({ ID: z.string() }).catchall(z.unknown());
type B24DealRaw = z.infer<typeof B24DealRawSchema>;

const STANDARD_SELECT = [
  'ID', 'TITLE', 'STAGE_ID', 'CATEGORY_ID',
  'ASSIGNED_BY_ID', 'CONTACT_ID', 'COMPANY_ID',
  'SOURCE_ID', 'DATE_CREATE', 'DATE_MODIFY', 'COMMENTS',
  'UF_CRM_LAST_TIMELINE_COMMENT', 'UF_CRM_LAST_TIMELINE_COMMENT_DATE',
  'LAST_ACTIVITY_TIME',
  'OPPORTUNITY', 'CURRENCY_ID', 'CLOSEDATE',
  'STAGE_SEMANTIC_ID', 'MOVED_DATE', 'MOVED_BY_ID', 'IS_RECURRING',
] as const;

const UF_SELECT = Object.values(B24_FIELDS);

function str(val: unknown): string | null {
  if (val == null) return null;
  const s = String(val).trim();
  return s || null;
}
function toInt(val: unknown): number | null {
  if (val == null || val === '') return null;
  const n = parseInt(String(val), 10);
  return Number.isFinite(n) ? n : null;
}
function parseDate(val: unknown): Date | null {
  if (!val) return null;
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? null : d;
}
function parseBool(val: unknown): boolean | null {
  const s = String(val).toUpperCase();
  if (['Y', '1', 'TRUE', 'ДА'].includes(s)) return true;
  if (['N', '0', 'FALSE', 'НЕТ'].includes(s)) return false;
  return null;
}

export async function syncDeals(mode: 'full' | 'incremental' = 'incremental') {
  const lockResult = await prisma.syncState.updateMany({
    where: { entityType: 'deals', status: 'idle' },
    data: { status: 'running', errorMessage: null },
  });
  if (lockResult.count === 0) {
    console.log('Sync already running or locked, skipping.');
    return { skipped: true };
  }

  try {
    let totalSynced = 0;
    let start = 0;
    const batchSize = 50;
    let hasMore = true;
    let maxB24Id = 0;

    while (hasMore) {
      const params = new URLSearchParams({ start: String(start) });
      params.append('filter[CATEGORY_ID]', '26');
      [...STANDARD_SELECT, ...UF_SELECT].forEach((field, i) => {
        params.append(`select[${i}]`, field);
      });

      if (mode === 'incremental') {
        const state = await prisma.syncState.findUnique({ where: { entityType: 'deals' } });
        if (state && state.lastSyncAt > new Date(0)) {
          params.append('filter[>DATE_MODIFY]', state.lastSyncAt.toISOString().replace('T', ' ').substring(0, 19));
        }
      }

      const res = await fetch(`${env.BITRIX_WEBHOOK_URL}crm.deal.list?${params.toString()}`);
      if (!res.ok) throw new Error(`Bitrix API error: ${res.status} ${res.statusText}`);
      const data = await res.json();
      const rawDeals = (data.result as B24DealRaw[] | undefined) ?? [];
      if (rawDeals.length === 0) break;

      // 👇 ИСТОРИЯ СТАДИЙ, ШАГ A: читаем предыдущие стадии всех сделок в батче
      const batchIds = rawDeals.map((d) => parseInt(d.ID, 10));
      const existingDeals = await prisma.deal.findMany({
        where: { b24Id: { in: batchIds } },
        select: { b24Id: true, stageId: true },
      });
      const prevStageMap = new Map(existingDeals.map((d) => [d.b24Id, d.stageId]));

      // 👇 ИСТОРИЯ СТАДИЙ, ШАГ B: собираем массив Prisma-операций (upsert + возможный create в history)
      const operations: Prisma.PrismaPromise<unknown>[] = [];

      for (const deal of rawDeals) {
        const b24Id = parseInt(deal.ID, 10);
        if (b24Id > maxB24Id) maxB24Id = b24Id;

        const rawSourceId = str(deal.SOURCE_ID);
        const orgCode = rawSourceId
          ? (SOURCE_ID_TO_BANK[rawSourceId] ?? rawSourceId.toLowerCase())
          : undefined;

        const titleStr = str(deal.TITLE) ?? '';
        const isInternal =
          (rawSourceId ? INTERNAL_SOURCE_IDS.includes(rawSourceId) : false) ||
          INTERNAL_TITLE_PATTERNS.some((p) => titleStr.toUpperCase().includes(p.toUpperCase()));

        let organizationId: number | null = null;
        if (orgCode) {
          const org = await prisma.organization.upsert({
            where: { code: orgCode },
            create: { code: orgCode, name: orgCode.toUpperCase(), b24SourceIds: [orgCode] },
            update: {},
          });
          organizationId = org.id;
        }

        const newStage = str(deal.STAGE_ID);

        const fields = {
          title: str(deal.TITLE),
          stageId: newStage,
          categoryId: toInt(deal.CATEGORY_ID),
          assignedById: toInt(deal.ASSIGNED_BY_ID),
          contactId: toInt(deal.CONTACT_ID),
          companyId: toInt(deal.COMPANY_ID),
          sourceId: rawSourceId,
          inn: str(deal[B24_FIELDS.INN]) ?? str(deal[B24_FIELDS.NEW_INN]) ?? extractInnFromTitle(str(deal.TITLE)),
          newInn: str(deal[B24_FIELDS.NEW_INN]),
          siteUrl: str(deal[B24_FIELDS.SITE]),
          cms: str(deal[B24_FIELDS.CMS]),
          certDate: parseDate(deal[B24_FIELDS.CERT_DATE]),
          testDate: parseDate(deal[B24_FIELDS.TEST_DATE_NEW]) ?? parseDate(deal[B24_FIELDS.TEST_DATE_OLD]),
          launchDate: parseDate(deal[B24_FIELDS.LAUNCH_DATE_NEW]) ?? parseDate(deal[B24_FIELDS.LAUNCH_DATE_OLD]),
          needOk: parseBool(deal[B24_FIELDS.NEED_OK]),
          cloud: parseBool(deal[B24_FIELDS.CLOUD]),
          cloudTestDate: parseDate(deal[B24_FIELDS.CLOUD_TEST_DATE_NEW]) ?? parseDate(deal[B24_FIELDS.CLOUD_TEST_DATE]),
          sslStatus: str(deal[B24_FIELDS.SSL_STATUS]),
          okType: str(deal[B24_FIELDS.OK_TYPE]),
          nextContactDate: parseDate(deal[B24_FIELDS.NEXT_CONTACT_DATE]),
          b24DateCreate: parseDate(deal.DATE_CREATE),
          b24DateModify: parseDate(deal.DATE_MODIFY),
          opportunity: deal.OPPORTUNITY != null && deal.OPPORTUNITY !== ''
            ? (parseFloat(String(deal.OPPORTUNITY)) || null) : null,
          currencyId: str(deal.CURRENCY_ID),
          stageSemanticId: str(deal.STAGE_SEMANTIC_ID),
          closeDate: parseDate(deal.CLOSEDATE),
          movedDate: parseDate(deal.MOVED_DATE),
          movedById: toInt(deal.MOVED_BY_ID),
          rawData: deal as unknown as Prisma.InputJsonValue,
          isInternal, 
        };

        // 🛡 Защита от потери данных: null → undefined (Prisma пропустит поле)
           const updateData = Object.fromEntries(
          Object.entries(fields).map(([k, v]) => [k, v === null ? undefined : v])
        );

            const createData = {
          b24Id,
          ...fields,
          ...(organizationId !== null ? { organizationId } : {}),
        };


         const updateDataObj = {
          ...updateData,
          deleted: false,
          ...(organizationId !== null ? { organizationId } : {}),
        };

        const upsertOp = prisma.deal.upsert({
          where: { b24Id },
          create: createData,
          update: updateDataObj,
        });
        operations.push(upsertOp);

        // 👇 ИСТОРИЯ СТАДИЙ, ШАГ C: фиксируем переход или начальную стадию
        const prevStage = prevStageMap.get(b24Id);

        if (!prevStageMap.has(b24Id) && newStage) {
          // Новая сделка: seed-запись с датой создания
          operations.push(prisma.dealStageHistory.create({
            data: {
              dealB24Id: b24Id,
              fromStageId: null,
              toStageId: newStage,
              changedAt: parseDate(deal.DATE_CREATE) ?? new Date(),
              source: 'seed',
            },
          }));
        } else if (prevStage != null && newStage != null && prevStage !== newStage) {
          // Стадия изменилась: фиксируем переход с реальной датой MOVED_DATE
          operations.push(prisma.dealStageHistory.create({
            data: {
              dealB24Id: b24Id,
              fromStageId: prevStage,
              toStageId: newStage,
              changedAt: parseDate(deal.MOVED_DATE) ?? new Date(),
              changedById: toInt(deal.MOVED_BY_ID),
              source: 'sync',
            },
          }));
        }
      }

      await prisma.$transaction(operations);
      totalSynced += rawDeals.length;

      if (rawDeals.length < batchSize) hasMore = false;
      else start += batchSize;
      if (start > 50000) break;
    }

    await prisma.syncState.update({
      where: { entityType: 'deals' },
      data: { status: 'idle', lastSyncAt: new Date(), lastB24Id: maxB24Id, totalSynced: { increment: totalSynced } },
    });

    return { total: totalSynced, success: true };
  } catch (error) {
    await prisma.syncState.update({
      where: { entityType: 'deals' },
      data: { status: 'error', errorMessage: error instanceof Error ? error.message : String(error) },
    });
    throw error;
  }
}