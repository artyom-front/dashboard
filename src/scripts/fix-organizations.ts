import { prisma } from '@/lib/prisma';

async function fixOrgs() {
  // Маппинг: старый SOURCE_ID из Битрикса → правильный код организации в БД
  const mapping: Record<string, string> = {
    '21': 'bspb',
    '7': 'sber',
    '42': 'vtb',
    // Добавьте остальные, если они есть (например, '15': 'alfa')
  };

  for (const [oldCode, newCode] of Object.entries(mapping)) {
    const sourceOrg = await prisma.organization.findUnique({ where: { code: oldCode } });
    const targetOrg = await prisma.organization.findUnique({ where: { code: newCode } });
    
    if (sourceOrg && targetOrg) {
      console.log(`🔄 Перенос сделок из "${oldCode}" в "${newCode}"...`);
      
      // 1. Перепривязываем все сделки к правильной организации
      const updateResult = await prisma.deal.updateMany({
        where: { organizationId: sourceOrg.id },
        data: { organizationId: targetOrg.id },
      });
      console.log(`   ✅ Перенесено сделок: ${updateResult.count}`);

      // 2. Удаляем старую (теперь пустую) организацию
      await prisma.organization.delete({ where: { code: oldCode } });
      console.log(`   🗑 Удалена организация "${oldCode}"`);
      
    } else if (sourceOrg && !targetOrg) {
      // Если целевой организации вдруг нет, просто переименовываем старую
      await prisma.organization.update({
        where: { code: oldCode },
        data: { code: newCode, name: newCode.toUpperCase() },
      });
      console.log(`   ✅ Переименована "${oldCode}" в "${newCode}"`);
    }
  }

  console.log('\n🎉 Организации и связи успешно исправлены!');
  process.exit(0);
}

fixOrgs();