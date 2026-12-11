import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🔍 Поиск уникальных assignedById...');

  const deals = await prisma.$queryRaw<Array<{ assigned_by_id: number | null }>>`
    SELECT DISTINCT assigned_by_id FROM deals WHERE assigned_by_id IS NOT NULL
  `;

  console.log(`Найдено уникальных ID: ${deals.length}`);

  let created = 0;
  for (const { assigned_by_id } of deals) {
    if (assigned_by_id === null) continue;

    try {
      // Проверка: есть ли уже пользователь
      const existing = await prisma.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM b24_users WHERE id = ${assigned_by_id}
      `;

      if (existing.length === 0) {
        // ⚠️ Вставляем БЕЗ created_at — он появится после db push
        await prisma.$executeRawUnsafe(
          `INSERT INTO b24_users (id, name, active, updated_at) 
           VALUES ($1, $2, true, NOW())`,
          assigned_by_id,
          `B24 User #${assigned_by_id}`
        );
        created++;
        console.log(`  ✅ Создан placeholder для ID ${assigned_by_id}`);
      } else {
        console.log(`  ⏭  ID ${assigned_by_id} уже существует`);
      }
    } catch (e) {
      console.error(`  ❌ Ошибка для ID ${assigned_by_id}:`, (e as Error).message);
    }
  }

  console.log(`\n✅ Всего создано placeholder-пользователей: ${created}`);
  process.exit(0);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });