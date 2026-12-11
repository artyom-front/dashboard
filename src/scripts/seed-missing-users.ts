import { prisma } from '@/lib/prisma';

async function main() {
  console.log('🔍 Поиск сделок с assignedById, которых нет в b24_users...');
  
  const deals = await prisma.deal.findMany({
    where: { assignedById: { not: null } },
    select: { assignedById: true },
    distinct: ['assignedById'],
  });

  let created = 0;
  for (const { assignedById } of deals) {
    if (assignedById === null) continue;
    
    const exists = await prisma.b24User.findUnique({ where: { id: assignedById } });
    if (!exists) {
      await prisma.b24User.create({
        data: {
          id: assignedById,
          name: `B24 User #${assignedById}`,
          lastName: null,
          email: null,
          active: true,
        },
      });
      created++;
    }
  }

  console.log(`✅ Создано placeholder-пользователей: ${created}`);
  console.log('Теперь можно запустить prisma db push');
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});