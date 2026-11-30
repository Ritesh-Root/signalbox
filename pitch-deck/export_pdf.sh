#!/bin/zsh
# Export a .pptx to PDF with Keynote (macOS). Usage: export_pdf.sh in.pptx out.pdf
set -e
IN="${1:A}"; OUT="${2:A}"
osascript - "$IN" "$OUT" <<'APPLESCRIPT'
on run argv
  set inFile to POSIX file (item 1 of argv)
  set outFile to POSIX file (item 2 of argv)
  tell application id "com.apple.Keynote"
    set d to open inFile
    delay 1
    export d to outFile as PDF with properties {PDF image quality:Best}
    close d saving no
  end tell
end run
APPLESCRIPT
