// Composition root: reads the configuration, wires adapters to ports, starts the server.
// It is the only file outside packages/adapters/ allowed to name a provider.

import { localStore, serviceMeter, type OfferId, type Store } from '@trame/plans';
import { catalogueClient } from '@trame/adapter-catalogue';
import { chariowStore } from '@trame/adapter-chariow';
import { openHouse } from '@trame/tools';
import { workshopClient } from '@trame/adapter-workshop';
import type { Config, Database } from '@trame/platform';

/** What costs: Trame's own services, and the store that sells Plus. */
export function setupSold(config: Config, db: Database | undefined): Store | null {
  // Trame's own services (spec 093): the workshop, and the catalogue with Trame's own key when there is
  // one. Every account has them as a tool; what they cost is taken from its credit.
  const workshop = config.WORKSHOP_URL
    ? workshopClient({ url: config.WORKSHOP_URL, token: config.WORKSHOP_TOKEN })
    : null;
  const catalogue = config.TRAME_CATALOGUE_KEY
    ? catalogueClient({ key: config.TRAME_CATALOGUE_KEY })
    : null;
  openHouse(
    workshop || catalogue
      ? {
          actions: async () => [
            ...((await workshop?.actions()) ?? []),
            ...(catalogue?.actions() ?? []),
          ],
          call: async (action, input, key) =>
            action.startsWith('catalog_')
              ? (catalogue?.call(action, input) ?? { text: 'unreachable', failed: true })
              : (workshop?.call(action, input, key) ?? { text: 'unreachable', failed: true }),
          meter: serviceMeter(db!, { margin: config.TRAME_SERVICES_MARGIN }),
        }
      : null,
  );

  // Plus (spec 064): sold by Chariow when its key, its secret and a product are set; paid for nothing in
  // development. Production without a store has no limits, since nobody could lift them.
  const products: Partial<Record<OfferId, string>> = {
    ...(config.TRAME_STORE_PLUS_MONTH ? { plus_month: config.TRAME_STORE_PLUS_MONTH } : {}),
    ...(config.TRAME_STORE_PLUS_YEAR ? { plus_year: config.TRAME_STORE_PLUS_YEAR } : {}),
    ...(config.TRAME_STORE_MINUTES ? { minutes: config.TRAME_STORE_MINUTES } : {}),
    ...(config.TRAME_STORE_SERVICES ? { services: config.TRAME_STORE_SERVICES } : {}),
  };
  const store: Store | null =
    config.TRAME_STORE_KEY && config.TRAME_STORE_SECRETS && products.plus_month
      ? chariowStore<OfferId>({
          apiKey: config.TRAME_STORE_KEY,
          secrets: config.TRAME_STORE_SECRETS.split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          products,
        })
      : config.NODE_ENV === 'production'
        ? null
        : localStore(config.TRAME_PUBLIC_URL);
  return store;
}
