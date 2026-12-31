#!/bin/bash
# metrics-daily.sh만 실행하는 앱을 ~/Applications에 만든다.
#
# macOS는 launchd가 직접 실행한 bash의 ~/Documents 접근을 막는다. bash 전체에 권한을 주는 대신
# 이 앱에만 허용한다. 처음 실행할 때 뜨는 권한 창에서 '허용'을 눌러야 한다.
# 다시 만들면 서명이 달라져 권한을 다시 묻는다.
set -euo pipefail

script="$(cd "$(dirname "$0")" && pwd)/metrics-daily.sh"
app="$HOME/Applications/leesj-metrics.app"

mkdir -p "$HOME/Applications"
rm -rf "$app"
osacompile -o "$app" \
  -e 'try' \
  -e "do shell script \"/bin/bash \" & quoted form of \"$script\" & \" >> \\\"\$HOME/Library/Logs/leesj-metrics.log\\\" 2>&1\"" \
  -e 'end try'

plist="$app/Contents/Info.plist"
for entry in 'CFBundleIdentifier com.leesj.metrics' \
  'NSDocumentsFolderUsageDescription 프로젝트의 SLOC와 커밋 수를 셉니다.' \
  'NSDownloadsFolderUsageDescription 프로젝트의 SLOC를 셉니다.'; do
  plutil -replace "${entry%% *}" -string "${entry#* }" "$plist"
done
# Dock에 아이콘을 띄우지 않는다.
plutil -replace LSUIElement -bool true "$plist"
codesign --force --sign - "$app"
echo "$app"
