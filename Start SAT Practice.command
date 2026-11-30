#!/bin/bash
# Double-click this file (Mac) to start SAT Practice.
# The first time, it downloads the question bank, which takes a few minutes.

cd "$(dirname "$0")" || exit 1
URL="http://localhost:8712"

echo ""
echo "  SAT Practice"
echo "  ------------"
echo ""

# Already running (for example in another Terminal window)? Just open it.
if curl -s -o /dev/null --max-time 1 "$URL"; then
  echo "  SAT Practice is already running. Opening it in your browser..."
  open "$URL"
  exit 0
fi

if ! command -v python3 >/dev/null 2>&1 || ! python3 --version >/dev/null 2>&1; then
  echo "  Python 3 isn't installed yet."
  echo "  If a box popped up asking to install 'command line developer tools',"
  echo "  click Install, wait for it to finish, then double-click this file again."
  echo ""
  read -r -p "  Press Return to close this window. "
  exit 1
fi

# Download the question bank if it isn't here yet, or if a download was cut off.
if [ ! -f sat.db ]; then
  echo "  Downloading the question bank from College Board."
  echo "  This only happens the first time and takes a few minutes."
  echo "  Leave this window open until it says 'total'."
  echo ""
fi
if ! python3 scrape.py --if-needed; then
  {
    echo ""
    echo "  The download stopped early. Check your internet connection,"
    echo "  then double-click this file again. It picks up where it left off."
    read -r -p "  Press Return to close this window. "
    exit 1
  }
fi

echo ""
echo "  Starting SAT Practice. Your browser will open in a moment."
echo "  KEEP THIS WINDOW OPEN while you practice. Closing it stops the app."
echo "  (Your progress is saved either way.)"
echo ""
python3 server.py
