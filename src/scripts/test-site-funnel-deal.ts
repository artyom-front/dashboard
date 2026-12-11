/**
 * Сквозной тест создания сделки в воронке «Создание сайта» (category 28).
 * Повторяет поля createSiteDeal из /api/v1/consultation.
 * Тестовая сделка создаётся и СРАЗУ удаляется — в CRM ничего не остаётся.
 *
 * Запуск: BITRIX_WEBHOOK_URL="https://b24.kkm1.ru/rest/<ключ>/" npx tsx src/scripts/test-site-funnel-deal.ts
 */
const WH = process.env.BITRIX_WEBHOOK_URL;
if (!WH) { console.error('Нужна переменная BITRIX_WEBHOOK_URL'); process.exit(1); }

const STAGE_ID = 'C28:NEW';        // стадия «Новая заявка» воронки «Создание сайта»
const CATEGORY_ID = 28;            // воронка «Создание сайта»
const ASSIGNED_BY_ID = '6593';     // ответственный — как в «Облачной кассе»

async function call(method: string, payload?: unknown) {
  const res = await fetch(`${WH}${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  });
  return res.json();
}

async function main() {
  const name = 'ТЕСТ Автоудаление';
  console.log('1) Создаю тестовую сделку в воронке «Создание сайта» (CATEGORY_ID=28, C28:NEW)...');
  const add = await call('crm.deal.add', {
    fields: {
      TITLE: `Создание сайта: ${name} (будет удалена)`,
      STAGE_ID: STAGE_ID,
      CATEGORY_ID: CATEGORY_ID,
      ASSIGNED_BY_ID: ASSIGNED_BY_ID,
      SOURCE_ID: 'WEB_FORM',
      SOURCE_DESCRIPTION: 'ТЕСТ: проверка воронки «Создание сайта» (автоудаление)',
      COMMENTS: ['ТЕСТ: проверка воронки «Создание сайта»', '', `Контакт: ${name}`, `Телефон: +7 000 000-00-00`, '', '— Автоматически —'].join('\n'),
    },
  });
  if (!add.result) { console.error('   ОШИБКА создания:', JSON.stringify(add)); process.exit(1); }
  const dealId = add.result;
  console.log(`   OK, id=${dealId}`);

  console.log('2) Читаю сделку обратно и проверяю воронку/стадию/ответственного...');
  const get = await call('crm.deal.get', { id: dealId });
  const f = get.result;
  const checks = [
    ['CATEGORY_ID = 28', String(f.CATEGORY_ID) === '28'],
    ['STAGE_ID = C28:NEW (Новая заявка)', f.STAGE_ID === 'C28:NEW'],
    ['ASSIGNED_BY_ID = 6593', String(f.ASSIGNED_BY_ID) === '6593'],
  ] as const;
  let ok = true;
  for (const [label, passed] of checks) { console.log(`   ${passed ? 'PASS' : 'FAIL'}: ${label}`); if (!passed) ok = false; }

  console.log('3) Удаляю тестовую сделку...');
  const del = await call('crm.deal.delete', { id: dealId });
  console.log(del.result ? `   OK, сделка ${dealId} удалена — в CRM ничего не осталось` : `   ОШИБКА удаления: ${JSON.stringify(del)} — удалите сделку ${dealId} вручную!`);

  console.log(ok && del.result ? '\nИТОГ: сделка создаётся в воронке «Создание сайта» на стадии «Новая заявка» с ответственным 6593 — всё работает' : '\nИТОГ: есть проблемы, см. FAIL/ОШИБКИ выше');
  process.exit(ok && del.result ? 0 : 1);
}

main().catch((e) => { console.error('Ошибка:', e); process.exit(1); });
