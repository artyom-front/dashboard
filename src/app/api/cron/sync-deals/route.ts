import { NextRequest, NextResponse } from 'next/server';
import { syncDeals } from '@/domains/bank-dashboard/api/syncDeals';
export const dynamic = 'force-dynamic'; 
// Защита cron endpoint'а
const CRON_SECRET = process.env.CRON_SECRET;

export async function GET(req: NextRequest) {
  // Проверяем секрет (Vercel, render, или свой cron)
  const auth = req.headers.get('authorization');
  if (CRON_SECRET && auth !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Сначала инкрементальная
    const result = await syncDeals('incremental');
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}