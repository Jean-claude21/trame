# Product

<!-- impeccable:product-schema 1 -->

> Written 2026-12-20 from the conversation with the author (refonte of Jarvis OS, renamed Trame).
> The author asked to proceed autonomously, so no separate interview round was held: every line
> below comes from his own words in that conversation, except lines marked _(inferred)_.

## Platform

web

## Stack

Pono v3's structure (D-001): pnpm monorepo, Hono server, TanStack Start console, Postgres (Neon)
with forced row level security, zod contracts, paraglide messages. Validated mockup:
`docs/maquette/index.html`.

## Users

A person who wants to keep everything about her life in one place and structure it her own way:
papers, money, health, job search, routines. The first user is the author, in France, using Claude
and ChatGPT daily, Telegram on the phone, and a laptop in the evening.

## Product Purpose

Store anything, structure it as you want, change the structure at any time. The person's own AI
(Claude, ChatGPT…, through MCP) understands, finds and reminds; Trame remembers, computes right,
wakes at the right moment and shows everything that was done.

## Positioning

The model thinks, the system remembers. Trame codes no intelligence of its own (no keyword
guessing); it is the memory, the clock and the glass box that any AI plugs into. Apps for a life
domain are built by talking, like Teable or NocoBase but assembled by the AI from a registry.

## Operating Context

- Doors: the person's chat (MCP + MCP Apps), Telegram (text, photo, document), web and phone,
  programs of the person with a limited key.
- What arrives without an AI (Telegram) waits as a note; the person's AI clears the inbox when
  asked (« vide mon inbox »). Decided 2026-12-20.
- Files: a File is its own object, referenced by entries; the original lives in the person's own
  Google Drive. Trame keeps the reference, a content fingerprint, the extracted text and versions.
  Drop and attach also through MCP. Decided 2026-12-20 (D5 b).
- Spaces: several spaces per person and shared spaces (members, roles read / propose / edit,
  invitations), security per space. Decided 2026-12-20 (D6 a).

## Capabilities and Constraints

- Ten notions only: Espace, App, Type, Entrée, Fichier, Vue, Routine, Compétence, Accès, Changement.
- Every write is a Changement through one guard: proposed or applied, signed, undoable.
- Trame runs no AI: its routines remind and create; the person's own assistant works at a set time
  through its scheduled tasks.
- The database must sleep (Neon): no polling, wake only when something is due.
- French and English everywhere, language switch visible at the top.
- Accounts: forgot password, password twice, show/hide, terms accepted and dated.

## Brand Commitments

- Name: **Trame** (the weft threads of a fabric).
- Visual world: the validated Nettio mockup (`nettio/maquette/index.html`): Inter + Geist Mono,
  light 2–4 px radius, Porsche-inspired controls, dark and light themes; Trame gets its own single
  accent colour _(accent chosen by me, as for Pono v3)_.
- Real logos for every named assistant or tool.

## Evidence on Hand

No customers, testimonials or figures. All data in mockups is synthetic and labelled as such.

## Product Principles

1. The work is done by talking; the interface is for seeing, checking and correcting.
2. Nothing is opaque: every change says who, where from, why, before and after, and can be undone.
3. The AI assembles from existing pieces; it never draws a page by hand.
4. The cheapest thing that works: a rule before an AI, propose before act.
5. Generic: no life method imposed, only common bricks.
