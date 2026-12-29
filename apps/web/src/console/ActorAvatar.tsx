import { assistantLogo, BRANDS, Icon } from '@trame/design';
import type { Change } from './api.ts';
import { actorInitial } from './format.ts';

/**
 * Who made a Change, as a face: the assistant's real logo (Claude, ChatGPT), the messenger's logo,
 * a code mark for a program, else the person's initial.
 */
export function ActorAvatar({ change }: Readonly<{ change: Change }>) {
  const icon =
    change.via === 'chat' && change.access
      ? assistantLogo(change.access)
      : change.via === 'messenger'
        ? BRANDS.messenger!.icon
        : change.via === 'calendar'
          ? BRANDS.calendar!.icon
          : change.via === 'api' && change.access
            ? 'i-code'
            : null;
  return <span className="av">{icon ? <Icon name={icon} /> : actorInitial(change)}</span>;
}
