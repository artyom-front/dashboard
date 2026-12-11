import { prisma } from '@/lib/prisma';

async function main() {
  console.log('🔓 Разблокировка синхронизации...');
  
  const result = await prisma.syncState.upsert({
    where: { entityType: 'deals' },
    create: {
      entityType: 'deals',
      status: 'idle',
      lastSyncAt: new Date(0),
      totalSynced: 0,
    },
    update: {
      status: 'idle',
      errorMessage: null,
    },
  });
  
  console.log('✅ Sync state:', result.status);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});