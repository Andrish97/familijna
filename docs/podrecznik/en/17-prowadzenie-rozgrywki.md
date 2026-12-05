# 17. Running the game and connecting devices

The game is run by the **operator** in the *Control panel*. The other devices show the game to the
players and the host. This chapter describes them together — stage by stage: what the operator does
and what happens on the other screens at the same time. Rules of the rounds (→ 3) and the final (→ 4).

## 17.1 Devices and connecting them

| Device | Role | Where it usually runs |
|---|---|---|
| *Control panel* | the operator runs the whole game: reveals answers, gives mistakes, moves on | a computer with a large screen |
| **Display** | the board for the players and the audience — answers, points, X, logo | TV, projector, second monitor |
| **Host** | the screen for the person reading the questions — the question and all answers with points | tablet or phone |
| **Buzzer** | two buttons, A and B, for the players in the duel | phone held sideways |

The *Control panel* does not work on a phone — you need a computer or a tablet with a wide
screen. The host does not control the game — the operator does. One person can do both jobs, but it takes
smooth switching between talking to the players and working the panel.

**How to open the Control panel.** Select a ready game in *My games* and choose [Play].
The first step is *Devices*. In the panel's top bar, dots show which devices are
connected; the device buttons let you get back to their codes and sharing, also during the game.

![The “Devices” step — codes, Open, QR Code and connection dots](zrzut:control-devices)

The **Display** is always needed — you cannot continue without it.

- **A second monitor or projector next to the computer.** Turn on the extended desktop (Windows: Win+P,
  Mac: ⌘+F1), choose [Open] next to the Display, drag the window to the second screen and switch it to
  full screen.
- **A TV with a browser.** In the TV's browser, open
  `familijna.app/connect/tv/` — a simplified page with a field for the 6-digit code and a
  [Connect] button. Enter the Display code from the panel; the up/down arrows switch between the field
  and the button, OK/Enter confirms. You can also use the regular [Connect device] page.
  You do not need to sign in on the TV.
- **Another device.** Open familijna.app → [Connect device] → [Connect by code] and enter the code.
  The code works while the game session lasts (also up to an hour after the panel is closed);
  after too many wrong codes from one network the page asks you to wait a few minutes.

![The TV page — the Display code](zrzut:play-connect-tv)

> Note: the Display must stay visible for the whole game. When its window or tab is in the background,
> the browser may pause the animations and the board updates. When the Display is open in the same browser
> as the control panel and goes to the background, the panel shows a warning above the hint.

**Host** and **Buzzer** — scan the [QR Code] with a phone or enter the code via
[Connect device]. The *Connect a device* page works without signing in: after you enter the code, you will see
the game's name and its owner — check them and confirm. On a phone and tablet there is also
[Scan QR] (scanning with the camera; if your browser doesn't support it, use the system camera app). [QR on display] shows the codes on the Display, so the crew can quickly
scan them from the room. It is best to use two separate devices.

![The Host QR code in the panel](zrzut:play-control-qr-modal)
![The *Connect a device* page](zrzut:connect-device)
![After entering the code — the game name and owner to check](zrzut:play-connect-confirm)

**Phones and tablets must not go dark.** The Host and Buzzer pages ask the system to keep the
screen on. iPhone and iPad (sometimes Android too) only agree after the page is touched — the
browser's protection against pages that would keep the screen on and drain the battery without
the user knowing. That is why the "The screen may turn off" screen may appear after opening the
device and after every return from another app. Press [Keep screen on] — that touch gives
permission. Without it the screen turns off after the auto-lock time and the device loses its
connection to the game.

![iPhone — the "The screen may turn off" screen on the Buzzer](zrzut:play-buzzer-wake@phone-landscape)

> Note: a phone or tablet whose screen goes dark drops out of the game. Before playing, on each of them:
> - **turn off power saving** (iPhone: Low Power Mode, which shortens Auto-Lock to 30 seconds;
>   Android: Battery Saver) — otherwise the system may turn the screen off despite permission;
> - **plug in the charger** — a game takes a while, and on low battery the system turns power
>   saving on by itself;
> - **set Auto-Lock** to the longest time or "Never";
> - **do not lock the screen with the button or switch apps** — a page in the background loses
>   its connection;
> - **turn on Do Not Disturb** — incoming calls and notifications will not cover the page, and the
>   internet keeps working. By default it still lets some calls through: on iPhone calls from
>   favourite contacts and a second call from the same person within 3 minutes (Android has similar
>   exceptions) — turn them off in the mode's settings;
> - **no phone calls for sure**: turn on Airplane Mode, then turn Wi-Fi back on (the venue network)
>   and turn off Wi-Fi Calling. Turning off mobile data alone does not block ordinary calls, and calls
>   from messaging apps (WhatsApp, Messenger, FaceTime) come over the internet — only Do Not Disturb
>   silences them;
> - **do a test run**: connect the device, leave it for a few minutes and check that the screen
>   is still on and the device dot in the panel is green.

Each device works in one place at a time. Opening it in a new tab or on other hardware (e.g. after
scanning the code again) takes over its role straight away, and the previous screen shows "This
device was opened elsewhere". To go back to the previous screen, click [Use here] on it — the other
one switches off.

![The previous buzzer screen — the device was opened elsewhere](zrzut:device-lease-replaced@phone-landscape)

[Copy] copies the code. [Shares] (next to the code, with the number of people) shows who the
device is shared with in this session — revoke a share with the trash icon. [Share] (for the
Display next to [Open], for the Host and the Buzzer below the QR codes) sends the device to another
person — enter their email address or username, or select friends, and choose [Share]; the
window closes. A recipient with an account will find the device in
*Connect a device* → "Devices shared with me", and a person without an account — in the
email and on the *My notifications* page. In the shared list, a phone and a tablet
show the Host and the Buzzer, and a computer shows the Display. Sharing devices requires an account.

![Device shares — who it is shared with in this session](zrzut:play-control-share-device-list)
![Share a device — address or friends](zrzut:control-share-send)

**Without some of the devices:**

- "No host tablet" — you play without a host screen; the host reads from the panel.
- "Physical buzzer" — you use your own buttons or raised hands; in the duel the operator
  marks the team that was first.

![A physical buzzer instead of a phone; the Host not connected yet](zrzut:play-control-devices-mixed)

**Test mode** shows the Display, the Host and the Buzzer in one window, next to the panel — for
trying out a game on one computer (it needs a large window). If devices are already connected, the
panel first warns that turning on test mode will disconnect them. In test mode no other device can
connect: a phone or tablet with a link to this game shows "The game is in test mode" and connects
by itself once test mode is turned off. For a real game, use separate devices (→ 19.4).

**The host screen** has two parts: top and bottom in portrait, left and right in landscape. The first
shows the game stage (e.g. "ROUND 1 — PLAY") and the question, the second — the materials: the answers
with points, the final questions or the details of answer scoring. The second part is sometimes covered by a
**cover**, so the players cannot peek at the answers: in portrait, swipe it down to uncover it
and up to cover it; in landscape — right and left. Only the host sees what is uncovered.
After each change of stage, the cover may come back.

The theme selected in the game settings also matches the Host screen.
Wings, Radar, Cabinet, Ribbon and Bridge have their own frames and covers,
with framing colors based on the background and accents in the team colors.
The question and answer layout and the uncovering gestures stay the same.

![Host in the Radar theme — question and answers](zrzut:host-theme-radar@tablet-landscape)

![Host screen — the right part under the cover](zrzut:play-host-duel@tablet-landscape)
![Cover moved aside — the question and answers with points](zrzut:play-host-duel-open@tablet-landscape)

**A device disconnects.** When a device stops responding, after a few seconds the panel shows
which one is missing and why: **asleep** (the phone screen is locked, another app is in front, or the
browser window is minimised or covered — bring the device page back) or **no connection** (check the internet; if needed,
connect the device again with the buttons in the top bar). The game is paused when the Display is
missing, and during the face-off also when the Buzzer is missing (if you do not use physical
buttons) — until it is back, "Game waiting for: …" stays above the hint and the game buttons are
inactive. A missing Host, or a missing Buzzer at other moments, does not stop the game — the panel
shows a warning above the hint instead. When you open a device elsewhere (another browser or
another device), it takes over the role and the panel briefly says so — the previous window no
longer runs the game. Actions confirmed earlier stay saved, and a running timer
keeps counting down. Common causes and fixes → 19.5.

![Disconnected Display — the game is paused](zrzut:play-control-device-lost)

![Host and Buzzer asleep — a warning, the game goes on](zrzut:play-control-device-asleep)

## 17.2 Preparing and starting the game

1. **Devices.** Connect the devices (→ 17.1). On the "Sound" card, choose where the sound should
   come from:
   - *Control panel* — sound from the operator's computer. With a TV connected via HDMI,
     it is usually enough to pick the TV as the computer's sound output.
   - **Display** — sound from a separate TV or device. Press [Unlock sound] on the Display
     (on a TV — OK or Enter on the remote); without this you cannot continue.

   Choose [Next].
2. **Settings summary.** Check the teams, the look with a preview of the Display and the host
   screen, the sounds, and the round and final questions. A volume changed here applies only to this
   game — next time the values from the game settings are loaded. [Reshuffle] changes the
   drawn questions, [Change settings] opens the game settings (→ 16). Choose
   [Done — start the game] — this button is inactive when the final does not have 5 questions.
3. **Starting the game.** The Display now shows the team names. The Buzzer is already
   visible but does not accept presses. In this state the panel can wait until the actual start.
   [Start game] plays the intro and the logo entrance on the Display. Then choose
   [Start] to begin the round.

![Sound from the Display — it must be unlocked on the Display](zrzut:play-control-devices-sound-display)
![Settings summary](zrzut:control-summary)
![Starting the game](zrzut:play-control-intro)
![The Display after the start — logo and team names](zrzut:play-display-logo)

The browser may mute the Display's sound after it is reloaded or the TV goes to sleep —
then the [Unlock sound] button appears again, and the panel waits until it is pressed.

**How the panel works.** The hints column tells you who is answering now, what the next step is
and the rules the buttons do not show (e.g. that the end of the 3 s countdown is an X, and the third X
starts a steal); when a tile is selected, it reminds you to click it again. The bar under
the board shows the playing team and the round pool. The button for moving on changes its name depending
on the step (e.g. [Go to the final]). Actions that change the score — revealing an answer,
an X, accepting a buzz, passing control — need **two clicks**: the first selects the
tile, the second confirms. Greyed-out buttons are temporarily unavailable, e.g. while a sound
or animation plays — wait until the panel unlocks them.

![The first click selects, the second confirms](zrzut:play-control-duel-armed)

## 17.3 Running the rounds

**The duel.**

1. After [Start], "ROUND 1 — BUZZER" appears on the host screen. The question is
   under the cover, so the players do not see it before it is asked.
2. The host reads the question, the players press their button (A or B) — the button lights up
   straight away. The panel shows who was first: confirm with [Accept: {team}] or choose
   [Retry] to repeat the press. With a physical buzzer, the operator chooses team A or B and confirms.
3. The operator marks the player's answer or gives an X. The app settles the duel on its own:
   the top-scoring answer wins straight away; otherwise the other team answers
   and the higher answer wins (in a tie — the first one). If both answers are off the board,
   the next pair of players plays the duel. The Display shows which team is playing.

![Start of a round](zrzut:play-control-round-start)
![Buzzer — ready to press](zrzut:play-buzzer-on@phone-landscape)
![Buzzer — team A pressed first](zrzut:play-buzzer-pushed@phone-landscape)
![Panel — who was first: confirm or repeat the press](zrzut:play-control-duel)
![Physical buzzer — the operator chooses the team](zrzut:play-control-duel-physical)
![Display — the lamp of the team that pressed](zrzut:play-display-duel)

**The team's turn** ("ROUND 1 — PLAY" on the host screen).

- A correct answer: select it and confirm. On the Display the text is revealed, then the points,
  and finally the new round pool total. The revealed tile in the panel turns green.
- [X] adds a mistake (counter "1 / 3", "2 / 3", "3 / 3"); an X appears on the Display with a sound.
- [3s] starts a three-second countdown when an answer is taking too long. When the
  time runs out, the app adds an X on its own. Clicking again or doing anything else turns the countdown off without an X.
- [Pass control] hands the question over to the opponents — once per round, right after winning the
  face-off: the team's first answer (correct or an X) removes this option. A red hint then appears on the host screen.

The host sees the question and all the answers with points, e.g. "2) Bike (24)" — a green
row is an answer already shown to the audience. The host checks the pool, the X's and the team scores on the Display.

![Team's turn right after the face-off — a selected answer and Pass control](zrzut:play-control-play-pass)
![The 3-second countdown](zrzut:play-control-timer3)
![Display — revealed answers, the pool and X](zrzut:play-display-play)
![Host screen — answers already shown in green](zrzut:play-host-play@tablet-landscape)

**Steal** ("ROUND 1 — STEAL"). After three mistakes, the opponents give one answer:
the operator marks it or gives an X. A hit moves the pool to the opponents, a miss leaves it with the
playing team.

![Steal — panel](zrzut:play-control-steal)
![Steal — Display](zrzut:play-display-steal)
![Steal — host screen](zrzut:play-host-steal@tablet-landscape)

**End of the round.** [End round] awards the pool multiplied by the round multiplier. Then you can
reveal the remaining answers for the audience ("ROUND 1 — REVEAL") — they no longer give points.
Then choose [Go to next round], [Go to the final] or
[Go to end of game]. When the game is ending (threshold without a final or no questions left), the remaining
answers are not revealed (→ 3.6, 3.7).

![End round](zrzut:play-control-round-end)
![Revealing the remaining answers](zrzut:play-control-reveal)
![Revealing — host screen](zrzut:play-host-reveal@tablet-landscape)

> Note: choose the number of questions and the points threshold so that the questions do not run out before
> the planned final — running out of questions alone does not lead to the final.

## 17.4 Running the final

**Preparation.** Prepare a waiting spot and headphones with music for the second player
(→ 4.1). [Start] the final to open the final board: the winning team's score stays, a timer appears
in place of the opponents' score, and the final total — at the top.

![Starting the final](zrzut:play-control-final-start)

**Player 1 — entering answers.**

1. Start the timer (15 s) with the [Start countdown (15s)] button or the Ctrl+Enter shortcut
   (Mac: ⌘+Enter) — the timer does not start on its own.
2. The host reads the questions, and the operator types the answers into five fields. Enter and the down arrow
   move to the next empty field, the up arrow — to the previous one. To correct an entry,
   click its field.
3. You can stop the timer only after all five answers are entered; when the time runs out
   you can move on even with gaps. Every player must use the timer.

The host sees "FINAL ROUND 1 — COUNTDOWN 12s" and the five questions with a status: "entered", "missing"
or (for the second player) "repeat". You can also fix typos after the time runs out.

The Display has 11 places for an answer. Letters that do not fit are orange and struck through —
in the entry fields, on the answer buttons while scoring and under [Show answer]. A word cut in the
middle ends with a full stop on the Display, e.g. "Tea with milk" → "Tea with m.". Characters the
Display cannot show (e.g. emoji) are in a struck-through red box — the board skips them without leaving a gap.

![Player 1 — entering answers during the countdown](zrzut:play-control-final-p1-timer)
![Host screen — countdown and question statuses](zrzut:play-host-final-p1@tablet-landscape)

**Player 1 — scoring and revealing.** For each question, compare the entry with the list of answers:

- choose the matching answer from the list,
- "Not on the list (0 pts)" — the Display shows the answer exactly as entered and zero,
- "No answer" — zero.

Then [Show answer] and [Show points] — the total goes up only when the points are revealed.
[Next] moves on to the next question. The host sees the question, the operator's entry ("Entered"),
the matching status and the full list of answers with points. Once revealed, answers cannot be changed.

![Scoring — an answer matched to the list](zrzut:play-control-final-p1-map)
![Scoring — the answer is not on the list](zrzut:play-control-final-p1-map-miss)
![Scoring — host screen](zrzut:play-host-final-map@tablet-landscape)
![The Display after player 1](zrzut:play-display-final-p1)

**Player 2.** [Start] the second round of the final — the second player comes back; the first player's answers are
on the Display again, so the second player turns away from the board. The operator sees them next to the fields, which
helps spot a repeat. The timer is 20 s.

- When the player repeats the first player's answer, click [Repeat] (or Shift+Enter in an empty field) —
  a signal sounds, and the host asks for a different answer. Each click plays the signal again;
  the mark disappears only once a new answer is entered.
- As long as there is time, the host can go back to skipped questions.
- Scoring and revealing — as for player 1. The host also sees player 1's answer to the same question.

![Moving on to player 2](zrzut:play-control-final-p2-start)
![Player 2 — entering answers, player 1's answers next to the fields and Repeat](zrzut:play-control-final-p2-timer)
![Player 2 — host screen](zrzut:play-host-final-p2@tablet-landscape)
![Player 2 — scoring with a repeat](zrzut:play-control-final-p2-repeat-map)
![Player 2 — host screen while scoring](zrzut:play-host-final-p2-repeat@tablet-landscape)
![Display — answers of both players](zrzut:play-display-final)

**End of the final.** When the finalists reach the target — 200 points by default (→ 4.3) — further scoring is blocked,
and the button changes to [Finish final] — the operator chooses when to finish. If the target
was not reached, [Finish final] appears after player 2's last points.

![Target reached — Finish final](zrzut:play-control-final-goal)

## 17.5 Ending the game

- **After the final** — [Finish final] shows the end screen: the logo, the points or the prize amount
  (→ 16.6). Then [Finish game] plays the ending music; the result stays visible.
- **Without a final** — [Go to end of game] settles the pool and shows the end screen, and
  [Finish game] plays the ending music. With the prize amount setting, a game without a final shows
  the points, and in a tie — the logo.

![End screen — prize amount](zrzut:play-display-end-money)
![End screen — points (game without a final)](zrzut:play-display-end-points)
![End screen — logo (tie)](zrzut:play-display-end-logo)
![Panel before Finish game](zrzut:play-control-game-end-points)

The host screen is then cleared. Finally, choose [Start over] or
[Back to my games].

Always end the game in the panel. If you close it in the middle, the game stays in progress and blocks changes to
the settings (→ 16.1). The logo on the host screen depends on the "Host logo" setting (→ 16.3).

![Game ended — start again or go back to my games](zrzut:play-control-game-ended)
![Host screen after the end](zrzut:play-host-end@tablet-landscape)
![Leaving the panel during a game](zrzut:play-control-leave-confirm)

## 17.6 Panel keyboard shortcuts

Shortcuts work when the cursor is not in a text field. The hints column also shows the shortcuts
available at the current step.

| Shortcut | Action |
|---|---|
| 1–6, then Enter | reveal answer |
| X, then Enter | mistake (X) |
| T, then Enter | 3 s countdown |
| P, then Enter | pass control |
| C, then Enter | confirm buzzer |
| A / B, then Enter | team choice with a physical buzzer |
| N, then Enter | current next action |
| E, then Enter | edit settings (in the summary) |
| B, then Enter | back, when available |
| M | mute / unmute |
| Ctrl+Enter (Mac: ⌘+Enter) | final: start / stop timer |
| ↑ / ↓ / Enter | final: previous / next empty field |
| Shift+Enter | final, player 2: repeat in an empty field |
| 1–6, W, O, R | final scoring: list answer, written answer, omitted answer, repeat |
| Enter, then Enter | final scoring: reveal answer, then points |
| I | final scoring: focus the written-answer field |
