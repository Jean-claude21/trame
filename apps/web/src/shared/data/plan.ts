import { useCallback, useEffect, useState } from 'react';
import { call } from './api.ts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

export type OfferId = 'plus_month' | 'plus_year' | 'minutes' | 'services';
export interface MyPlan {
  /** Whether this installation sells Plus: without it, nobody is limited. */
  on: boolean;
  plan: 'free' | 'plus';
  until: string | null;
  extraSeconds: number;
  currency: string;
  /** What Trame's own services used this month, in millionths of a euro (spec 093). */
  services: {
    /** Null: nothing is counted against anyone here. */
    month: number | null;
    used: number;
    bought: number;
    by: {
      routine: string | null;
      name: string | null;
      service: string;
      runs: number;
      price: number;
    }[];
  };
  offers: { id: OfferId; price: number }[];
  purchases: { id: string; offer: OfferId; amount: string; currency: string; paidAt: string }[];
}

export function usePlan(): { mine: MyPlan | null; reload: () => Promise<MyPlan | null> } {
  const [mine, setMine] = useState<MyPlan | null>(null);
  const reload = useCallback(async () => {
    const plan = await call<MyPlan>('GET', '/v1/me/plan').catch(() => null);
    if (plan) setMine(plan);
    return plan;
  }, []);
  useEffect(() => void reload(), [reload]);
  return { mine, reload };
}

/** What only Plus gives is not open to this person. */
export const lacksPlus = (mine: MyPlan | null) => Boolean(mine?.on && mine.plan === 'free');

/** Every country with a telephone, by its two letters; names come from the browser. */
export const COUNTRIES =
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GF GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NZ OM PA PE PF PG PH PK PL PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VC VE VG VI VN VU WS XK YE YT ZA ZM ZW'.split(
    ' ',
  );
export const price = (amount: number | string, currency: string) => {
  const n = Number(amount);
  // The store may write an amount or a currency its own way: shown as it came, then.
  try {
    return n.toLocaleString(getLocale(), {
      style: 'currency',
      currency,
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    });
  } catch {
    return `${amount} ${currency}`;
  }
};
export const OFFER_NAME: Record<OfferId, () => string> = {
  plus_month: m.plan_offer_month,
  plus_year: m.plan_offer_year,
  minutes: m.plan_offer_minutes,
  services: m.plan_offer_services,
};
