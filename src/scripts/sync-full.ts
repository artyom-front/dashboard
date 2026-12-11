import { syncDeals } from '@/domains/bank-dashboard/api/syncDeals';

console.log('🚀 Starting full sync...');
syncDeals('full')
  .then(result => {
    console.log('✅ Full sync completed:', result);
    process.exit(0);
  })
  .catch(err => {
    console.error('❌ Full sync failed:', err);
    process.exit(1);
  });
