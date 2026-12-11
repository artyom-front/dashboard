import { syncDeals } from '@/domains/bank-dashboard/api/syncDeals';

console.log('🔄 Starting incremental sync...');

syncDeals('incremental')
  .then(result => {
    if (result.skipped) {
      console.log('⏭ Sync skipped (already running or locked)');
    } else {
      console.log('✅ Incremental sync completed:', result);
    }
    process.exit(0);
  })
  .catch(err => {
    console.error('❌ Incremental sync failed:', err);
    process.exit(1);
  });