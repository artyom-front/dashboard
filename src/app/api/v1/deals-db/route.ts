import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/auth';
import { PrismaClient } from '@prisma/client';
import { canAccessBank } from '@/lib/auth/allowlist';

const prisma = new PrismaClient();

// Маппинг URL-параметра ?bank=spb → код организации в БД
const BANK_URL_TO_CODE: Record<string, string> = {
  'spb': 'bspb',
  'sber': 'sber',
  'vtb': 'vtb',
  'alfa': 'alfa',
  'tinkoff': 'tinkoff',
  'raiff': 'raiff',
  'otkritie': 'otkritie',
  'psb': 'psb',
};

// Временный маппинг SOURCE_ID → bank (заполни после Шага 1)
const SOURCE_ID_TO_BANK: Record<string, string> = {
  '21': 'bspb',   // <-- ЗАМЕНИ на свой source_id из Шага 1
  // '21': 'sber',
};

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const bankParam = searchParams.get('bank') || 'all';
  const bankCode = BANK_URL_TO_CODE[bankParam] || bankParam;
  const stageId = searchParams.get('stage');
  const search = searchParams.get('search');
  const dateFrom = searchParams.get('dateFrom');
  const dateTo = searchParams.get('dateTo');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '50');

  if (!canAccessBank(session.user.email, bankParam)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const where: any = { deleted: false };

  // Фильтр по банку: ищем по organization.code ИЛИ по sourceId (fallback)
  if (bankCode !== 'all') {
    const sourceIds = Object.entries(SOURCE_ID_TO_BANK)
      .filter(([_, bank]) => bank === bankCode)
      .map(([id]) => id);

    if (sourceIds.length > 0) {
      where.OR = [
        { organization: { code: bankCode } },
        { sourceId: { in: sourceIds } },
      ];
    } else {
      where.organization = { code: bankCode };
    }
  }

  if (stageId) where.stageId = stageId;

  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { inn: { contains: search, mode: 'insensitive' } },
      { siteUrl: { contains: search, mode: 'insensitive' } },
    ];
  }

  if (dateFrom || dateTo) {
    where.b24DateCreate = {};
    if (dateFrom) where.b24DateCreate.gte = new Date(dateFrom);
    if (dateTo) where.b24DateCreate.lte = new Date(dateTo);
  }

  const skip = (page - 1) * limit;

  const [deals, total] = await Promise.all([
    prisma.deal.findMany({
      where,
      orderBy: { b24DateCreate: 'desc' },
      skip,
      take: limit,
      include: { organization: { select: { code: true, name: true } } },
    }),
    prisma.deal.count({ where }),
  ]);

  // Трансформируем в формат Б24 (фронт ожидает UPPER_CASE поля)
  const mappedDeals = deals.map(d => ({
    ID: String(d.b24Id),
    TITLE: d.title || '',
    STAGE_ID: d.stageId || '',
    CATEGORY_ID: d.categoryId ? String(d.categoryId) : '26',
    ASSIGNED_BY_ID: d.assignedById ? String(d.assignedById) : null,
    CONTACT_ID: d.contactId ? String(d.contactId) : null,
    COMPANY_ID: d.companyId ? String(d.companyId) : null,
    SOURCE_ID: d.sourceId,
    DATE_CREATE: d.b24DateCreate ? d.b24DateCreate.toISOString() : null,
    DATE_MODIFY: d.b24DateModify ? d.b24DateModify.toISOString() : null,
    COMMENTS: d.comments || '',
    UF_CRM_1605269817: d.inn,
    UF_CRM_1745403299: d.newInn,
    UF_CRM_1696587488771: d.siteUrl,
    UF_CRM_1696587549662: d.cms,
    UF_CRM_1780931799: d.certDate ? d.certDate.toISOString().split('T')[0] : null,
    UF_CRM_1780931836: d.testDate ? d.testDate.toISOString().split('T')[0] : null,
    UF_CRM_1780931855: d.launchDate ? d.launchDate.toISOString().split('T')[0] : null,
    UF_CRM_1777549192165: d.needOk ? 'Y' : 'N',
    UF_CRM_1780931961: d.cloud ? 'Y' : 'N',
    UF_CRM_1780932003: d.cloudTestDate ? d.cloudTestDate.toISOString().split('T')[0] : null,
    UF_CRM_1777549089614: d.sslStatus,
    UF_CRM_1777552279762: d.okType,
    UF_CRM_1696588034362: d.nextContactDate ? d.nextContactDate.toISOString().split('T')[0] : null,
    _organizationName: d.organization?.name || null,
  }));

  // KPIs по стадиям
  const kpis = await prisma.deal.groupBy({
    by: ['stageId'],
    where: { deleted: false, ...(bankCode !== 'all' ? where : {}) },
    _count: { stageId: true },
  });

  const kpiMap = kpis.reduce((acc, k) => {
    acc[k.stageId || 'UNKNOWN'] = k._count.stageId;
    return acc;
  }, {} as Record<string, number>);

  return NextResponse.json({
    deals: mappedDeals,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    kpis: kpiMap,
  });
}