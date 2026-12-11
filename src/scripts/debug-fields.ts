import { prisma } from '@/lib/prisma';

async function main() {
  const total = await prisma.deal.count();
  console.log(`\n📊 Всего сделок: ${total}\n`);

  // Сколько непустых значений в каждой колонке
  const columns = [
    'inn', 'newInn', 'siteUrl', 'cms', 'certDate', 'testDate', 'launchDate',
    'needOk', 'cloud', 'sslStatus', 'okType', 'nextContactDate',
    'comments', 'assignedById', 'contactId',
  ] as const;

  console.log('Заполненность колонок:');
  for (const col of columns) {
    const filled = await prisma.deal.count({ where: { [col]: { not: null } } });
    console.log(`  ${col.padEnd(16)} ${String(filled).padStart(4)} / ${total}`);
  }

  // Что Битрикс реально прислал в последний раз (сырой снимок)
  const sample = await prisma.deal.findFirst({ orderBy: { b24Id: 'desc' } });
  if (sample?.rawData) {
    const raw = sample.rawData as Record<string, unknown>;
    console.log('\n🔑 Ключи в rawData (что прислал Битрикс):');
    console.log(Object.keys(raw).join(', '));
  }

  process.exit(0);
}

main();