// src/lib/constants.ts
export const BITRIX_WEBHOOK_URL = process.env.BITRIX_WEBHOOK_URL!;

if (!BITRIX_WEBHOOK_URL) {
  throw new Error('BITRIX_WEBHOOK_URL is not defined in .env');
}