import { AppError, type Scoped, recordJournal } from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  type RemovedApp,
  restoreAppIn,
  deleteTypeIn,
  typeIn,
  type Type,
  restoreTypeIn,
  deleteViewIn,
  viewIn,
  type View,
  updateViewIn,
  restoreViewIn,
  deleteSkillIn,
  skillIn,
  type Skill,
  updateSkillIn,
  restoreSkillIn,
} from '@trame/structure';
import {
  routineIn,
  routineState,
  deleteRoutineIn,
  updateRoutineIn,
  restoreRoutineIn,
  type Routine,
} from '@trame/routines';
import { keyIn, accessState, updateKeyIn } from '@trame/access';
import {
  fileUsesIn,
  forgetFileIn,
  restoreFileStateIn,
  type FileState,
  unforgetFileIn,
} from '@trame/files';
import type { Effect } from './domain.ts';
import { type EntryRow, ENTRY_COLUMNS, stable } from './kept.ts';

const changed = (what: string, id: string) => new AppError('changed_since', 409, { what, id });

export async function undoEffect(
  c: Scoped,
  account: Account,
  spaceId: string,
  effect: Effect,
): Promise<void> {
  switch (effect.kind) {
    case 'entry.created':
    case 'entry.updated':
    case 'entry.deleted': {
      const row = (
        await c.query<EntryRow>(
          `select ${ENTRY_COLUMNS} from entries where id = $1 and space_id = $2 for update`,
          [effect.id, spaceId],
        )
      ).rows[0];
      // The entry must be as this Change left it: same content, and live unless it deleted it.
      const expected = effect.kind === 'entry.deleted' ? effect.before : effect.after;
      const live = row?.deleted_at == null;
      if (
        !row ||
        live !== (effect.kind !== 'entry.deleted') ||
        stable({ values: row.values, provenance: row.provenance }) !== stable(expected)
      ) {
        throw changed('entry', effect.id);
      }
      if (effect.kind === 'entry.created') {
        await c.query(
          'update entries set deleted_at = now(), version = version + 1, updated_at = now() where id = $1',
          [effect.id],
        );
      } else if (effect.kind === 'entry.deleted') {
        await c.query(
          'update entries set deleted_at = null, version = version + 1, updated_at = now() where id = $1',
          [effect.id],
        );
      } else {
        await c.query(
          'update entries set values = $2, provenance = $3, version = version + 1, updated_at = now() where id = $1',
          [effect.id, effect.before.values, effect.before.provenance],
        );
      }
      return;
    }
    case 'entry.moved': {
      const row = (
        await c.query<EntryRow>(
          `select ${ENTRY_COLUMNS} from entries where id = $1 and space_id = $2 for update`,
          [effect.id, spaceId],
        )
      ).rows[0];
      if (
        !row ||
        row.deleted_at != null ||
        row.type_id !== effect.to ||
        stable({ values: row.values, provenance: row.provenance }) !== stable(effect.after)
      )
        throw changed('entry', effect.id);
      await c.query(
        'update entries set type_id = $2, values = $3, provenance = $4, version = version + 1, updated_at = now() where id = $1',
        [effect.id, effect.from, effect.before.values, effect.before.provenance],
      );
      return;
    }
    case 'app.created': {
      const used = await c.query(
        'select 1 from types where app_id = $1 union all select 1 from views where app_id = $1 limit 1',
        [effect.id],
      );
      if (used.rowCount) throw changed('app', effect.id);
      await c.query('delete from apps where id = $1 and space_id = $2', [effect.id, spaceId]);
      await recordJournal(c, {
        accountId: account.id,
        actor: account.email,
        kind: 'structure.app_deleted',
        subject: effect.id,
        data: { space: spaceId },
      });
      return;
    }
    case 'app.updated': {
      const now = (
        await c.query(
          'select id, name, description, hue, icon from apps where id = $1 for update',
          [effect.id],
        )
      ).rows[0];
      // A change kept from before topics had a picture says nothing of it.
      const was = { icon: null, ...(effect.after as object) };
      if (!now || stable(now) !== stable(was)) throw changed('app', effect.id);
      const before = effect.before as {
        name: string;
        description: string;
        hue: number;
        icon?: string | null;
      };
      await c.query(
        'update apps set name = $2, description = $3, hue = $4, icon = $5 where id = $1',
        [effect.id, before.name, before.description, before.hue, before.icon ?? null],
      );
      return;
    }
    case 'app.deleted': {
      const was = effect.before as RemovedApp;
      const there = await c.query('select 1 from apps where id = $1', [effect.id]);
      if (there.rowCount) throw changed('app', effect.id);
      await restoreAppIn(c, account, spaceId, was);
      return;
    }
    case 'type.created': {
      const live = await c.query(
        'select 1 from entries where type_id = $1 and deleted_at is null limit 1',
        [effect.id],
      );
      if (live.rowCount) throw changed('type', effect.id);
      await deleteTypeIn(c, account, spaceId, effect.id);
      return;
    }
    case 'type.aliased':
    case 'type.updated': {
      const now = await typeIn(c, spaceId, effect.id);
      // A change made before the rules went away (specs 033, 034) still carries them; one made
      // before templates (spec 037) has none.
      const after = {
        ...(effect.after as Type),
        templates: (effect.after as Partial<Type>).templates ?? [],
        rules: undefined,
      };
      if (!now || stable(now) !== stable(after)) throw changed('type', effect.id);
      await restoreTypeIn(c, account, spaceId, effect.before as Type);
      return;
    }
    case 'view.created':
      await deleteViewIn(c, account, spaceId, effect.id).catch(() => {
        throw changed('view', effect.id);
      });
      return;
    case 'view.updated': {
      const now = await viewIn(c, spaceId, effect.id);
      if (!now || stable(now) !== stable(currentView(effect.after as View)))
        throw changed('view', effect.id);
      const before = currentView(effect.before as View);
      const back = {
        name: before.name,
        kind: before.kind,
        filter: before.filter ?? {},
        tables: before.tables,
        mode: before.mode,
        layout: before.layout,
        pinned: before.pinned ?? false,
      };
      await updateViewIn(c, account, spaceId, effect.id, back, true);
      return;
    }
    case 'view.deleted': {
      if (await viewIn(c, spaceId, effect.id)) throw changed('view', effect.id);
      await restoreViewIn(c, account, spaceId, currentView(effect.before as View));
      return;
    }
    case 'skill.created':
      await deleteSkillIn(c, account, spaceId, effect.id).catch(() => {
        throw changed('skill', effect.id);
      });
      return;
    case 'skill.updated': {
      const now = await skillIn(c, spaceId, effect.id);
      const after = effect.after as Skill;
      if (!now || now.updatedAt !== after.updatedAt) throw changed('skill', effect.id);
      const before = effect.before as Skill;
      await updateSkillIn(c, account, spaceId, effect.id, {
        name: before.name,
        description: before.description,
        body: before.body,
        category: before.category ?? '',
      });
      return;
    }
    case 'skill.deleted': {
      if (await skillIn(c, spaceId, effect.id)) throw changed('skill', effect.id);
      await restoreSkillIn(c, account, spaceId, effect.before as Skill);
      return;
    }
    case 'routine.created': {
      const now = await routineIn(c, spaceId, effect.id);
      if (!now || stable(routineState(now)) !== stable(effect.after))
        throw changed('routine', effect.id);
      await deleteRoutineIn(c, account, spaceId, effect.id);
      return;
    }
    case 'routine.updated': {
      const now = await routineIn(c, spaceId, effect.id);
      if (!now || stable(routineState(now)) !== stable(effect.after))
        throw changed('routine', effect.id);
      await updateRoutineIn(c, account, spaceId, effect.id, effect.before);
      return;
    }
    case 'routine.deleted': {
      if (await routineIn(c, spaceId, effect.id)) throw changed('routine', effect.id);
      await restoreRoutineIn(c, account, spaceId, effect.before as Routine);
      return;
    }
    case 'access.created': {
      const now = await keyIn(c, spaceId, effect.id);
      if (!now || stable(accessState(now)) !== stable(effect.after))
        throw changed('access', effect.id);
      await updateKeyIn(c, account, spaceId, effect.id, {}, true);
      return;
    }
    case 'access.updated': {
      const now = await keyIn(c, spaceId, effect.id);
      if (!now || stable(accessState(now)) !== stable(effect.after))
        throw changed('access', effect.id);
      const { revoked, ...values } = effect.before as { revoked: boolean } & Record<
        string,
        unknown
      >;
      await updateKeyIn(c, account, spaceId, effect.id, values, revoked);
      return;
    }
    case 'file.added': {
      // Entries changed later still use it: undo those first.
      if ((await fileUsesIn(c, spaceId, effect.id)).length) throw changed('file', effect.id);
      await forgetFileIn(c, spaceId, effect.id).catch(() => {
        throw changed('file', effect.id);
      });
      return;
    }
    case 'file.versioned':
      await restoreFileStateIn(
        c,
        spaceId,
        effect.id,
        effect.after as FileState,
        effect.before as FileState,
      ).catch(() => {
        throw changed('file', effect.id);
      });
      return;
    case 'file.forgotten':
      await unforgetFileIn(c, spaceId, effect.id).catch(() => {
        throw changed('file', effect.id);
      });
      return;
  }
}

/** A view kept by an older change, as views are now (specs 033, 034): undoing it still works. */
function currentView(view: View): View {
  const dated = (view.kind as string) === 'deadline';
  return {
    ...view,
    tables: view.tables ?? {},
    mode: dated ? 'list' : (view.mode ?? null),
    layout: view.layout ?? {},
    kind: dated ? 'calendar' : view.kind,
  };
}
