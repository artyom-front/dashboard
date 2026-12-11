function getEnvVar(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (!value) {
    throw new Error(`Missing environment variable ${key}. Please check your .env file.`);
  }
  return value;
}

function getEnvVarOptional(key: string): string | undefined {
  return process.env[key];
}

export const env = {
  DATABASE_URL: getEnvVar('DATABASE_URL'),
  BITRIX_WEBHOOK_URL: getEnvVar('BITRIX_WEBHOOK_URL', getEnvVarOptional('BITRIX_WEBHOOK')),
  
  // 🆕 Измените на опциональную (скриптам синхронизации не нужен секрет авторизации)
  NEXTAUTH_SECRET: getEnvVarOptional('NEXTAUTH_SECRET'),
  
  B24_WEBHOOK_SECRET: getEnvVarOptional('B24_WEBHOOK_SECRET'),
  BANK_AUTH_ALLOWLIST_JSON: getEnvVarOptional('BANK_AUTH_ALLOWLIST_JSON'),
  NEXTAUTH_URL: getEnvVarOptional('NEXTAUTH_URL'),
} as const;

// 🆕 Алиас для обратной совместимости (старый код использует env.bitrixWebhook)
export const bitrixWebhook = env.BITRIX_WEBHOOK_URL;

export default env;