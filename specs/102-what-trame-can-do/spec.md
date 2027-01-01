# 102 · What Trame can do

## Why

What Trame can do is told in three places: its own gestures, the services a person connected, the
services it offers to connect. Asked for something, an assistant looks only in what is connected, and
either invents a way or says no. Nobody hears that something was missing.

## What

1. **One card for each thing that can be done**, whoever does it: what it is, what it takes, whether it
   reads, writes or sends, what it costs, whether it asks first, how far it is trusted, and who does it.
2. **One inventory**: Trame's own gestures, every action of every connected service, and the services
   offered but not connected. A service a person added is filled in from what it declares, and is theirs.
3. **Found by need, by the code**: a few words give the closest cards, those ready first, then those one
   step away (allow, sign in again, connect). The cheaper and the person's own account come first.
4. **One step away**: in the chat, a card connects the service right there. Once connected, the person is
   brought back to the conversation and the work goes on.
5. **Nothing does it**: the assistant says so, does the rest, and offers to note the need. Noted only
   after a yes, in a few words, with nothing personal kept beside it.
6. **Administration** shows the needs noted; once one is met, those who asked are told by e-mail.
7. **Trust**: `verified` (Trame's own), `connected` (the person's), `new` (never worked yet).

## Existing modules looked at

| Module                    | Licence    | Choice                                                                    |
| ------------------------- | ---------- | ------------------------------------------------------------------------- |
| MCP client                | Apache 2.0 | Yes, already there: it lists the actions, their shape and what only reads |
| A search engine or vector | -          | No: a few hundred cards, ranked by the words the tools already rank by    |
| Nango                     | Elastic    | No: its licence, and a second vault beside ours                           |

## UX grid

| Question            | The card « connect » in the chat                       | The needs, in Administration                |
| ------------------- | ------------------------------------------------------ | ------------------------------------------- |
| Who, and why?       | Someone whose request needs a service not connected    | The administrator choosing what to add next |
| What is seen first? | Its logo, its name, what it reaches                    | The need, and how many people asked         |
| The main gesture    | « Relier »                                             | « C'est disponible »                        |
| What after?         | Back in the same conversation, which goes on by itself | Those who asked are told                    |
| If it fails?        | Said there, with « Relier » still possible             | Said there                                  |
| Nothing to show?    | No card                                                | « Aucun besoin noté »                       |
| On a phone?         | The button under the words, 44 px                      | One column                                  |

## Criteria

| #   | Passes when                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------- |
| A1  | One shape of card for Trame's gestures, a connected service and an offered one; checked by its schema     |
| A2  | A need finds the right card among all of them, in three fields of life, without any word of use in code   |
| A3  | Ready before one step away; an action the person refused is said to be refused, never offered as ready    |
| A4  | A service added by a person is in their inventory at once, and in nobody else's                           |
| A5  | Something that is not connected shows its card in the chat; connected, the conversation goes on by itself |
| A6  | Nothing found: said plainly, never a made up result; the rest of the request is still done                |
| A7  | A need is noted only after a yes; e-mail addresses and figures in it are refused                          |
| A8  | The administrator sees each need with its count, never who; met, those who asked get one e-mail           |
| A9  | What sends is never sent twice, and never by another service after a failure                              |
| A10 | The same answer through Trame's chat and through the connector; a program with a key gets none            |
| A11 | French and English, 1280 and 390 px, with the keyboard                                                    |
| A12 | With the real AI: three requests, one ready, one to connect, one impossible, each answered as it should   |

## Not here

A second provider for the same gesture: no gesture has two today. The card already holds who does it.
The plan with its steps and its price comes with the work in steps.
