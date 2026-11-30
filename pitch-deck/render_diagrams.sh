#!/bin/zsh
# Render the HTML diagrams in deck/diagrams to PNGs in deck/assets (headless Brave/Chromium).
set -e
DIR="${0:A:h}"
BROWSER="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
render() { # name width height
  "$BROWSER" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2.5 \
    --window-size=$2,$3 --screenshot="$DIR/assets/$1.png" "file://$DIR/diagrams/$1.html" 2>/dev/null
}
render architecture 1200 400
render incident_flow 1200 380
render dashboard_mockup 960 540
