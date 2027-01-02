import type { ListSettings, OwnBlock, OwnCard, Period } from '@trame/contracts';
import * as m from '@/paraglide/messages.js';
import type { Type } from '@/shared/data/shapes.ts';
import { fieldOf, measureName } from '../chartText.ts';
import { STEP_NAME } from '@/features/views/TableTools.tsx';

/** What the cards of a dashboard are called (spec 088). */
export const OWN_NAME: Record<OwnBlock, () => string> = {
  figures: m.dash_figures,
  stages: m.overview_by_stage,
  coming: m.overview_coming,
};
export const ORDER_NAME: Record<ListSettings['order'], () => string> = {
  latest: m.dash_latest,
  coming: m.overview_coming,
  notice: m.notice_title,
};
export const PERIOD_NAME: Record<Period, () => string> = {
  '30d': m.dash_period_30d,
  '3m': m.dash_period_3m,
  '12m': m.dash_period_12m,
  year: m.dash_period_year,
};

/** A card's own name, else what it shows in words: right in every language, and after every change. */
export function cardName(card: OwnCard, type: Type): string {
  if (card.name) return card.name;
  if ('list' in card) return ORDER_NAME[card.list.order]();
  const { chart } = card;
  // A sum is what one expects of an amount: its name is enough; another calculation says so.
  const added = chart.measure.op === 'sum' && fieldOf(type, chart.measure.field);
  const measure = added ? added.label : measureName(chart, type);
  const by = fieldOf(type, chart.by?.field);
  if (!by || chart.form === 'figure' || chart.form === 'progress') return measure;
  return by.kind === 'date'
    ? m.dash_over({ measure, step: STEP_NAME[chart.by?.step ?? 'month']() })
    : m.dash_by({ measure, field: by.label });
}
