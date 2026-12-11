import { prisma } from '@/lib/prisma';

async function main() {
  const deals = await prisma.deal.count();
  const comments = await prisma.dealComment.count();
  const stageHistory = await prisma.dealStageHistory.count();
  const users = await prisma.b24User.count();

  // Сделки с ФИО (связанные с B24User)
  const withAssignee = await prisma.deal.count({
    where: { assignee: { isNot: null } },
  });

  console.log('\n📊 Статистика базы данных:');
  console.log(`  Сделок:                 ${deals}`);
  console.log(`  Сделок с ФИО:           ${withAssignee}`);
  console.log(`  Комментариев ленты:     ${comments}`);
  console.log(`  Записей истории стадий: ${stageHistory}`);
  console.log(`  B24User:                ${users}`);

  // Топ-5 сделок с наибольшим числом комментариев
  const topDeals = await prisma.deal.findMany({
    include: {
      _count: { select: { comments: true, stageHistory: true } },
      assignee: { select: { name: true, lastName: true } },
      organization: { select: { code: true, name: true } },
    },
    orderBy: { comments: { _count: 'desc' } },
    take: 5,
  });

  console.log('\n🏆 Топ-5 сделок по кол-ву комментариев:');
  topDeals.forEach((d, i) => {
    const fio = d.assignee
      ? [d.assignee.name, d.assignee.lastName].filter(Boolean).join(' ')
      : '—';
    console.log(
      `  ${i + 1}. [${d.b24Id}] "${d.title?.slice(0, 50)}" — ${d._count.comments} комм., ` +
      `${d._count.stageHistory} переходов. Отв: ${fio}. Банк: ${d.organization?.code || '—'}`
    );
  });

  // Распределение по стадиям
  const stageStats = await prisma.deal.groupBy({
    by: ['stageId'],
    where: { deleted: false },
    _count: { stageId: true },
    orderBy: { _count: { stageId: 'desc' } },
  });

  console.log('\n📈 Распределение по стадиям:');
  stageStats.forEach((s) => {
    console.log(`  ${s.stageId?.padEnd(20)} ${s._count.stageId}`);
  });

  process.exit(0);
}

main();