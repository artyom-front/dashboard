import { prisma } from '@/lib/prisma';

async function main() {
  console.log('🧪 Creating test deal with assignedById...');
  
  const deal = await prisma.deal.create({
    data: {
      b24Id: 999999,
      title: 'Test deal',
      assignedById: 1,
    },
  });
  console.log('✅ Created:', deal.b24Id);
  
  await prisma.deal.delete({ where: { b24Id: 999999 } });
  console.log('✅ Deleted test deal');
  process.exit(0);
}

main().catch((e) => {
  console.error('❌ Error:', e.message);
  process.exit(1);
});