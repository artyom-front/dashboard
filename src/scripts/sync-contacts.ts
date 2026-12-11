import { prisma } from '@/lib/prisma';
import { env } from '@/domains/shared/config/env';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  let start = 0;
  let total = 0;

  while (true) {
    const params = new URLSearchParams({ start: String(start) });
    ['ID', 'NAME', 'LAST_NAME', 'PHONE', 'EMAIL'].forEach((f, i) =>
      params.append(`select[${i}]`, f)
    );

    const res = await fetch(`${env.BITRIX_WEBHOOK_URL}crm.contact.list?${params}`);
    if (!res.ok) throw new Error(`B24 error: ${res.status}`);
    const data = await res.json();
    const contacts = (data.result as Array<Record<string, unknown>>) ?? [];
    if (!contacts.length) break;

    await prisma.$transaction(contacts.map((c) => {
      const phones = Array.isArray(c.PHONE)
        ? (c.PHONE as Array<{ VALUE?: string }>).map((p) => p?.VALUE).filter(Boolean).join(', ')
        : null;
      const emails = Array.isArray(c.EMAIL)
        ? (c.EMAIL as Array<{ VALUE?: string }>).map((e) => e?.VALUE).filter(Boolean).join(', ')
        : null;

      return prisma.b24Contact.upsert({
        where: { id: parseInt(String(c.ID), 10) },
        create: {
          id: parseInt(String(c.ID), 10),
          name: c.NAME ? String(c.NAME) : null,
          lastName: c.LAST_NAME ? String(c.LAST_NAME) : null,
          phone: phones,
          email: emails,
        },
        update: {
          name: c.NAME ? String(c.NAME) : null,
          lastName: c.LAST_NAME ? String(c.LAST_NAME) : null,
          phone: phones,
          email: emails,
        },
      });
    }));

    total += contacts.length;
    if (contacts.length < 50) break;
    start += 50;
    await sleep(150);
  }

  console.log(`✅ Контактов синхронизировано: ${total}`);
  process.exit(0);
}
main();