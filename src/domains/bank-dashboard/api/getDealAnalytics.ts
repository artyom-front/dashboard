import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import type { DealDashboardSummary, StageStat } from '../model/types';

const CLOSED_RE = /WON|LOSE|FAIL|CANCEL|REJECT/i;
const WORK_RE = /EXECUTING|PREPARATION|UC_|WORK|PROCESS/i;
const NEW_RE = /NEW/i;

export async function getDealAnalytics(baseWhere: Prisma.DealWhereInput): Promise<DealDashboardSummary> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [total, stageRows, todayCount] = await Promise.all([
    prisma.deal.count({ where: baseWhere }),
    prisma.deal.groupBy({
      by: ['stageId'],
      where: baseWhere,
      _count: { stageId: true },
    }),
    prisma.deal.count({
      where: { AND: [baseWhere, { b24DateCreate: { gte: today } }] },
    }),
  ]);

  const stageStats: StageStat[] = stageRows
    .filter((r) => r.stageId != null)
    .map((r) => ({ stageId: r.stageId as string, count: r._count.stageId }))
    .sort((a, b) => b.count - a.count);

  const inWorkCount = stageStats.filter((s) => WORK_RE.test(s.stageId)).reduce((sum, s) => sum + s.count, 0);
  const newCount = stageStats.filter((s) => NEW_RE.test(s.stageId)).reduce((sum, s) => sum + s.count, 0);

  const suggestedWorkingStageId =
    stageStats.find((s) => WORK_RE.test(s.stageId))?.stageId ??
    stageStats.find((s) => !CLOSED_RE.test(s.stageId))?.stageId;

  return { total, inWorkCount, newCount, todayCount, stageStats, suggestedWorkingStageId };
}