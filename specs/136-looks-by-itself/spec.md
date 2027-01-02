# 136 · Looks by itself

A topic made by an AI had a picture; one made by hand had a letter, its lists a grey tray, its categories a coloured dot. Trame now gives each thing its picture and its colour as it is named, at every level, and the person changes what they want.

## What changes

- **Words first.** A dictionary, French and English, kept as data (`packages/contracts/pictures.json`), answers while the name is being typed.
- **Then a small AI**, only for a name no word knows, once for the space. It sends the names alone, a category with those beside it. That it found nothing is kept too.
- **The person last, and always right.** The mark opens three pictures that fit, then all the others and the colours. « Let Trame choose » goes back.
- **Four levels.** A topic; a list, on a colour close to its topic's; an option of a choice that sorts things; an entry, which wears its topic's.
- A choice that says how far things got (to do, done) keeps its coloured signs: a step is not a thing.

A topic without a chosen picture now wears what its name calls. « The first letter » is a choice of its own.

## Criteria

| #   | Passed when                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------- |
| K1  | A topic, a list and a category named with a known word have their picture at once, in French and in English, accents or not |
| K2  | The mark changes while the name is being typed                                                                              |
| K3  | A name no word knows is asked from the AI, once; the page does not wait; nothing found is not asked again                   |
| K4  | The AI receives names alone, and nothing when the person keeps it away from their lists; the privacy page says it           |
| K5  | What a person chose, for a topic, a list or a category, is never written over, and can be taken back                        |
| K6  | Three pictures that fit come first                                                                                          |
| K7  | A new topic takes the colour of its picture while no other topic wears it                                                   |
| K8  | The steps of a progress keep their colours                                                                                  |
| K9  | Who only reads changes nothing; another person's space stays closed; what is shared shows its own pictures and nothing more |
| K10 | Without an AI everything works, with the words alone                                                                        |
| K11 | The export keeps what was chosen; an assistant can choose too                                                               |
| K12 | French and English, 1440 and 390, light and dark, keyboard, 44 px at 390, no error in the browser; checks and tests pass    |
