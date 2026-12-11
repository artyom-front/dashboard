import { prisma } from '@/lib/prisma';

function parseDate(val: unknown): Date | null {
  if (!val) return null;
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? null : d;
}

function toInt(val: unknown): number | null {
  if (val == null || val === '') return null;
  const n = parseInt(String(val), 10);
  return Number.isFinite(n) ? n : null;
}

async function main() {
  // 1. Удаляем старые seed-записи
  const deleted = await prisma.dealStageHistory.deleteMany({ where: { source: 'seed' } });
  console.log(`🗑 Удалено старых seed-записей: ${deleted.count}`);

  // 2. Читаем сделки вместе с rawData (там лежат MOVED_DATE и MOVED_BY_ID)
  const deals = await prisma.deal.findMany({
    where: { deleted: false, stageId: { not: null } },
    select: { b24Id: true, stageId: true, b24DateCreate: true, rawData: true },
  });

  console.log(`Найдено сделок: ${deals.length}`);

  let created = 0;

  for (const deal of deals) {
    const raw = (deal.rawData ?? {}) as Record<string, unknown>;
    const currentStage = deal.stageId!;
    const createdAt = deal.b24DateCreate ?? parseDate(raw.DATE_CREATE) ?? new Date();
    const movedAt = parseDate(raw.MOVED_DATE) ?? parseDate(raw.DATE_MODIFY);

    const ops = [];

    // 📌 Точка 1: сделка создана (начальная стадия воронки)
    ops.push(prisma.dealStageHistory.create({
      data: {
        dealB24Id: deal.b24Id,
        fromStageId: null,
        toStageId: 'C26:NEW',
        changedAt: createdAt,
        source: 'seed',
      },
    }));

    // 📌 Точка 2: переход в текущую стадию (если сделка уже не в NEW)
    if (currentStage !== 'C26:NEW') {
      ops.push(prisma.dealStageHistory.create({
        data: {
          dealB24Id: deal.b24Id,
          fromStageId: 'C26:NEW',
          toStageId: currentStage,
          changedAt: movedAt ?? createdAt,
          changedById: toInt(raw.MOVED_BY_ID),
          source: 'seed',
        },
      }));
    }

    await prisma.$transaction(ops);
    created += ops.length;
  }

  console.log(`✅ Создано записей истории: ${created}`);
  process.exit(0);
}

main();