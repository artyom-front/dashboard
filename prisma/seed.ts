import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const banks = [
    { code: 'bspb', name: 'БСПБ', b24SourceIds: ['bspb'] },
    { code: 'sber', name: 'Сбер', b24SourceIds: ['sber'] },
    { code: 'vtb', name: 'ВТБ', b24SourceIds: ['vtb'] },
    { code: 'alfa', name: 'Альфа', b24SourceIds: ['alfa'] },
    { code: 'tinkoff', name: 'Тинькофф', b24SourceIds: ['tinkoff'] },
    { code: 'raiff', name: 'Райффайзен', b24SourceIds: ['raiff'] },
    { code: 'otkritie', name: 'Открытие', b24SourceIds: ['otkritie'] },
    { code: 'psb', name: 'ПСБ', b24SourceIds: ['psb'] },
  ];

  for (const bank of banks) {
    await prisma.organization.upsert({
      where: { code: bank.code },
      update: {},
      create: bank,
    });
  }

  console.log('✅ Organizations seeded:', banks.map(b => b.code).join(', '));
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });