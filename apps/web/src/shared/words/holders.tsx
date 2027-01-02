import { Link } from '@tanstack/react-router';
import type { CSSProperties, ReactNode } from 'react';
import { typesOfApp } from '@trame/contracts';
import { Icon } from '@trame/design';
import type { App, Structure, Type, View } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';

/**
 * What a screen of collections shows: an app with its collections, or one collection on its own
 * (spec 021). Both have the same screen, views and structure editor; only the link differs.
 */
export interface Holder {
  id: string;
  name: string;
  app: App | null;
  types: Type[];
  /** The whole space: every collection, and the views across them (spec 023). */
  whole?: boolean;
}

/** The whole space as one holder: every collection; its id is empty. */
export const spaceHolder = (structure: Structure, name: string): Holder => ({
  id: '',
  name,
  app: null,
  types: structure.types,
  whole: true,
});

export const holderOfApp = (structure: Structure, app: App): Holder => ({
  id: app.id,
  name: app.name,
  app,
  types: typesOfApp(app.id, structure.types, structure.views),
});

/** The app a collection belongs to, else the collection itself. */
export function holderOfType(structure: Structure, type: Type): Holder {
  const app = type.appId ? structure.apps.find((a) => a.id === type.appId) : undefined;
  return app
    ? holderOfApp(structure, app)
    : { id: type.id, name: type.name, app: null, types: [type] };
}

/** The holder an id names: an app, or a collection on its own. */
export function holderById(structure: Structure, id: string | undefined): Holder | null {
  const app = structure.apps.find((a) => a.id === id);
  if (app) return holderOfApp(structure, app);
  const type = structure.types.find((t) => t.id === id && !t.appId);
  return type ? holderOfType(structure, type) : null;
}

/** The collections that belong to no app, in the order of the structure. */
export const loneTypes = (structure: Structure) => structure.types.filter((t) => !t.appId);

/** Every app, then every collection on its own: what the navigation lists. */
export const allHolders = (structure: Structure): Holder[] => [
  ...structure.apps.map((app) => holderOfApp(structure, app)),
  ...loneTypes(structure).map((type) => holderOfType(structure, type)),
];

/** The saved views of a holder: an app's own, and those of its collections kept from before. */
export const viewsOf = (structure: Structure, holder: Holder) =>
  structure.views.filter((v) =>
    holder.whole
      ? !v.appId && !v.typeId
      : v.appId === holder.id || holder.types.some((t) => t.id === v.typeId),
  );

/** The holder a saved view shows. */
export function holderOfView(structure: Structure, view: View, wholeName: string): Holder | null {
  if (!view.appId && !view.typeId) return spaceHolder(structure, wholeName);
  const type = structure.types.find((t) => t.id === view.typeId);
  return (
    holderById(structure, view.appId ?? undefined) ?? (type ? holderOfType(structure, type) : null)
  );
}

/** Where a new view of a holder belongs. */
export const viewScope = (holder: Holder): Pick<View, 'appId' | 'typeId'> =>
  holder.whole
    ? { appId: null, typeId: null }
    : holder.app
      ? { appId: holder.id, typeId: null }
      : { appId: null, typeId: holder.id };

/** A holder's mark: its picture or its first letter, on its colour, or the sign of a list alone. */
export function HolderMark({ holder, big }: Readonly<{ holder: Holder; big?: boolean }>) {
  const { hue, icon } = holder.app ?? {};
  return (
    <span
      className={`hmark${big ? ' big' : ''}${hue === undefined ? '' : ' tinted'}`}
      style={hue === undefined ? undefined : ({ '--hue': hue } as CSSProperties)}
      aria-hidden="true"
    >
      {hue === undefined ? (
        <Icon name={holder.whole ? 'i-layers' : 'i-inbox'} />
      ) : icon ? (
        <Icon name={`t-${icon}`} />
      ) : (
        [...holder.name.trim()][0]?.toUpperCase()
      )}
    </span>
  );
}

/** A link to a holder's screen, or its structure; `search` opens an entry or a sheet there. */
export function HolderLink({
  space,
  holder,
  structure,
  search,
  className,
  children,
  ...rest
}: Readonly<{
  space: string;
  holder: Holder;
  structure?: boolean;
  search?: Record<string, unknown>;
  className?: string;
  children: ReactNode;
  'aria-label'?: string;
  title?: string;
}>) {
  // A part shared with them is one page: what is named there opens on it.
  if (useConsole().space.shared)
    return (
      <Link
        className={className}
        to="."
        search={(p: Record<string, unknown>) => ({ ...p, ...search })}
        {...rest}
      >
        {children}
      </Link>
    );
  if (holder.whole)
    return (
      <Link className={className} to="/s/$space/all" params={{ space }} search={search} {...rest}>
        {children}
      </Link>
    );
  if (holder.app)
    return structure ? (
      <Link
        className={className}
        to="/s/$space/app/$app/structure"
        params={{ space, app: holder.id }}
        {...rest}
      >
        {children}
      </Link>
    ) : (
      <Link
        className={className}
        to="/s/$space/app/$app"
        params={{ space, app: holder.id }}
        search={search}
        {...rest}
      >
        {children}
      </Link>
    );
  return structure ? (
    <Link
      className={className}
      to="/s/$space/c/$type/structure"
      params={{ space, type: holder.id }}
      {...rest}
    >
      {children}
    </Link>
  ) : (
    <Link
      className={className}
      to="/s/$space/c/$type"
      params={{ space, type: holder.id }}
      search={search}
      {...rest}
    >
      {children}
    </Link>
  );
}
