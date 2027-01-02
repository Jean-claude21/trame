import type {
  ChartForm,
  ChartPoint,
  ChartSettings,
  DateStep,
  Measured,
  MeasureOp,
  Names,
} from '@trame/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import type { Field, Type, Value } from '@/shared/data/shapes.ts';
import { formatAmount, formatNumber, formatValue } from '@/shared/words/format.ts';
import { groupText } from '@/shared/words/table.ts';

/** What the console says of a chart (spec 042): the figures come from `@trame/contracts`. */
export const FORM_NAME: Record<ChartForm, () => string> = {
  figure: m.chart_figure,
  line: m.chart_line,
  columns: m.chart_columns,
  bars: m.chart_bars,
  days: m.chart_days,
  progress: m.chart_progress,
};
/** The question each form answers: how one is chosen. */
export const FORM_FOR: Record<ChartForm, () => string> = {
  figure: m.chart_figure_for,
  line: m.chart_line_for,
  columns: m.chart_columns_for,
  bars: m.chart_bars_for,
  days: m.chart_days_for,
  progress: m.chart_progress_for,
};
export const OP_NAME: Record<MeasureOp, () => string> = {
  count: m.chart_count,
  sum: m.sum_sum,
  avg: m.sum_avg,
  min: m.sum_min,
  max: m.sum_max,
};

const tag = () => (getLocale() === 'fr' ? 'fr-FR' : 'en-GB');
export const fieldOf = (type: Type, key: string | undefined) =>
  type.fields.find((f) => f.key === key);

export function measureName(chart: ChartSettings, type: Type): string {
  const field = fieldOf(type, chart.measure.field);
  return field
    ? m.chart_measured({ op: OP_NAME[chart.measure.op](), field: field.label })
    : m.chart_count();
}

/** A measure as people read it, exactly; a dash when there is none. */
export function measuredText(field: Field | undefined, measured: Measured): string {
  if (measured.exact === null) return '—';
  return field
    ? formatValue(field, measured.exact as Value)
    : formatNumber(measured.exact as number);
}
/** A plain number in the words of the measure: a target, a pace. */
export function numberText(field: Field | undefined, n: number, currency?: string): string {
  const cur = currency ?? (field?.kind === 'money' ? field.currency : undefined);
  if (!field) return formatNumber(Math.round(n * 10) / 10);
  return formatValue(
    field,
    cur ? { amount: n.toFixed(2), currency: cur } : Math.round(n * 10) / 10,
  );
}

/** An amount without its cents, where the eye compares; anything else as it is. */
export const wholeText = (field: Field | undefined, n: number): string =>
  field?.kind === 'money' && field.currency
    ? formatAmount({ amount: n.toFixed(2), currency: field.currency }, { decimals: 0 })
    : numberText(field, n);

export function pointText(
  by: Field,
  point: Pick<ChartPoint, 'value' | 'by' | 'folded'>,
  names: Names,
) {
  return point.folded
    ? m.chart_others({ count: point.folded })
    : groupText(by, point.by, point.value, names);
}

/** A span's first day in a few letters, for an axis; the year where one begins. */
export function shortSpan(day: string, step: DateStep, first: boolean): string {
  const date = new Date(`${day}T00:00:00Z`);
  const say = (o: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString(tag(), { ...o, timeZone: 'UTC' });
  if (step === 'year') return day.slice(0, 4);
  if (step === 'quarter')
    return m.group_quarter({
      quarter: Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1,
      year: day.slice(2, 4),
    });
  if (step === 'month')
    return first || day.slice(5, 7) === '01'
      ? say({ month: 'short', year: '2-digit' })
      : say({ month: 'short' });
  return say({ day: 'numeric', month: 'short' });
}

/** A round value on an axis: in full under ten thousand, short above. */
export const tickText = (n: number, high: number) =>
  new Intl.NumberFormat(tag(), high >= 10_000 ? { notation: 'compact' } : {}).format(n);

export const shareText = (share: number) =>
  new Intl.NumberFormat(tag(), { style: 'percent' }).format(share);
export const changeText = (share: number) =>
  new Intl.NumberFormat(tag(), { style: 'percent', signDisplay: 'exceptZero' }).format(share);
