import { prisma } from '@/lib/prisma';

async function main() {
  const bspb = await prisma.organization.upsert({
    where: { code: 'bspb' },
    create: { code: 'bspb', name: 'Банк СПБ', b24SourceIds: [] },
    update: {},
  });

  // Привязываем только сделки БЕЗ организации (те самые 16)
  const res = await prisma.deal.updateMany({
    where: { organizationId: null },
    data: { organizationId: bspb.id },
  });

  console.log(`✅ Привязано сделок к bspb: ${res.count}`);
  process.exit(0);
}
main();