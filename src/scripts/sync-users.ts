
import { prisma } from '@/lib/prisma';
import { env } from '@/domains/shared/config/env';

const str = (v: unknown) => (v == null ? null : String(v).trim() || null);

async function main() {
  let start = 0;
  let total = 0;

  while (true) {
    const res = await fetch(`${env.BITRIX_WEBHOOK_URL}user.get?start=${start}`);
    if (!res.ok) throw new Error(`B24 error: ${res.status}`);
    const data = await res.json();
    const users = (data.result as Array<Record<string, unknown>>) ?? [];
    if (!users.length) break;

    await prisma.$transaction(users.map((u) =>
      prisma.b24User.upsert({
        where: { id: parseInt(String(u.ID), 10) },
        create: {
          id: parseInt(String(u.ID), 10),
          email: str(u.EMAIL),
          name: str(u.NAME),
          lastName: str(u.LAST_NAME),
          active: String(u.ACTIVE).toUpperCase() === 'Y',
        },
        update: {
          email: str(u.EMAIL),
          name: str(u.NAME),
          lastName: str(u.LAST_NAME),
          active: String(u.ACTIVE).toUpperCase() === 'Y',
        },
      })
    ));

    total += users.length;
    if (users.length < 50) break;
    start += 50;
  }

  console.log(`✅ Пользователей синхронизировано: ${total}`);
  process.exit(0);
}
main();