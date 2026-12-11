import { prisma } from '@/lib/prisma';

async function debug() {
  console.log(' Проверка базы данных...\n');

  // 1. Сколько всего сделок?
  const totalDeals = await prisma.deal.count();
  console.log(`📊 Всего сделок в базе: ${totalDeals}`);

  // 2. Какие организации есть?
  const orgs = await prisma.organization.findMany({
    select: { code: true, name: true, _count: { select: { deals: true } } },
  });
  console.log('\n🏦 Организации:');
  orgs.forEach(o => console.log(`   - ${o.code}: ${o.name} (сделок: ${o._count.deals})`));

  // 3. Пример первой сделки
  const firstDeal = await prisma.deal.findFirst({
    include: { organization: true },
    orderBy: { b24DateCreate: 'desc' },
  });
  
  if (firstDeal) {
    console.log('\n📄 Первая сделка:');
    console.log(`   ID: ${firstDeal.b24Id}`);
    console.log(`   Title: ${firstDeal.title}`);
    console.log(`   Source ID: ${firstDeal.sourceId}`);
    console.log(`   Organization: ${firstDeal.organization?.code || 'NULL'}`);
    console.log(`   Stage: ${firstDeal.stageId}`);
  }

  // 4. Проверка фильтра (как в API)
  const filteredDeals = await prisma.deal.findMany({
    where: {
      deleted: false,
      OR: [
        { organization: { code: 'bspb' } },
        { sourceId: 'bspb' },
      ],
    },
    take: 5,
  });
  
  console.log(`\n🎯 Сделок для банка "bspb": ${filteredDeals.length}`);

  process.exit(0);
}

debug();