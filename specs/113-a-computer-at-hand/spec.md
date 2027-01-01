# 113 · A computer at hand

Some requests need a program: merge twelve spreadsheets, redo a budget in a real Excel file, turn a PDF into a Word
document, draw two hundred labels. Trame writes that program, runs it on a computer kept for the person alone, checks
what comes out, and gives the files.

## What

- **One computer for each person**, made at the first need, apart from their browser: a program never comes near their
  sign-ins.
- **A program has no internet.** It gets the files it is given, and gives files back. What a file says cannot make it
  carry anything away. What must be found outside is found by Trame's other gestures, then handed to it.
- **From a conversation** (`compute`), or **as a step of a work**: there, the step says what is wanted in words, the
  program is written when the step comes, from what the steps before gave, and written again once if it fails.
- **Checked before it is shown**: each promised file is there, is not empty, opens; its words and figures are read back
  by the AI next to what was asked. What failed is said, never called done.
- **Followed and stopped** from its card: what it does, for how long, its last line, the program itself, the files.
- **Long work goes on** when the person leaves; its end is told in the conversation.
- **Trame puts the computer to sleep** itself once nothing is asked; only the time awake is counted, in the one credit.

## Existing modules looked at

| Module                                                                                       | Licence                | Last release | Kept? | Why                                                                                              |
| -------------------------------------------------------------------------------------------- | ---------------------- | ------------ | ----- | ------------------------------------------------------------------------------------------------ |
| pandas, openpyxl, python-docx, python-pptx, pypdf, pdfplumber, matplotlib, reportlab, Pillow | BSD, MIT, PSF, MIT-CMU | 2024 to 2026 | Yes   | What programs are written with: spreadsheets, documents, slides, PDF, charts, pictures           |
| LibreOffice                                                                                  | MPL 2.0                | maintained   | Yes   | Turns one format into another, and recalculates a spreadsheet, without a screen                  |
| bubblewrap                                                                                   | LGPL 2                 | 2026         | Yes   | Shuts each program in its own folder, without internet nor the machine's secret; used by Flatpak |
| E2B code interpreter                                                                         | Apache 2.0             | 2026         | No    | One more provider; the machines already used for browsers do the same                            |
| Daytona                                                                                      | none published         | archived     | No    | The repository is archived                                                                       |
| Jupyter Kernel Gateway                                                                       | BSD                    | 2024         | No    | Keeps a session open between programs; here each one starts clean, with less to go wrong         |

## On the screen

| Question               | Answer                                                               |
| ---------------------- | -------------------------------------------------------------------- |
| What is it doing?      | One line in plain words, the seconds, the last line it wrote         |
| Can I stop it?         | One button while it runs                                             |
| Where are my files?    | On the card: each can be taken, or put away with the person's files  |
| What did it really do? | « See the program », folded                                          |
| It failed              | Said in words; Trame tries again itself once, then says what is left |
| Where is it, erase it? | Settings, Accounts, under the browser                                |
| On a phone             | One column, 44 px buttons                                            |

## Criteria

| #   | Passes when                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------- |
| C1  | Two asks at once make one computer; another person gets another one                                                  |
| C2  | It is another machine than the browser: other image, other secret, no sign-in on it                                  |
| C3  | On the real machine, a program reaches no address, sees no secret, and cannot read another run's folder              |
| C4  | Files of the space and files given in the conversation go in under their name; only the person's own can be named    |
| C5  | A promised file that is missing, empty or does not open makes the run fail, and says which                           |
| C6  | What comes out is read back to the AI: what it wrote, and the words of each file                                     |
| C7  | Too long, it is stopped; the person can stop it; neither is called done                                              |
| C8  | One program at a time for each person; the next waits its turn                                                       |
| C9  | The computer calls Trame at the end, by an address that serves once; a lost call only delays, nothing polls the base |
| C10 | After a restart of Trame, a run on its way is followed to its end                                                    |
| C11 | Left long, the conversation goes on, and its end is told there                                                       |
| C12 | A step of a work says what is wanted in words, and is tried once more when its program fails                         |
| C13 | Asleep a minute after the last run; only the time awake is counted, and nothing starts without credit                |
| C14 | The files can be taken, and put away through the one pipe; another person gets a 404                                 |
| C15 | Erased from the settings, with the account, or after thirty days unused                                              |
| C16 | With the real AI and the real machine: three spreadsheets become one Excel file whose total is right                 |
| C17 | The provider is named nowhere in the product but the legal page; French and English, 1280 and 390 px                 |
