// Проверка универсальной схемы /api/v1/consultation (копия схемы из route.ts)
import { z } from 'zod';

const consultationSchema = z.object({
  funnel: z.enum(['websiteCreation', 'cloudCash']).default('websiteCreation'),
  contactName: z.string().min(1),
  phone: z.string().min(1),
  companyName: z.string().default(''),
  inn: z.union([z.literal(''), z.string().min(10).max(12)]).default(''),
  email: z.union([z.literal(''), z.string().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Некорректный email')]).default(''),
  website: z.string().default(''),
  integration: z.string().default(''),
  needCloudTerminal: z.string().default(''),
  comment: z.string().default(''),
  bankCode: z.string().default(''),
});

const cases: Array<{ name: string; input: unknown; ok: boolean; check?: (d: z.infer<typeof consultationSchema>) => string[] }> = [
  {
    name: 'Новая форма: только ФИО + телефон (funnel не передан → дефолт websiteCreation)',
    input: { contactName: 'Иванов И.И.', phone: '+7 999 249-98-42' },
    ok: true,
    check: (d) => [d.funnel === 'websiteCreation' ? 'OK funnel=websiteCreation' : 'FAIL funnel=' + d.funnel,
                   d.email === '' ? 'OK email=""' : 'FAIL email=' + d.email],
  },
  {
    name: 'Новая форма: funnel="websiteCreation" явно',
    input: { contactName: 'Петров П.П.', phone: '89001234567', funnel: 'websiteCreation' },
    ok: true,
    check: (d) => [d.funnel === 'websiteCreation' ? 'OK' : 'FAIL'],
  },
  {
    name: 'Старая форма cloudCash: полный набор полей',
    input: {
      funnel: 'cloudCash', companyName: 'ООО Ромашка', inn: '7804023410',
      contactName: 'Иванов И.И.', phone: '+7 999 249-98-42', email: 'ivan@mail.ru',
      website: 'example.com', integration: 'API', needCloudTerminal: 'Да',
      comment: 'тест', bankCode: 'sber',
    },
    ok: true,
    check: (d) => [d.funnel === 'cloudCash' ? 'OK' : 'FAIL', d.inn === '7804023410' ? 'OK inn' : 'FAIL inn'],
  },
  {
    name: 'Старая форма cloudCash с ПУСТЫМ email (раньше падало 400) — теперь проходит',
    input: { funnel: 'cloudCash', companyName: 'ООО Ромашка', inn: '7804023410', contactName: 'И.И.', phone: '+7' },
    ok: true,
  },
  { name: 'Без ФИО → ошибка', input: { phone: '+7 999' }, ok: false },
  { name: 'Без телефона → ошибка', input: { contactName: 'Иванов' }, ok: false },
  { name: 'Пустое ФИО → ошибка', input: { contactName: '', phone: '+7' }, ok: false },
  { name: 'Невалидный email → ошибка', input: { contactName: 'Ив', phone: '+7', email: 'bad@' }, ok: false },
  { name: 'Короткий ИНН → ошибка', input: { contactName: 'Ив', phone: '+7', inn: '123', funnel: 'cloudCash' }, ok: false },
  { name: 'Неизвестная воронка → ошибка', input: { contactName: 'Ив', phone: '+7', funnel: 'other' }, ok: false },
];

let fails = 0;
for (const c of cases) {
  const r = consultationSchema.safeParse(c.input);
  const passed = r.success === c.ok;
  if (!passed) fails++;
  console.log(`${passed ? 'PASS' : 'FAIL'} | ${c.name}`);
  if (r.success && c.check) c.check(r.data).forEach((line) => { if (line.startsWith('FAIL')) fails++; console.log('      ' + line); });
  if (!passed) console.log('      получено:', r.success ? 'успех (ожидалась ошибка)' : JSON.stringify(r.error.issues[0]?.message ?? r));
}
console.log(fails === 0 ? '\nВСЕ ТЕСТЫ ПРОЙДЕНЫ' : `\nОШИБОК: ${fails}`);
process.exit(fails === 0 ? 0 : 1);
