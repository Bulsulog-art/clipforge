#!/bin/bash
# Unit + end-to-end UI tests of the DentVideo app on one simulator.
# Usage: ios/DentVideo/scripts/test.sh "<device name>" <iOS version>   e.g. "iPhone SE (3rd generation)" 18
# (a major "26" takes the newest 26.x runtime; "26.3" takes exactly that one)
# The simulator is created when the runner has the runtime but no such device. The UI tests run the
# app in demo flow mode (in-process fake API; DEBUG only), see Tests/UI.
set -euo pipefail
cd "$(dirname "$0")/.."
DEVICE=${1:?device name}
MAJOR=${2:?iOS major version}

RUNTIME=$(xcrun simctl list runtimes -j | python3 -c "
import json,sys
v='$MAJOR'
rts=[r for r in json.load(sys.stdin)['runtimes'] if r['platform']=='iOS' and r['isAvailable'] and (r['version']==v or r['version'].startswith(v+'.'))]
rts.sort(key=lambda r:[int(x) for x in r['version'].split('.')])
print(rts[-1]['identifier'] if rts else '')")
[ -n "$RUNTIME" ] || { echo "No iOS $MAJOR runtime on this runner"; xcrun simctl list runtimes; exit 1; }
UDID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices'].get('$RUNTIME',[])
print(next((x['udid'] for x in d if x['name']=='$DEVICE'),''))")
if [ -z "$UDID" ]; then
  TYPE=$(xcrun simctl list devicetypes -j | python3 -c "
import json,sys
print(next((t['identifier'] for t in json.load(sys.stdin)['devicetypes'] if t['name']=='$DEVICE'),''))")
  [ -n "$TYPE" ] || { echo "Unknown device type: $DEVICE"; exit 1; }
  UDID=$(xcrun simctl create "DV $DEVICE" "$TYPE" "$RUNTIME")
fi
echo "Testing on $DEVICE, $RUNTIME ($UDID)"
# Software keyboard for this device, as on a phone (headless simulators read the per-device
# setting; a connected Mac keyboard hides the on-screen keyboard the tests wait for).
xcrun simctl shutdown "$UDID" 2>/dev/null || true
PL=~/Library/Preferences/com.apple.iphonesimulator.plist
/usr/libexec/PlistBuddy -c "Add :DevicePreferences dict" "$PL" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :DevicePreferences:$UDID dict" "$PL" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Delete :DevicePreferences:$UDID:ConnectHardwareKeyboard" "$PL" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :DevicePreferences:$UDID:ConnectHardwareKeyboard bool false" "$PL" || true
defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false || true
xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b >/dev/null
# No "slide to type" introduction over the keyboard on a fresh simulator (it takes the focus).
xcrun simctl spawn "$UDID" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true || true
xcrun simctl spawn "$UDID" defaults write com.apple.Preferences KeyboardContinuousPathEnabled -bool false || true
xcrun simctl spawn "$UDID" defaults write com.apple.Preferences DidShowContinuousPathIntroduction -bool true || true

mkdir -p build
# xcodebuild refuses to overwrite a result bundle; a second local run would stop here.
rm -rf build/Tests.xcresult
# The UI tests read the string catalog from the checkout; a simulator cannot read one under
# ~/Documents (macOS privacy), so the runner also gets a copy outside it (Tests/UI/Support.swift).
STRINGS_COPY=/tmp/dv-ui-strings.xcstrings
cp App/Resources/Localizable.xcstrings "$STRINGS_COPY"
set +e
TEST_RUNNER_DV_STRINGS_PATH="$STRINGS_COPY" xcodebuild test -project DentVideo.xcodeproj -scheme DentVideo -configuration Debug \
  -destination "id=$UDID" -derivedDataPath build/DerivedDataTests \
  -resultBundlePath build/Tests.xcresult \
  -parallel-testing-enabled NO -retry-tests-on-failure -test-iterations 2 \
  CODE_SIGNING_ALLOWED=NO 2>&1 | tee build/test.log | grep -E "error:|Test Case .*(passed|failed)|Executed|TEST (SUCCEEDED|FAILED)|\*\* " 
STATUS=${PIPESTATUS[0]}
set -e
echo "--- summary"
grep -E "Executed [0-9]+ tests" build/test.log | tail -2 || true
grep -E "Test Case .*failed" build/test.log | sort -u || true
exit $STATUS
