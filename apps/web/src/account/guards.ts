import { redirect } from '@tanstack/react-router';
import type { MeResponse } from '@trame/contracts';

/** The application needs a signed-in person who accepted the current terms. */
export function requireMember(viewer: MeResponse | null): MeResponse {
  if (!viewer) throw redirect({ to: '/sign-in' });
  if (!viewer.termsAccepted) throw redirect({ to: '/welcome' });
  return viewer;
}

/** The entry screens are for visitors: a signed-in person goes to the application. */
export function requireVisitor(viewer: MeResponse | null): void {
  if (viewer) throw redirect({ to: '/' });
}
