import { prisma } from '@/lib/prisma';

async function main() {
  // Если клиент старый — эта строка упадёт с "Unknown argument assignedById"
  const c = await prisma.deal.count({ where: { assignedById: { not: null } } });
  console.log('✅ Prisma Client актуален! Сделок с assignedById:', c);
  process.exit(0);
}
main();