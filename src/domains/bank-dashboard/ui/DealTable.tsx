'use client';

import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, HelpCircle, MessageSquare, History } from 'lucide-react';
import type { B24Deal } from '@/domains/bank-dashboard/model/types';
import { STAGE_MAP, OK_TYPES } from '@/domains/bank-dashboard/model/constants';

type DealTableProps = {
  data: B24Deal[];
  total: number;
  page: number;
  perPage: number;
  hasNext: boolean;
  loading?: boolean;
  onPageChange: (page: number) => void;
};

const STAGE_BG_COLORS: Record<string, string> = {
  'C26:NEW': 'bg-[#A6DC00]/15',
  'C26:1': 'bg-[#FFA900]/15',
  'C26:PREPARATION': 'bg-[#2FC6F6]/15',
  'C26:EXECUTING': 'bg-[#47e4c2]/15',
  'C26:UC_7ZSU68': 'bg-[#f69ac1]/15',
  'C26:UC_F8TPLV': 'bg-[#c4baed]/15',
  'C26:WON': 'bg-[#7bd500]/20',
  'C26:LOSE': 'bg-[#FF5752]/20',
};

const STAGE_BORDER_COLORS: Record<string, string> = {
  'C26:NEW': '#A6DC00',
  'C26:1': '#FFA900',
  'C26:PREPARATION': '#2FC6F6',
  'C26:EXECUTING': '#47e4c2',
  'C26:UC_7ZSU68': '#f69ac1',
  'C26:UC_F8TPLV': '#c4baed',
  'C26:WON': '#7bd500',
  'C26:LOSE': '#FF5752',
};

function StageLegendTooltip() {
  const [show, setShow] = useState(false);
  return (
    <div className="relative inline-flex items-center ml-2" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help hover:text-foreground transition-colors" />
      {show && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 rounded-lg border border-border bg-card p-3 shadow-xl z-50">
          <div className="text-xs font-medium mb-2 text-foreground">Цвета стадий:</div>
          <div className="space-y-1.5 text-xs">
            {[
              ['#A6DC00', 'Новая заявка'],
              ['#FFA900', 'Лид думает'],
              ['#2FC6F6', 'Счёт выставлен'],
              ['#47e4c2', 'Настройка кассы'],
              ['#f69ac1', 'Интеграция Paykeeper'],
              ['#c4baed', 'Интеграция CMS'],
              ['#7bd500', 'Сделка завершена'],
              ['#FF5752', 'Сделка провалена'],
            ].map(([c, l]) => (
              <div key={c} className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: c }} />
                <span className="text-foreground">{l}</span>
              </div>
            ))}
          </div>
          <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-px">
            <div className="w-2 h-2 rotate-45 border-r border-b border-border bg-card" />
          </div>
        </div>
      )}
    </div>
  );
}

function getValue(deal: B24Deal, keys: string[]): string {
  const record = deal as B24Deal & Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' || typeof value === 'number') {
      const text = String(value);
      if (text.trim()) return text;
    }
    if (typeof value === 'boolean') return value ? 'Да' : 'Нет';
    if (value && typeof value === 'object' && 'date' in value) {
      const d = (value as { date?: string }).date;
      if (d) return d;
    }
  }
  return '';
}

function formatDate(value: string | undefined | null): string {
  if (!value || value.length < 10) return '';
  return value.slice(0, 10).split('-').reverse().join('.');
}

function formatDateTime(value: string | undefined | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function SkeletonRow() {
  return (
    <tr className="border-b border-border">
      {Array.from({ length: 10 }).map((_, i) => (
        <td key={i} className="px-3 py-3">
          <div className="h-4 w-full animate-pulse rounded bg-muted" />
        </td>
      ))}
    </tr>
  );
}

function DetailCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 break-words text-sm text-foreground">{value || '—'}</div>
    </div>
  );
}

// 🆕 Лента комментариев: виден последний, остальные раскрываются вниз
function CommentTimeline({ comments }: { comments: Array<{ date: string; text: string; authorId?: number | null }> }) {
  const [expanded, setExpanded] = useState(false);

  if (!comments || comments.length === 0) {
    return <div className="text-sm text-muted-foreground">Нет комментариев</div>;
  }

  const visible = expanded ? comments : comments.slice(0, 1);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <MessageSquare className="h-4 w-4" />
        Лента комментариев ({comments.length})
      </div>
      <div className="space-y-2">
        {visible.map((c, i) => (
          <div key={i} className="rounded-lg border border-border bg-background p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="text-[11px] text-muted-foreground">{formatDateTime(c.date)}</div>
              {c.authorId && <div className="text-[11px] text-muted-foreground">ID: {c.authorId}</div>}
            </div>
            <div className="mt-1 text-sm text-foreground whitespace-pre-wrap break-words">
              {c.text || '(пустой комментарий)'}
            </div>
          </div>
        ))}
      </div>
      {comments.length > 1 && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-[#2FC6F6] hover:underline cursor-pointer"
        >
          {expanded ? 'Свернуть' : `Показать ещё ${comments.length - 1}`}
        </button>
      )}
    </div>
  );
}

// 🆕 История стадий: виден последний переход, остальные раскрываются
function StageTimeline({ history }: { history: Array<{ from: string | null; to: string; date: string }> }) {
  const [expanded, setExpanded] = useState(false);

  if (!history || history.length === 0) {
    return <div className="text-sm text-muted-foreground">Нет истории переходов</div>;
  }

  const visible = expanded ? history : history.slice(0, 1);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <History className="h-4 w-4" />
        История стадий ({history.length})
      </div>
      <div className="space-y-2">
        {visible.map((h, i) => (
          <div key={i} className="rounded-lg border border-border bg-background p-3">
            <div className="text-[11px] text-muted-foreground mb-1">{formatDateTime(h.date)}</div>
            <div className="flex items-center gap-2 text-sm">
              {h.from && (
                <>
                  <span className="text-muted-foreground">{STAGE_MAP[h.from] || h.from}</span>
                  <span className="text-muted-foreground">→</span>
                </>
              )}
              <span className="font-medium text-foreground">{STAGE_MAP[h.to] || h.to}</span>
            </div>
          </div>
        ))}
      </div>
      {history.length > 1 && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-[#2FC6F6] hover:underline cursor-pointer"
        >
          {expanded ? 'Свернуть' : `Показать ещё ${history.length - 1}`}
        </button>
      )}
    </div>
  );
}

export function DealTable({ data, total, page, perPage, hasNext, loading = false, onPageChange }: DealTableProps) {
  const [expandedId, setExpandedId] = useState<string | number | null>(null);
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const canPrev = page > 1 && !loading;
  const canNext = hasNext && !loading;
  const skeletonRows = useMemo(() => Array.from({ length: 8 }), []);

  return (
    <section className="card-surface soft-shadow overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="text-base font-semibold text-foreground flex items-center">
          Таблица клиентов
          <StageLegendTooltip />
        </div>
        <div className="text-sm text-muted-foreground">
          Всего: <span className="font-medium text-foreground">{total}</span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-[8%] px-3 py-3 font-medium">Дата</th>
              <th className="w-[14%] px-3 py-3 font-medium">Клиент</th>
              <th className="w-[10%] px-3 py-3 font-medium">ИНН</th>
              <th className="w-[12%] px-3 py-3 font-medium">Исполнитель</th>
              <th className="w-[12%] px-3 py-3 font-medium">Стадия</th>
              <th className="w-[10%] px-3 py-3 font-medium text-center">Посл. контакт</th>
              <th className="w-[9%] px-3 py-3 font-medium text-center">Сертификат</th>
              <th className="w-[9%] px-3 py-3 font-medium text-center">Тест</th>
              <th className="w-[9%] px-3 py-3 font-medium text-center">Запуск</th>
              <th className="w-[7%] px-3 py-3 font-medium text-center">ОК</th>
            </tr>
          </thead>
          <tbody>
            {loading && data.length === 0
              ? skeletonRows.map((_, i) => <SkeletonRow key={i} />)
              : data.length > 0
                ? data.map((deal, index) => {
                    const id = deal.ID;
                    const expanded = expandedId === id;
                    const stageId = deal.STAGE_ID || '';
                    const borderColor = STAGE_BORDER_COLORS[stageId] || '#6b7280';
                    const bgColor = STAGE_BG_COLORS[stageId] || '';
                    const okValue = getValue(deal, ['UF_CRM_1777552279762']);

                    // 🆕 Новые поля из API
                    const assignedByName = getValue(deal, ['ASSIGNED_BY_NAME', 'ASSIGNED_BY_ID']);
                    const lastContactDate = getValue(deal, ['LAST_CONTACT_DATE']);
                    const stageSince = getValue(deal, ['STAGE_SINCE']);

                    // 🆕 Парсинг лент (если они есть в ответе API)
                    const commentsRaw = (deal as any)._comments || [];
                    const stageHistoryRaw = (deal as any)._stageHistory || [];

                    return (
                      <Fragment key={String(id ?? `${page}-${index}`)}>
                        <tr
                          role="button"
                          tabIndex={0}
                          aria-expanded={expanded}
                          onClick={() => setExpandedId(expanded ? null : id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setExpandedId(expanded ? null : id);
                            }
                          }}
                          style={{ borderLeft: `3px solid ${borderColor}` }}
                          className={[
                            'cursor-pointer border-b border-border transition-colors duration-200',
                            bgColor,
                            expanded ? 'bg-opacity-30' : 'hover:bg-opacity-40',
                          ].join(' ')}
                        >
                          <td className="px-3 py-3 align-top text-sm text-foreground">
                            <div className="flex items-center gap-1">
                              <ChevronDown
                                className={[
                                  'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                                  expanded ? 'rotate-180' : '',
                                ].join(' ')}
                              />
                              {formatDate(deal.DATE_CREATE)}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-sm text-foreground">
                            <div className="truncate font-medium max-w-[200px]" title={deal.TITLE}>
                              {deal.TITLE}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-sm text-foreground">
                            <div className="truncate font-mono text-xs" title={getValue(deal, ['UF_CRM_1605269817'])}>
                              {getValue(deal, ['UF_CRM_1605269817']) || '—'}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-sm text-foreground">
                            <div className="truncate" title={assignedByName}>
                              {assignedByName || '—'}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-sm text-foreground">
                            <div className="truncate" title={STAGE_MAP[stageId] || stageId}>
                              {STAGE_MAP[stageId] || stageId}
                            </div>
                            {stageSince && (
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                с {formatDate(stageSince)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top text-center text-sm text-foreground">
                            {formatDate(lastContactDate) || '—'}
                          </td>
                          <td className="px-3 py-3 align-top text-center text-sm text-foreground">
                            {formatDate(getValue(deal, ['UF_CRM_1780931799'])) || '—'}
                          </td>
                          <td className="px-3 py-3 align-top text-center text-sm text-foreground">
                            {formatDate(getValue(deal, [
                              'UF_CRM_1780931836',
                              'UF_CRM_1783350532054',
                            ])) || '—'}
                          </td>
                          <td className="px-3 py-3 align-top text-center text-sm text-foreground">
                            {formatDate(getValue(deal, [
                              'UF_CRM_1780931855',
                              'UF_CRM_1783350542617',
                            ])) || '—'}
                          </td>
                          <td className="px-3 py-3 align-top text-center text-sm text-foreground">
                            {okValue === '543' ? '✅' : '❌'}
                          </td>
                        </tr>
                        <tr>
                          <td colSpan={10} className="p-0">
                            <div
                              className={[
                                'grid overflow-hidden transition-all duration-300 ease-out',
                                expanded ? 'grid-rows-[1fr] opacity-100' : 'grid grid-rows-[0fr] opacity-0',
                              ].join(' ')}
                            >
                              <div className="overflow-hidden">
                                <div className="border-b border-border bg-muted/20 px-4 py-4">
                                  <div className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                                    Детали заявки #{deal.ID}
                                  </div>
                                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 mb-4">
                                    <DetailCard label="Сайт" value={getValue(deal, ['UF_CRM_1696587488771'])} />
                                    <DetailCard label="CMS / Интеграция" value={getValue(deal, ['UF_CRM_1696587549662'])} />
                                    <DetailCard
                                      label="Облачная касса тест"
                                      value={formatDate(getValue(deal, [
                                        'UF_CRM_1780932003',
                                        'UF_CRM_1783350550684',
                                      ]))}
                                    />
                                    <DetailCard
                                      label="Дата связи"
                                      value={formatDate(getValue(deal, [
                                        'LAST_CONTACT_DATE',                    // 🔑 теперь из ленты комментариев
                                        'UF_CRM_LAST_TIMELINE_COMMENT_DATE',
                                        'LAST_ACTIVITY_TIME',
                                        'UF_CRM_1696588034362',
                                      ]))}
                                    />
                                    <DetailCard
                                      label="Контакты клиента"
                                      value={
                                        [
                                          getValue(deal, ['CONTACT_NAME']),
                                          getValue(deal, ['CONTACT_PHONE']),
                                          getValue(deal, ['CONTACT_EMAIL']),
                                        ]
                                          .filter(Boolean)
                                          .join(' / ') || '—'
                                      }
                                    />
                                    <DetailCard label="Тип ОК" value={OK_TYPES[okValue] || okValue || '—'} />
                                  </div>

                                  {/* 🆕 Раскрывающиеся ленты */}
                                  <div className="grid gap-4 md:grid-cols-2">
                                    <CommentTimeline comments={commentsRaw} />
                                    <StageTimeline history={stageHistoryRaw} />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })
                : (
                  <tr>
                    <td colSpan={10} className="px-4 py-12 text-center text-sm text-muted-foreground">
                      Нет заявок по выбранным условиям
                    </td>
                  </tr>
                )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-border px-4 py-3">
        <button
          type="button"
          aria-disabled={!canPrev}
          onClick={() => { if (canPrev) onPageChange(page - 1); }}
          className="rounded-xl border border-border bg-card px-3 py-2 text-sm transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          Назад
        </button>
        <div className="text-sm text-muted-foreground">
          Страница {page} из {totalPages}
        </div>
        <button
          type="button"
          aria-disabled={!canNext}
          onClick={() => { if (canNext) onPageChange(page + 1); }}
          className="rounded-xl border border-border bg-card px-3 py-2 text-sm transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          Вперёд
        </button>
      </div>
    </section>
  );
}