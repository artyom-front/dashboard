import { prisma } from '@/lib/prisma';
import { INTERNAL_SOURCE_IDS, INTERNAL_TITLE_PATTERNS } from '@/domains/bank-dashboard/model/constants';

async function main() {
  console.log('🔍 Поиск внутренних сделок...');

  // Условие: source_id в INTERNAL_SOURCE_IDS ИЛИ title содержит один из паттернов
  const internal = await prisma.deal.updateMany({
    where: {
      OR: [
        { sourceId: { in: INTERNAL_SOURCE_IDS } },
        // Паттерны в title (case-insensitive через raw SQL — ниже)
      ],
    },
    data: { isInternal: true },
  });
  console.log(`  По source_id: обновлено ${internal.count}`);

  // Паттерны в title — через цикл
  let titleCount = 0;
  for (const pattern of INTERNAL_TITLE_PATTERNS) {
    const res = await prisma.$executeRawUnsafe(
      `UPDATE deals SET is_internal = true 
       WHERE NOT is_internal 
         AND LOWER(title) LIKE $1`,
      `%${pattern.toLowerCase()}%`
    );
    titleCount += res;
  }
  console.log(`  По паттернам title: обновлено ${titleCount}`);

  process.exit(0);
}
main();