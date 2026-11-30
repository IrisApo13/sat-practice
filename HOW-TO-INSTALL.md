# How to get SAT Practice on your computer

This guide assumes you've never used GitHub or Terminal before. Follow it top
to bottom. It takes about **15 minutes** the first time, mostly waiting.

**What you need:**

- A **Mac** or a **Windows** laptop. (It won't work on a Chromebook, iPad, or
  phone.)
- An internet connection for the first setup. After that it works offline.

**What you get:** a practice site that looks like Bluebook, runs on your own
computer, and remembers every question you've done. Your progress stays on your
computer only. Nobody else can see it, including whoever sent you this.

Jump to your computer:

- [Mac instructions](#mac)
- [Windows instructions](#windows)
- [Something went wrong](#something-went-wrong)

---

## Mac

### Step 1: Download the app

1. Go to **https://github.com/IrisApo13/sat-practice**.
2. Click the green **`<> Code`** button near the top right of the file list.
3. In the menu that opens, click **Download ZIP** (the last option).
4. A file called **`sat-practice-main.zip`** downloads. Wait for it to finish.

### Step 2: Unzip it and put it somewhere safe

1. Open **Finder** and click **Downloads** in the sidebar.
2. Double-click **`sat-practice-main.zip`**. A folder called
   **`sat-practice-main`** appears next to it.
3. Drag the **`sat-practice-main`** folder into **Documents** in the Finder
   sidebar.

> **Important:** this folder is where your progress is saved. Don't delete it
> and don't leave it in Downloads, where it's easy to clean out by accident.
> You can delete the `.zip` file now; you don't need it anymore.

### Step 3: Start it for the first time

1. Open the **`sat-practice-main`** folder in Documents.
2. **Right-click** (or hold **Control** and click) the file called
   **`Start SAT Practice.command`**.
3. Click **Open** in the menu.

What happens next depends on your Mac:

- **A box says "Are you sure you want to open it?"** Click **Open**. Go on to
  step 4.
- **A box says it "cannot be opened" or "Apple could not verify" it.** This is
  normal for files you download that aren't from the App Store. Click
  **Done** (or **OK**), then:
  1. Open the **Apple menu** () at the top left and choose **System
     Settings**.
  2. Click **Privacy & Security** in the sidebar.
  3. Scroll all the way down. You'll see a line about
     "Start SAT Practice.command" with an **Open Anyway** button. Click it.
  4. Type your Mac password if it asks, then click **Open** (or **Open
     Anyway**) once more.

  You only have to do this once.

### Step 4: Install Python if your Mac asks

A black **Terminal** window opens. That's the app working; you don't need to
type anything in it.

- **If a box pops up saying the `python3` command requires the "command line
  developer tools"**, click **Install**, then **Agree**. It takes about 5 to 10
  minutes. When it says the software was installed, click **Done**, close the
  Terminal window, and do **Step 3 again**.
- If nothing pops up, Python is already installed. Keep going.

### Step 5: Let it download the questions (first time only)

In the Terminal window you'll see:

```
  Downloading the question bank from College Board.
  This only happens the first time and takes a few minutes.
```

followed by lines counting up, like `50/2106 ...`, `100/2106 ...`.

**Leave the window open and wait.** It's done when you see a list of question
counts ending in a line that starts with **`total:`**. This usually takes 3 to
10 minutes depending on your internet.

### Step 6: Practice

When the download finishes, your web browser opens to **SAT Practice** by
itself. If it doesn't, open any browser and go to:

**http://localhost:8712**

(Type it exactly. It's an address on your own computer, not a website.)

> **Keep the Terminal window open while you practice.** Closing it stops the
> app. You can minimize it (the yellow button at its top left) to get it out of
> the way. Your progress is saved as you go, so closing it never loses
> anything you've finished.

### Every time after that

1. Open **Documents → sat-practice-main**.
2. Double-click **`Start SAT Practice.command`**.

No download this time; the browser opens in a few seconds.

**Shortcut:** right-click `Start SAT Practice.command`, choose **Make Alias**,
and drag the alias onto your Desktop. Then you can start it from there.

---

## Windows

### Step 1: Install Python

1. Go to **https://www.python.org/downloads/**.
2. Click the big yellow **Download Python** button.
3. Open the file that downloads (it's called something like
   `python-3.13.x-amd64.exe`).
4. **On the first screen, tick the box at the bottom that says
   "Add python.exe to PATH".** This is the most important step. If you skip
   it, nothing else works.
5. Click **Install Now**. Click **Yes** if Windows asks for permission.
6. When it says "Setup was successful", click **Close**.

### Step 2: Download the app

1. Go to **https://github.com/IrisApo13/sat-practice**.
2. Click the green **`<> Code`** button near the top right of the file list.
3. Click **Download ZIP** (the last option).
4. A file called **`sat-practice-main.zip`** downloads.

### Step 3: Unzip it and put it somewhere safe

1. Open **File Explorer** and go to **Downloads**.
2. **Right-click** `sat-practice-main.zip` and choose **Extract All...**, then
   click **Extract**. A folder called **`sat-practice-main`** opens.
3. Move that folder into **Documents**.

> **Important:** this folder is where your progress is saved. Don't delete it.
> If you open it and see *another* `sat-practice-main` folder inside, that's
> normal; use the inner one in the next step.

### Step 4: Start it for the first time

1. Open the **`sat-practice-main`** folder.
2. Double-click **`Start SAT Practice (Windows).bat`**. (If you don't see
   `.bat` at the end, look for the file named *Start SAT Practice (Windows)*
   with a gear icon.)
3. **If a blue box says "Windows protected your PC"**, click **More info**,
   then **Run anyway**. You only have to do this once.

A black window opens and starts downloading the questions. You'll see lines
counting up, like `50/2106 ...`. **Leave it open and wait** until a list of
counts appears ending in a line starting with **`total:`**. This takes about 3
to 10 minutes.

### Step 5: Practice

Your browser opens to **SAT Practice** by itself. If it doesn't, go to:

**http://localhost:8712**

> **Keep the black window open while you practice.** Closing it stops the app.
> Minimize it to get it out of the way. Your progress is saved as you go.

### Every time after that

Double-click **`Start SAT Practice (Windows).bat`** again. No download this
time.

**Shortcut:** right-click the `.bat` file → **Show more options** →
**Send to** → **Desktop (create shortcut)**.

---

## Using it

1. Pick **Reading and Writing** or **Math**.
2. Pick a content domain (or all of them).
3. Pick a difficulty, how many questions, and which ones: questions you
   haven't seen, ones you got wrong, or any.
4. Answer the questions. **Finish** grades the set and shows the official
   explanation for every question.

A few things worth knowing:

- **Progress** (top right) shows your accuracy for every skill, so you can see
  what to work on.
- In Reading and Writing, **Graph and table questions** (the last card)
  lets you practice just the data questions, or only the ones you missed.
- **Exit** (top right during a set) throws the set away without grading it.
- If you **close the tab** in the middle of a set, the home page offers to
  resume it next time.
- Keyboard: **A–D** to answer, **←/→** to move, **Enter** for next.
- There's no built-in calculator. Use the real Desmos one at
  **desmos.com/testing** in another tab.

---

## Getting updates

When there's a new version:

1. Download the ZIP again (Step 1 or 2 above) and unzip it.
2. **Before you delete your old folder**, copy the file **`sat.db`** out of
   your old `sat-practice-main` folder into the new one. That file is your
   question bank **and all your progress**. If you skip this, you start from
   zero.
3. Then you can delete the old folder.

---

## Something went wrong

**The browser says "This site can't be reached" or "Unable to connect".**
The app isn't running. Start it again with the Start file, and keep its black
window open.

**Mac: "Start SAT Practice.command could not be executed because you do not
have appropriate access privileges."**
Your unzip tool lost a setting. Do this once instead:

1. Open **Terminal** (press **⌘ Command + Space**, type `Terminal`, press
   **Return**).
2. Type `cd ` (with a space after it), then drag the `sat-practice-main`
   folder from Finder into the Terminal window, and press **Return**.
3. Type `chmod +x *.command` and press **Return**.
4. Close Terminal and double-click `Start SAT Practice.command` again.

**The download stopped partway, or it says "The download stopped early".**
Usually a hiccup in your internet. Run the Start file again; it picks up where
it left off instead of starting over.

**Mac: an error mentioning `CERTIFICATE_VERIFY_FAILED`.**
This happens if you installed Python from python.org instead of Apple's
version. Open **Finder → Applications → Python 3.x** and double-click
**Install Certificates.command**, then try again.

**Windows: "Python isn't installed yet" even though you installed it.**
You probably missed the "Add python.exe to PATH" box. Run the Python
installer again, choose **Modify**, click **Next**, tick **Add Python to
environment variables**, and click **Install**. Then restart your computer.

**"Address already in use" in the black window.**
SAT Practice is already running in another window. Close the extra one and go
to **http://localhost:8712**.

**I want to start over from zero.**
Use **Progress → Reset all practice history** at the bottom of the page.

---

*The questions come from College Board's public SAT Educator Question Bank.
They're downloaded onto your own computer from College Board and are not part
of this download. This is a free personal study tool, not affiliated with or
endorsed by College Board.*
