# SAT Practice

> **New here? Follow [HOW-TO-INSTALL.md](HOW-TO-INSTALL.md)** for step-by-step
> setup on a Mac or Windows laptop. No coding needed.

A local practice app built on the College Board Educator Question Bank, with the
one thing the real site is missing: it remembers what you've already done.

The interface mirrors Bluebook (the actual digital SAT app) so practice here
transfers to test day.

## Setting it up

The easy way is in [HOW-TO-INSTALL.md](HOW-TO-INSTALL.md): download the ZIP
and double-click **Start SAT Practice.command** (Mac) or **Start SAT Practice
(Windows).bat**. The first run downloads the question bank; after that it just
starts the app.

From a terminal instead, you need Python 3 (macOS will offer to install it the first time you run
`python3`). There is nothing else to install.

```sh
git clone https://github.com/IrisApo13/sat-practice.git
cd sat-practice
python3 scrape.py      # downloads the question bank into sat.db (a few minutes)
python3 server.py      # opens http://localhost:8712
```

Press ctrl-c to stop the server.

The question bank is **not** included in this repository. The questions belong
to College Board, so `scrape.py` downloads them from their public Educator
Question Bank onto your own machine. After that there are no accounts and no
internet needed: everything runs off `sat.db` on your computer, including your
progress.

### Keeping it running (macOS)

To have the server start by itself whenever you log in, so the link always
works, save this as `~/Library/LaunchAgents/com.sat-practice.plist`, replacing
both `/path/to/sat-practice` with where you cloned it (and the python3 path with
the output of `which python3`):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.sat-practice</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/python3</string>
    <string>/path/to/sat-practice/server.py</string>
    <string>--no-browser</string>
  </array>
  <key>WorkingDirectory</key><string>/path/to/sat-practice</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict>
</plist>
```

Then run `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.sat-practice.plist`.
To stop it for good: `launchctl bootout gui/$(id -u)/com.sat-practice`.

While it's running this way, don't also start `python3 server.py` by hand: the
port is already taken. After changing the code, restart it with
`launchctl kickstart -k gui/$(id -u)/com.sat-practice`.

To give it its own window and Dock icon, open <http://localhost:8712> in Safari
and choose File → Add to Dock (or, in Chrome, the install icon in the address
bar).

## The flow

1. **Reading and Writing** or **Math**
2. One of the four content domains for that section (or all of them)
3. **Easy / Medium / Hard / Mixed**
4. How many questions, and which ones:
   - *Ones I haven't seen* — never served to you before
   - *Ones I got wrong* — everything you most recently missed
   - *Any* — unseen questions first, then oldest-seen

Then you're in the test interface. It grades at the end, like the real thing,
and shows the official explanation for every question.

### Graph and table questions

Reading and Writing also has a **Graph and table questions** set, the last
card on its domain screen. Pick **Graphs** or **Tables**, then practice
either all of them or only the ones you got wrong the last time you answered
them. A missed question drops out of the missed set once you get it right.

### NEW questions

The newest batch College Board released (currently **November 2026**) gets its
own **NEW questions** card on the home screen, with the same sections, domains,
difficulties and graph/table sets inside it, and is kept out of the regular
sections so it's clear what's new. To fold it back in, or point it at a later
batch, change `NEW_BATCH_LABEL` / `NEW_BATCH_SINCE` at the top of `server.py`.

### Leaving a set

- **Finish** (on the last question) or **Go to Review** grades the set and
  saves it to your history.
- **Exit** throws the set away: nothing is recorded, any Mark for Review
  changes made during it are undone, and the questions stay as they were.
- **Closing the tab** keeps your place. The open set is saved in your browser,
  and the home screen offers to resume it (or discard it) next time.

## What's in the bank

Active questions are excluded, exactly as the "Exclude Active Questions"
checkbox on the College Board site does it — the bank publishes the list of
live item IDs and anything on it is skipped. As of November 2026 that leaves
about **2,100 practicable questions** (roughly 940 Reading and Writing and
1,160 Math). College Board adds questions over time; re-running `scrape.py`
picks up new ones.

Six legacy Math questions were dropped because they state their answer only as
an image, so they can't be auto-graded — serving them would break the tracking
that's the point of this app.

## Test-interface features

- Two-pane layout for Reading and Writing, single pane for Math
- Mark for Review, with flags shown in the question navigator
- ABC cross-out tool for eliminating answer choices
- Question navigator showing answered / unanswered / flagged
- Timer with hide toggle, Directions, and the Math reference sheet
- Student-produced response boxes with an answer preview

Grading of student-produced responses accepts equivalent forms — `1/2`, `0.5`
and `.5` all count, and repeating decimals pass if given to at least the fourth
digit, matching the real scoring rules.

**Keyboard:** `A`–`D` or `1`–`4` to answer, `←` / `→` to move, `Enter` for next.

## Progress tracking

The **Progress** tab shows overall accuracy, how much of the bank you've seen,
accuracy for each of the 34 individual skills, and your recent sessions. Weak
skills are the ones to aim the next set at.

Your history is stored in `attempts`, `sessions` and `marks` in `sat.db`. The
scraper never touches those tables, so re-downloading won't wipe your progress.
"Reset all practice history" at the bottom of the Progress tab clears it
deliberately.

## Files

| File | What it does |
|---|---|
| `scrape.py` | Downloads the bank into `sat.db`. Re-run any time to pick up new questions; already-stored ones are skipped. |
| `scrape.py --if-needed` | Downloads only if no download has finished yet (or one was cut off); otherwise exits at once. The Start files use this. |
| `scrape.py --rebuild` | Re-parses stored questions from their saved raw payloads. Use after changing parsing logic — no re-downloading. |
| `server.py` | The local app server. |
| `Start SAT Practice.command` / `Start SAT Practice (Windows).bat` | Double-click starters: download the bank if needed, then run the server. |
| `HOW-TO-INSTALL.md` | Beginner setup guide. |
| `web/` | Front end (`index.html`, `styles.css`, `app.js`). |
| `sat.db` | Questions **and** your practice history. This is the file to back up. Not in git. |

## Notes

- Questions come from College Board's public educator question bank. This is a
  personal study tool — the content is theirs.
- There's no built-in Desmos calculator; use the real one at desmos.com/testing
  alongside it if you want to practice with a calculator.
