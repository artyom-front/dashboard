import { syncDeals } from '@/domains/bank-dashboard/api/syncDeals';

async function main() {
  console.log('🚀 Запуск syncDeals напрямую...');
  const result = await syncDeals('full');
  console.log('✅ Результат:', result);
  process.exit(0);
}

main().catch((e) => {
  console.error('❌ Ошибка:', e);
  process.exit(1);
});