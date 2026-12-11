import { prisma } from '@/lib/prisma';
import { env } from '@/domains/shared/config/env';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const toInt = (v: unknown) => {
  if (v == null || v === '') return null;
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) ? n : null;
};

// 🔑 КЛЮЧЕВАЯ ФУНКЦИЯ: безопасный парсинг даты
function parseDate(val: unknown): Date {
  if (!val) return new Date(); // фолбэк на текущее время
  const d = new Date(String(val));
  if (isNaN(d.getTime())) return new Date(); // фолбэк при Invalid Date
  return d;
}

async function syncCommentsForDeal(dealB24Id: number): Promise<number> {
  let start = 0;
  let count = 0;

  while (true) {
    const params = new URLSearchParams({ start: String(start) });
    params.append('filter[ENTITY_TYPE]', 'deal');
    params.append('filter[ENTITY_ID]', String(dealB24Id));

    const res = await fetch(`${env.BITRIX_WEBHOOK_URL}crm.timeline.comment.list?${params}`);
    if (!res.ok) throw new Error(`B24 error: ${res.status}`);
    const data = await res.json();
    const comments = (data.result as Array<Record<string, unknown>>) ?? [];
    if (!comments.length) break;

    await prisma.$transaction(comments.map((c) => {
        const b24Id = parseInt(String(c.ID), 10);
        // 🔑 B24 возвращает CREATED / UPDATED (а не CREATED_TIME)
        const createdAt = parseDate(c.CREATED ?? c.CREATED_TIME ?? c.DATE_CREATE);
        const updatedAt = parseDate(c.UPDATED ?? c.UPDATED_TIME);
        const text = String(c.COMMENT ?? '').trim();

        return prisma.dealComment.upsert({
            where: { b24Id },
            create: {
            b24Id,
            dealB24Id,
            authorId: toInt(c.AUTHOR_ID),
            text: text || '(пустой комментарий)',
            createdAt,
            updatedAt,
            },
            update: {
            text: text || '(пустой комментарий)',
            createdAt,   // 🔑 теперь обновляем и дату!
            updatedAt,
            },
        });
    }));

    count += comments.length;
    if (comments.length < 50) break;
    start += 50;
  }
  return count;
}

async function main() {
  const deals = await prisma.deal.findMany({
    where: { deleted: false },
    select: { b24Id: true },
  });

  let total = 0;
  for (const { b24Id } of deals) {
    total += await syncCommentsForDeal(b24Id);
    await sleep(150);
  }

  console.log(`✅ Комментариев синхронизировано: ${total}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});