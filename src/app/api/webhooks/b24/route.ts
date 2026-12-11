import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic'; 

export async function POST(req: NextRequest) {
  // 1. Проверка секрета (токен в query-параметре)
  const token = req.nextUrl.searchParams.get('token');
  const secret = process.env.B24_WEBHOOK_SECRET;
  if (!secret || token !== secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Bad payload' }, { status: 400 });

  // B24 шлёт: { event: 'ONCRMDEALUPDATE', data: { ID, FIELDS, FIELDS_BEFORE }, ts }
  const event: string = body.event ?? '';
  const data = body.data ?? {};
  const fields = data.FIELDS ?? {};
  const before = data.FIELDS_BEFORE ?? {};
  const b24Id = parseInt(String(data.ID ?? fields.ID ?? ''), 10);

  if (!Number.isFinite(b24Id)) return NextResponse.json({ ok: true });

  try {
    // Сделка должна существовать в БД (иначе FK-ошибка)
    const dealExists = await prisma.deal.findUnique({
      where: { b24Id },
      select: { b24Id: true },
    });
    if (!dealExists) return NextResponse.json({ ok: true });

    if (event === 'ONCRMDEALADD') {
      const stageId = fields.STAGE_ID ? String(fields.STAGE_ID) : null;
      if (stageId) {
        await prisma.dealStageHistory.create({
          data: {
            dealB24Id: b24Id,
            fromStageId: null,
            toStageId: stageId,
            changedAt: new Date(),
            source: 'webhook',
          },
        });
      }
    }

    if (event === 'ONCRMDEALUPDATE') {
      const from = before.STAGE_ID ? String(before.STAGE_ID) : null;
      const to = fields.STAGE_ID ? String(fields.STAGE_ID) : null;

      // Стадия изменилась → фиксируем переход
      if (to && from !== to) {
        const exists = await prisma.dealStageHistory.findFirst({
          where: { dealB24Id: b24Id, fromStageId: from, toStageId: to },
        });
        if (!exists) {
          await prisma.dealStageHistory.create({
            data: {
              dealB24Id: b24Id,
              fromStageId: from,
              toStageId: to,
              changedAt: new Date(),
              changedById: parseInt(String(fields.MODIFIED_BY ?? fields.MOVED_BY_ID ?? '')) || null,
              source: 'webhook',
            },
          });
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[b24-webhook] error:', e);
    return NextResponse.json({ error: 'Internal' }, { status: 500 });
  }
}