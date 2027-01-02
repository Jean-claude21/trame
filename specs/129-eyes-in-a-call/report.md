# 129 · Report

Real calls were made with the real voice, from a browser whose camera shows an invented receipt and whose microphone plays a recorded question.

| #   | Result         | Proof                                                                                                                                            |
| --- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Passed in part | `proofs/phone-camera.png`, `proofs/desktop-en.png`; closed at once. Turning to the other camera waits for a real phone: the test browser has one |
| C2  | Passed         | Real call: « douze euros et soixante-dix centimes », the exact total                                                                             |
| C3  | Passed         | Real call: asked aloud, the photo is taken and kept with the conversation; the button does the same                                              |
| C4  | Passed in part | `proofs/phone-refused.png`: refused, the call goes on. Taken away in the middle: written, not tried                                              |
| C5  | Passed         | Muted six seconds: no sound, no picture. A still picture: none sent in five seconds                                                              |
| C6  | Passed         | A call made to look 26 minutes old, its line cut: it goes on with a new ticket and the camera open                                               |
| C7  | Passed         | `assistant.test.ts`; the real service accepts every setting                                                                                      |
| C8  | Passed         | Real sample heard by the service with the chosen voice; one button brings Trame’s choices back                                                   |
| C9  | Passed         | `assistant.test.ts`, `voice.test.ts`                                                                                                             |
| C10 | Passed         | `assistant.test.ts`: 400, two people apart; actions `call_settings` and `call_set`                                                               |
| C11 | Passed         | `proofs/`, `settings-dark-en.png`; privacy page in FR and EN                                                                                     |
