import { useMemo, type ReactNode } from 'react';
import type { SharedPart, Space, Structure } from '@/shared/data/shapes.ts';
import { ConsoleProvider, useConsole } from '@/shared/data/context.tsx';

/**
 * The console's screens over a part someone shares: the same views, reading and writing through the
 * only door the person has (spec 086).
 */
export function SharedScope({
  part,
  children,
}: Readonly<{ part: SharedPart; children: ReactNode }>) {
  const { viewer, spaces, shared } = useConsole();
  const space = useMemo<Space>(
    () => ({
      id: part.id,
      name: part.name,
      kind: 'shared',
      role: part.right,
      members: 0,
      captureTypeId: null,
      shared: part,
    }),
    [part],
  );
  const structure = useMemo<Structure>(
    () => ({
      ...part.structure,
      types: part.structure.types.map((t) => ({
        ...t,
        fields: t.fields.map((f) =>
          part.writes[t.id]?.includes(f.key) ? f : { ...f, locked: true },
        ),
      })),
    }),
    [part],
  );
  return (
    <ConsoleProvider
      viewer={viewer}
      spaces={spaces}
      space={space}
      structure={structure}
      files={part.files}
      shared={shared}
    >
      {children}
    </ConsoleProvider>
  );
}
