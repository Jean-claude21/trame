# spaces

Where things live. Every account has a personal space (made at its first visit, never shared or
deleted) and may create shared spaces, invite people by e-mail with a role, change roles, remove
members or leave. Roles: `read`, `propose`, `edit`, `owner` (`can(role, action)` in `domain.ts`).

- `domain.ts`: roles, what each allows, invitation life (seven days), owner and deletion rules.
- `ports.ts`: `Mailer` (same shape as accounts'), implemented in `packages/adapters/`.
- `mail.ts`: the invitation e-mail, French and English.
- `application.ts`: personal space, create, rename, delete, members, invite, accept, decline, and
  the collection that receives quick notes (`capture_type_id`, set by an owner; spec 021).
- `server.ts`: `/v1/spaces*` and `/v1/invitations/*`.
- `migrations/`: `spaces`, `members`, `invitations` with forced row level security, and
  `trame_member_role(space)`: every later table of a space writes its policies with it.

A person reads directly only the spaces they belong to and their own memberships; Trame lists the
other members after checking the membership. The last owner can neither leave nor be demoted.

Around it: `members.ts` (people and their roles), `invitations.ts` (a person invited, from the link to the answer).
