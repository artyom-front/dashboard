import { NextRequest, NextResponse } from 'next/server';
import { bitrixWebhook } from '@/domains/shared/config/env';  // ✅ только bitrixWebhook
import { z } from 'zod';


export const dynamic = 'force-dynamic';

/**
 * 🆕 УНИВЕРСАЛЬНАЯ ФОРМА ЗАЯВКИ → воронки CRM Битрикс24 (b24.kkm1.ru)
 *
 * Поддерживаются две воронки (данные проверены через REST 11.12.2026):
 *   • websiteCreation → «Создание сайта» : CATEGORY_ID = 28, первая стадия «Новая заявка» = C28:NEW
 *   • cloudCash       → «Облачная касса» : CATEGORY_ID = 26, первая стадия «Новая заявка» = C26:NEW
 *
 * КАК НАЙТИ ДАННЫЕ НОВОЙ ВОРОНКИ (когда появится третья воронка):
 *   1) Открыть канбан воронки в Битрикс24: CRM → Сделки → нужная воронка.
 *      Число в конце URL — это CATEGORY_ID: /crm/deal/kanban/category/28/ → CATEGORY_ID = 28.
 *   2) Узнать ID стадий воронки — GET-запрос к своему вебхуку:
 *      {BITRIX_WEBHOOK_URL}crm.dealcategory.stage.list?id=28
 *      (возвращает список стадий; первая стадия «Новая заявка» имеет STATUS_ID = C28:NEW).
 *   3) Добавить значения в константы SITE_CATEGORY_ID / SITE_STAGE_ID ниже (или создать новую пару).
 *   4) Ответственный (ASSIGNED_BY_ID) — один и тот же для обеих воронок, как в «Облачной кассе».
 */

// ─────────────────────────────────────────────────────────────────────────────
// Воронка «Облачная касса» — БЕЗ ИЗМЕНЕНИЙ (код сохранён)
// ─────────────────────────────────────────────────────────────────────────────
const ASSIGNED_BY_ID = '6593';   // ✅ ответственный (Игорь Старостин) — одинаковый для всех воронок
const STAGE_ID = 'C26:NEW';      //    стадия «Новая заявка» воронки «Облачная касса»
const CATEGORY_ID = 26;          //    воронка «Облачная касса» (/crm/deal/kanban/category/26/)

// ─────────────────────────────────────────────────────────────────────────────
// 🆕 Воронка «Создание сайта» (/crm/deal/kanban/category/28/)
// ─────────────────────────────────────────────────────────────────────────────
const SITE_STAGE_ID = 'C28:NEW';       // стадия «Новая заявка» воронки «Создание сайта»
const SITE_CATEGORY_ID = 28;           // ID воронки «Создание сайта»

const BANK_SOURCE_MAP: Record<string, string> = { bspb: 'bspb', sber: 'sber', vtb: 'vtb', alfa: 'alfa', tinkoff: 'tinkoff', raiff: 'raiff', otkritie: 'otkritie', psb: 'psb' };

/**
 * 🆕 Универсальная схема: обязательны только ФИО (contactName) и Телефон (phone).
 * Параметр funnel выбирает воронку (по умолчанию — «Создание сайта»).
 * Поля старой формы «Облачной кассы» стали опциональными — прежняя форма
 * (если кто-то отправит funnel: 'cloudCash') продолжает работать без изменений.
 */
const consultationSchema = z.object({
  funnel: z.enum(['websiteCreation', 'cloudCash']).default('websiteCreation'), // 🆕
  contactName: z.string().min(1), // ФИО — обязательно
  phone: z.string().min(1),       // Номер телефона — обязательно
  companyName: z.string().default(''),
  inn: z.union([z.literal(''), z.string().min(10).max(12)]).default(''),
  email: z.union([z.literal(''), z.string().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Некорректный email')]).default(''),
  website: z.string().default(''),
  integration: z.string().default(''),
  needCloudTerminal: z.string().default(''),
  comment: z.string().default(''),
  bankCode: z.string().default(''),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const data = consultationSchema.parse(body);
    const contactResult = await createContact(data);
    if (!contactResult.result) throw new Error('Failed to create contact: ' + JSON.stringify(contactResult));
    const contactId = contactResult.result;
    // 🆕 Выбор воронки: «Создание сайта» (28) по умолчанию, «Облачная касса» (26) — прежняя логика
    const dealResult = data.funnel === 'websiteCreation'
      ? await createSiteDeal(data, contactId)
      : await createDeal(data, contactId);
    if (!dealResult.result) throw new Error('Failed to create deal: ' + JSON.stringify(dealResult));
    return NextResponse.json({ success: true, dealId: dealResult.result, contactId, funnel: data.funnel });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error', details: error.issues }, { status: 400 });
    console.error('Consultation error:', error);
    return NextResponse.json({ error: 'Failed to process consultation request' }, { status: 500 });
  }
}

async function createContact(data: z.infer<typeof consultationSchema>) {
  const nameParts = data.contactName.trim().split(/\s+/);
  const lastName = nameParts[0] || ''; const firstName = nameParts[1] || ''; const secondName = nameParts[2] || '';
  // 🆕 EMAIL отправляем только если заполнен (универсальная форма: ФИО + Телефон, email нет)
  const fields: Record<string, unknown> = {
    NAME: firstName, LAST_NAME: lastName, SECOND_NAME: secondName,
    PHONE: [{ VALUE: data.phone, VALUE_TYPE: 'WORK' }],
    SOURCE_ID: 'WEB_FORM',
    SOURCE_DESCRIPTION: data.funnel === 'websiteCreation'
      ? 'Форма заявки «Создание сайта» (дашборд)'
      : 'Форма заявки на консультацию (дашборд)',
  };
  if (data.email) fields.EMAIL = [{ VALUE: data.email, VALUE_TYPE: 'WORK' }];
  // ✅ Заменено env.bitrixWebhook на bitrixWebhook
  return (await fetch(`${bitrixWebhook}crm.contact.add`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })).json();
}

/**
 * 🆕 Сделка в воронке «Создание сайта»:
 * CATEGORY_ID = 28, STAGE_ID = C28:NEW («Новая заявка»), ответственный — как в «Облачной кассе».
 */
async function createSiteDeal(data: z.infer<typeof consultationSchema>, contactId: number) {
  const comments = [
    'Заявка на создание сайта через форму дашборда', '',
    `Контакт: ${data.contactName}`,
    `Телефон: ${data.phone}`,
    ...(data.comment ? ['', 'Комментарий:', data.comment] : []),
    '', '— Автоматически —',
  ].join('\n');
  return (await fetch(`${bitrixWebhook}crm.deal.add`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: {
    TITLE: `Создание сайта: ${data.contactName}`,
    STAGE_ID: SITE_STAGE_ID,          // 🆕 C28:NEW — стадия «Новая заявка»
    CATEGORY_ID: SITE_CATEGORY_ID,   // 🆕 28 — воронка «Создание сайта»
    ASSIGNED_BY_ID,                  // ✅ 6593 — тот же ответственный, что и в «Облачной кассе»
    CONTACT_ID: contactId,
    SOURCE_ID: 'WEB_FORM',
    SOURCE_DESCRIPTION: 'Форма заявки «Создание сайта» (дашборд)',
    COMMENTS: comments,
  } }) })).json();
}

// ─────────────────────────────────────────────────────────────────────────────
// ✅ Сделка в воронке «Облачная касса» — прежний код, БЕЗ ИЗМЕНЕНИЙ
// ─────────────────────────────────────────────────────────────────────────────
async function createDeal(data: z.infer<typeof consultationSchema>, contactId: number) {
  const sourceId = data.bankCode ? (BANK_SOURCE_MAP[data.bankCode.toLowerCase()] || 'WEB_FORM') : 'WEB_FORM';
  const comments = ['Заявка на консультацию через форму дашборда', '', `Организация: ${data.companyName}`, `ИНН: ${data.inn}`, `Контакт: ${data.contactName}`, `Телефон: ${data.phone}`, `Email: ${data.email}`, `Сайт: ${data.website}`, `Интеграция: ${data.integration}`, `Облачная касса: ${data.needCloudTerminal}`, ...(data.comment ? ['', 'Комментарий:', data.comment] : []), '', '— Автоматически —'].join('\n');
  // ✅ Заменено env.bitrixWebhook на bitrixWebhook
  return (await fetch(`${bitrixWebhook}crm.deal.add`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { TITLE: `Консультация: ${data.companyName}`, COMPANY_TITLE: data.companyName, STAGE_ID, CATEGORY_ID, ASSIGNED_BY_ID, CONTACT_ID: contactId, SOURCE_ID: sourceId, SOURCE_DESCRIPTION: 'Форма заявки на консультацию (дашборд)', COMMENTS: comments, UF_CRM_1605269817: data.inn, UF_CRM_1696587488771: data.website, UF_CRM_1696587549662: data.integration } }) })).json();
}