import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/auth';
import { prisma } from '@/lib/prisma';
import { canAccessBank } from '@/lib/auth/allowlist';
import { auditAccessDenied } from '@/lib/audit';
import { BANK_TO_SOURCE_IDS, extractInnFromTitle } from '@/domains/bank-dashboard/model/constants';
import ExcelJS from 'exceljs';
import type { Prisma } from '@prisma/client';

export const dynamic = 'force-dynamic'; 

const BANK_URL_TO_CODE: Record<string, string> = {
  spb: 'bspb', bspb: 'bspb', sber: 'sber', vtb: 'vtb', alfa: 'alfa',
  tinkoff: 'tinkoff', raiff: 'raiff', otkritie: 'otkritie', psb: 'psb',
};

const STAGE_MAP: Record<string, string> = {
  'C26:NEW': '1. Новая заявка',
  'C26:1': '2. Лид думает',
  'C26:PREPARATION': '3. Счёт выставлен',
  'C26:EXECUTING': '4. Настройка кассы',
  'C26:UC_7ZSU68': '5. Интеграция Пейкипер',
  'C26:UC_F8TPLV': '6. Интеграция CMS',
  'C26:WON': '7. Сделка завершена',
  'C26:LOSE': '8. Сделка провалена',
};

const SSL_STATUSES: Record<string, string> = {
  '539': 'Выпущен',
  '540': 'Не выпущен',
};

const OK_TYPES: Record<string, string> = {
  '543': 'Первый ККМ',
  '544': 'Сторонняя',
  '545': 'Уточнить',
  '546': 'Не нужна',
};

const MAX_EXPORT_ROWS = 10000;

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
      resource: 'api.v1.deals-db.export',
      bank: rawBankParam,
    });
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // === Собираем WHERE (аналогично основному API) ===
  const stageId = searchParams.get('stageId')?.trim() || searchParams.get('stage')?.trim() || undefined;
  const search = searchParams.get('search')?.trim() || undefined;
  const dateFrom = searchParams.get('dateFrom')?.trim() || undefined;
  const dateTo = searchParams.get('dateTo')?.trim() || undefined;
  const cert = searchParams.get('cert');
  const cloud = searchParams.get('cloud');
  const launch = searchParams.get('launch');
  const internal = searchParams.get('internal');

  const whereConditions: Prisma.DealWhereInput[] = [{ deleted: false }];

  if (bankCode !== 'all') {
    const sourceIds = BANK_TO_SOURCE_IDS[bankCode] || [];
    if (sourceIds.length > 0) {
      whereConditions.push({
        OR: [
          { organization: { code: bankCode } },
          { sourceId: { in: sourceIds } },
        ],
      });
    } else {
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

  if (cert === 'yes') whereConditions.push({ certDate: { not: null } });
  if (cert === 'no') whereConditions.push({ certDate: null });
  if (cloud === 'yes') whereConditions.push({ cloudTestDate: { not: null } });
  if (cloud === 'no') whereConditions.push({ cloudTestDate: null });
  if (launch === 'yes') whereConditions.push({ launchDate: { not: null } });
  if (launch === 'no') whereConditions.push({ launchDate: null });

  const isAdmin = (session.user as any)?.role === 'admin';
  if (internal === 'show' && isAdmin) {
    // показываем все
  } else if (internal === 'only' && isAdmin) {
    whereConditions.push({ isInternal: true });
  } else {
    whereConditions.push({ isInternal: false });
  }

  const where: Prisma.DealWhereInput = { AND: whereConditions };

  try {
    const deals = await prisma.deal.findMany({
      where,
      orderBy: { b24DateCreate: 'desc' },
      take: MAX_EXPORT_ROWS,
      include: {
        organization: { select: { code: true, name: true } },
      },
    });

    if (deals.length === 0) {
      return NextResponse.json({ error: 'Нет данных для экспорта' }, { status: 404 });
    }

    const ids = deals.map((d) => d.b24Id);

    // 🆕 Загружаем последние комментарии для каждой сделки (поле `comments` в Deal — это отношение, а не строка)
    const lastCommentsRaw = await prisma.dealComment.findMany({
      where: { dealB24Id: { in: ids } },
      orderBy: { createdAt: 'desc' },
      select: { dealB24Id: true, text: true },
    });

    const lastCommentMap = new Map<number, string>();
    for (const c of lastCommentsRaw) {
      if (!lastCommentMap.has(c.dealB24Id)) {
        lastCommentMap.set(c.dealB24Id, c.text);
      }
    }

    // === Создаём XLSX workbook ===
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Bank Dashboard';
    workbook.created = new Date();
    const worksheet = workbook.addWorksheet('Сделки');

    worksheet.columns = [
      { header: 'Дата создания', key: 'dateCreate', width: 14 },
      { header: 'Клиент', key: 'client', width: 50 },
      { header: 'ИНН', key: 'inn', width: 16 },
      { header: 'Сайт', key: 'site', width: 35 },
      { header: 'CMS', key: 'cms', width: 25 },
      { header: 'Стадия', key: 'stage', width: 28 },
      { header: 'Сертификат', key: 'certDate', width: 14 },
      { header: 'Тест', key: 'testDate', width: 14 },
      { header: 'Запуск', key: 'launchDate', width: 14 },
      { header: 'Облачная касса тест', key: 'cloudTestDate', width: 20 },
      { header: 'SSL статус', key: 'sslStatus', width: 14 },
      { header: 'Тип ОК', key: 'okType', width: 16 },
      { header: 'Облако', key: 'cloud', width: 10 },
      { header: 'Комментарии', key: 'comments', width: 60 },
    ];

    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF10385C' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    headerRow.height = 22;

    const dateFormat = 'dd.mm.yyyy';

    for (const d of deals) {
      // ✅ Исправлена опечатка: |a| → ||
      const inn = d.inn || d.newInn || extractInnFromTitle(d.title) || '';
      const lastComment = lastCommentMap.get(d.b24Id) || '';

      const row = worksheet.addRow({
        dateCreate: d.b24DateCreate,
        client: d.title || '',
        inn,
        site: d.siteUrl || '',
        cms: d.cms || '',
        stage: STAGE_MAP[d.stageId || ''] || d.stageId || '',
        certDate: d.certDate,
        testDate: d.testDate,
        launchDate: d.launchDate,
        cloudTestDate: d.cloudTestDate,
        sslStatus: SSL_STATUSES[d.sslStatus || ''] || d.sslStatus || '',
        okType: OK_TYPES[d.okType || ''] || d.okType || '',
        cloud: d.cloud ? 'Да' : 'Нет',
        comments: lastComment,  // ✅ последний комментарий из deal_comments
      });

      [1, 7, 8, 9, 10].forEach((i) => {
        const cell = row.getCell(i);
        if (cell.value instanceof Date) {
          cell.numFmt = dateFormat;
        }
      });

      row.alignment = { vertical: 'top', wrapText: true };
    }

    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: deals.length + 1, column: 14 },
    };

    worksheet.views = [{ state: 'frozen', ySplit: 1 }];

    const buffer = await workbook.xlsx.writeBuffer();
    const filename = `deals-${bankCode}-${new Date().toISOString().slice(0, 10)}.xlsx`;

    return new NextResponse(buffer as ArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error('[deals-db/export] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}