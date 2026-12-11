   import { prisma } from '@/lib/prisma';

   async function unlock() {
     await prisma.syncState.update({
       where: { entityType: 'deals' },
       data: { status: 'idle', errorMessage: null },
     });
     console.log('✅ Синхронизация успешно разблокирована! Статус изменён на "idle".');
     process.exit(0);
   }

   unlock();