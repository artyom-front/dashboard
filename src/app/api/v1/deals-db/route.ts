import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/auth';
import { prisma } from '@/lib/prisma';
import { canAccessBank } from '@/lib/auth/allowlist';
import { auditAccessDenied } from '@/lib/audit';
import { getDealAnalytics } from '@/domains/bank-dashboard/api/getDealAnalytics';
import { B24_FIELDS, BANK_TO_SOURCE_ID, BANK_TO_SOURCE_IDS, extractInnFromTitle } from '@/domains/bank-dashboard/model/constants'; // 🆕 добавлен extractInnFromTitle
import type { Prisma } from '@prisma/client';

export const dynamic = 'force-dynamic'; 

const BANK_URL_TO_CODE: Record<string, string> = {
  spb: 'bspb', bspb: 'bspb', sber: 'sber', vtb: 'vtb', alfa: 'alfa',
  tinkoff: 'tinkoff', raiff: 'raiff', otkritie: 'otkritie', psb: 'psb',
};

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawBankParam = searchParams.get('bank') || 'all';
  const bankCode = rawBankParam === 'all'
    ? 'all'
    : (BANK_URL_TO_CODE[rawBankParam.toLowerCase()] || rawBankParam.toLowerCase());

  if (!canAccessBank(session.user.email, bankCode)) {
    auditAccessDenied({
      email: session.user.email,
      reason: 'bank_scope_denied',
      resource: 'api.v1.deals-db',
      bank: rawBankParam,
    });
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(1000, Math.max(1, parseInt(searchParams.get('limit') || searchParams.get('perPage') || '50', 10) || 50));

  const stageId = searchParams.get('stageId')?.trim() || searchParams.get('stage')?.trim() || undefined;
  const search = searchParams.get('search')?.trim() || undefined;
  const dateFrom = searchParams.get('dateFrom')?.trim() || undefined;
  const dateTo = searchParams.get('dateTo')?.trim() || undefined;

  // 🆕 Фильтры по флагам
  const cert = searchParams.get('cert');
  const cloud = searchParams.get('cloud');
  const launch = searchParams.get('launch');

  const internal = searchParams.get('internal');
  const isAdmin = session.user.role === 'admin';
  const whereConditions: Prisma.DealWhereInput[] = [{ deleted: false }];

  if (internal === 'show' && isAdmin) {
    // Админ явно просит показать все — не фильтруем
  } else if (internal === 'only' && isAdmin) {
    // Админ просит показать только внутренние
    whereConditions.push({ isInternal: true });
  } else {
    // По умолчанию: скрываем внутренние от всех (и от менеджеров всегда)
    whereConditions.push({ isInternal: false });
  }


  if (bankCode !== 'all') {
      const sourceIds = BANK_TO_SOURCE_IDS[bankCode] || [];
      
      if (sourceIds.length > 0) {
        // Фильтруем по организации ИЛИ по любому из source_id
        whereConditions.push({
          OR: [
            { organization: { code: bankCode } },
            { sourceId: { in: sourceIds } },
          ],
        });
      } else {
        // Если source_id нет, фильтруем только по организации
        whereConditions.push({ organization: { code: bankCode } });
      }
    }

  if (stageId) whereConditions.push({ stageId });

  if (search) {
    whereConditions.push({
      OR: [
        { title: { contains: search, mode: 'insensitive' } },
        { inn: { contains: search, mode: 'insensitive' } },
        { siteUrl: { contains: search, mode: 'insensitive' } },
      ],
    });
  }

  if (dateFrom || dateTo) {
    const dateFilter: Prisma.DateTimeFilter<'Deal'> = {};
    if (dateFrom) dateFilter.gte = new Date(dateFrom);
    if (dateTo) dateFilter.lte = new Date(dateTo);
    whereConditions.push({ b24DateCreate: dateFilter });
  }

  // 🆕 Применение фильтров cert/cloud/launch
  if (cert === 'yes') whereConditions.push({ certDate: { not: null } });
  if (cert === 'no') whereConditions.push({ certDate: null });

  if (cloud === 'yes') whereConditions.push({ cloudTestDate: { not: null } });
  if (cloud === 'no') whereConditions.push({ cloudTestDate: null });

  if (launch === 'yes') whereConditions.push({ launchDate: { not: null } });
  if (launch === 'no') whereConditions.push({ launchDate: null });

  const where: Prisma.DealWhereInput = { AND: whereConditions };
  const skip = (page - 1) * limit;

  try {
    const [deals, total, summary] = await Promise.all([
      prisma.deal.findMany({
        where,
        orderBy: { b24DateCreate: 'desc' },
        skip,
        take: limit,
        include: { 
          organization: { select: { code: true, name: true } }, 
          assignee: true 
        },
      }),
      prisma.deal.count({ where }),
      getDealAnalytics(where),
    ]);

    const ids = deals.map((d) => d.b24Id);

    const [comments, stages, contacts] = await Promise.all([
      prisma.dealComment.findMany({
        where: { dealB24Id: { in: ids } },
        orderBy: { createdAt: 'desc' },
        select: { dealB24Id: true, createdAt: true, text: true, authorId: true },
      }),
      prisma.dealStageHistory.findMany({
        where: { dealB24Id: { in: ids } },
        orderBy: { changedAt: 'desc' },
        select: { dealB24Id: true, fromStageId: true, toStageId: true, changedAt: true },
      }),
      prisma.b24Contact.findMany({
        where: {
          id: {
            in: deals
              .map((d) => d.contactId)
              .filter((x): x is number => x != null),
          },
        },
        select: { id: true, name: true, lastName: true, phone: true, email: true },
      }),
    ]);

    const lastContactMap = new Map<number, { date: Date; text: string; authorId: number | null }>();
    for (const c of comments) {
      if (!lastContactMap.has(c.dealB24Id)) {
        lastContactMap.set(c.dealB24Id, { date: c.createdAt, text: c.text, authorId: c.authorId });
      }
    }

    const stageSinceMap = new Map<number, Date>();
    for (const s of stages) {
      if (!stageSinceMap.has(s.dealB24Id)) {
        stageSinceMap.set(s.dealB24Id, s.changedAt);
      }
    }

    const contactMap = new Map(contacts.map((c) => [c.id, c]));

    const dateOnly = (d: Date | null | undefined) => (d ? d.toISOString().split('T')[0] : null);

    const mappedDeals = deals.map((d) => {
      const lastContact = lastContactMap.get(d.b24Id);
      
      const dealComments = comments
        .filter(c => c.dealB24Id === d.b24Id)
        .map(c => ({
          date: c.createdAt.toISOString(),
          text: c.text,
          authorId: c.authorId,
        }));

      const dealStageHistory = stages
        .filter(s => s.dealB24Id === d.b24Id)
        .map(s => ({
          from: s.fromStageId,
          to: s.toStageId,
          date: s.changedAt.toISOString(),
        }));

      const contact = d.contactId != null ? contactMap.get(d.contactId) : undefined;

      return {
        ID: String(d.b24Id),
        TITLE: d.title || '',
        STAGE_ID: d.stageId || '',
        DATE_CREATE: d.b24DateCreate?.toISOString() || null,
        DATE_MODIFY: d.b24DateModify?.toISOString() || null,
        ASSIGNED_BY_ID: d.assignedById != null ? String(d.assignedById) : null,
        ASSIGNED_BY_NAME: d.assignee
          ? [d.assignee.name, d.assignee.lastName].filter(Boolean).join(' ').trim() || null
          : null,
        CONTACT_NAME: contact
          ? [contact.name, contact.lastName].filter(Boolean).join(' ').trim() || null
          : null,
        CONTACT_PHONE: contact?.phone ?? null,
        CONTACT_EMAIL: contact?.email ?? null,
        COMMENTS: lastContact?.text ?? '',
        LAST_CONTACT_DATE: lastContact?.date?.toISOString() ?? null,
        LAST_COMMENT_DATE: lastContact?.date?.toISOString() ?? null,
        STAGE_SINCE: stageSinceMap.get(d.b24Id)?.toISOString() ?? null,
        _comments: dealComments,
        _stageHistory: dealStageHistory,
        // 🆕 ИНН с фолбэком на извлечение из названия
        [B24_FIELDS.INN]: d.inn || d.newInn || extractInnFromTitle(d.title),
        [B24_FIELDS.NEW_INN]: d.newInn,
        [B24_FIELDS.SITE]: d.siteUrl,
        [B24_FIELDS.CMS]: d.cms,
        [B24_FIELDS.CERT_DATE]: dateOnly(d.certDate),
        [B24_FIELDS.TEST_DATE_OLD]: dateOnly(d.testDate),
        [B24_FIELDS.TEST_DATE_NEW]: dateOnly(d.testDate),
        [B24_FIELDS.LAUNCH_DATE_OLD]: dateOnly(d.launchDate),
        [B24_FIELDS.LAUNCH_DATE_NEW]: dateOnly(d.launchDate),
        [B24_FIELDS.NEED_OK]: d.needOk == null ? null : (d.needOk ? 'Y' : 'N'),
        [B24_FIELDS.CLOUD]: d.cloud == null ? null : (d.cloud ? 'Y' : 'N'),
        [B24_FIELDS.CLOUD_TEST_DATE]: dateOnly(d.cloudTestDate),
        [B24_FIELDS.SSL_STATUS]: d.sslStatus,
        [B24_FIELDS.OK_TYPE]: d.okType,
        [B24_FIELDS.NEXT_CONTACT_DATE]: dateOnly(d.nextContactDate),
        _organizationName: d.organization?.name || null,
      };
    });

    const totalPages = Math.ceil(total / limit);
    const hasNext = page < totalPages;

    return NextResponse.json({
      deals: mappedDeals,
      total,
      page,
      perPage: limit,
      hasNext,
      meta: { total, page, limit, totalPages, hasNext },
      summary,
    });
  } catch (error) {
    console.error('[deals-db] Fetch error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}