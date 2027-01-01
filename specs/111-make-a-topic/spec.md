# 111 · Make a topic

A person says what they want to follow. Trame looks at what they already have, asks one or two questions at most, shows the topic filled with examples, and makes it on their yes. The topic then grows by a sentence, holds buttons that do things, and can be given to someone without any of its data.

Five bricks: list, detail, view, button, routine. The AI chooses and fills them; it never writes code.

## What exists

`shape` makes a whole topic in one Change, accepted once and undone at once. Eleven kinds of detail, ten views, two ready topics. A name already taken is refused. A change of a topic is drawn with what is new, changed and gone.

## What is missing, and what this spec adds

| Need                                    | Answer                                                                                                                                                                                                   |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reuse first: show, complete, create     | A view of a topic may show a list kept in another one. Before a new list, the code compares it with those there and says which one holds the same thing                                                  |
| Small at the start                      | Five details to fill at most in a new list, unless the person gave more or a document holds them                                                                                                         |
| A preview with examples                 | `examples` on a new list: shown in the proposal, written nowhere                                                                                                                                         |
| Buttons                                 | A rule (spec 104) woken by a press on an entry. Same steps, same agreement, same limits, same history                                                                                                    |
| Removing a topic without losing a thing | `app.delete`: its page and its views go, its lists and their entries stay, each on its own. Undone in one gesture                                                                                        |
| Giving a topic                          | A model: lists, details, views, buttons and routines, switched off. Never an entry, a skill (it holds the person's own ways), a text filled in advance, an account, a key, a person, a service of theirs |
| A need outside the five bricks          | Said, the nearest proposed, the gap noted (`need`, spec 102)                                                                                                                                             |
| The person's own sentence               | « Nouveau sujet » begins with a field to write in, not with four fixed ideas                                                                                                                             |

## Existing modules looked at

| Module                             | Licence             | Why not                                                                                     |
| ---------------------------------- | ------------------- | ------------------------------------------------------------------------------------------- |
| NocoBase, Budibase, Appsmith       | Mixed or restricted | Whole platforms with their own data and screens; a topic would live outside the single pipe |
| JSON Forms, react-jsonschema-form  | MIT, Apache 2.0     | They draw forms; our fields, rights, provenance and eleven kinds are already drawn          |
| Blockly, Node-RED                  | Apache 2.0          | For people who assemble logic by hand; here one sentence does it, and a rule already runs   |
| Code written by an AI in a sandbox | Various             | Refused (notion 11): nobody could check it, undo it or keep it alive                        |

No new library: the five bricks are data the code already checks.

## Screens

1. **New topic**: a field « Qu'est-ce que tu veux suivre ? », sent to the assistant; ideas as suggestions; ready topics; then by hand.
2. **The proposal**: the lists, and under each its examples, marked as such. Accept, refuse, or answer in the chat.
3. **An entry**: its buttons, under its title. Pressed: what happens is said there; what goes outside waits for the yes as always.
4. **The topic's structure**: its buttons; « Donner ce sujet » (a link, stopped at any time); « Retirer ce sujet » (what goes, what stays).
5. **A model received** (`/model/<id>`): what it makes, without signing in; added to a space in one gesture.

## Criteria

| #   | Passed when                                                                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------- |
| C1  | A list that holds the same thing as an existing one is not proposed: the answer names the existing one and the three ways out |
| C2  | A topic shows a list kept elsewhere: same entries, one list, nothing copied                                                   |
| C3  | A new list with more than five details to fill is sent back once; what the person gave passes                                 |
| C4  | A proposal shows examples; after the yes no example exists anywhere; after a no neither                                       |
| C5  | Real AI: « je veux suivre … » gives a proposal after two questions at most, with examples                                     |
| C6  | A button does its steps on the entry it is pressed on, and only if its conditions hold                                        |
| C7  | A button that reaches outside waits for the yes, with the entry's own values shown                                            |
| C8  | Pressed twice at once, a button does its work once; its limits of the day hold                                                |
| C9  | Real AI: « ajoute un bouton … » makes a working one, after the yes                                                            |
| C10 | Real AI: a sentence changes the topic; what changes is shown before; undone, everything is back, values included              |
| C11 | Removing a topic removes no list and no entry; a list shown elsewhere stays there; undone, the topic is back with its views   |
| C12 | A model holds no entry, name of a person, account, key, address, service; its routines and buttons arrive switched off        |
| C13 | A model is added to another person's space and works; stopped, its link opens nothing                                         |
| C14 | A need outside the bricks: said, the nearest proposed, the gap noted                                                          |
| C15 | Someone who may only read or propose cannot press, remove nor give a model                                                    |
| C16 | French and English, 1280 and 390 px                                                                                           |
