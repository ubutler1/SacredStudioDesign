#!/usr/bin/env bash
# One temporary emulator on the standard Linux test runner.
set -euo pipefail
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
export ANDROID_USER_HOME="$RUNNER_TEMP/studio-android"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
system_image='system-images;android-35;google_apis_playstore;x86_64'
sdkmanager "$system_image" >/dev/null
avdmanager create avd -n studio-phone -k "$system_image" --device pixel_5 --path "$ANDROID_AVD_HOME/studio-phone.avd" <<< no
if [[ -f "$ANDROID_AVD_HOME/studio-phone.avd/config.ini" && ! -f "$ANDROID_AVD_HOME/studio-phone.ini" ]]; then
  printf 'avd.ini.encoding=UTF-8\npath=%s\ntarget=android-35\n' "$ANDROID_AVD_HOME/studio-phone.avd" > "$ANDROID_AVD_HOME/studio-phone.ini"
fi
emulator -list-avds
if [[ ! -w /dev/kvm ]]; then sudo setfacl -m "u:$(id -un):rw" /dev/kvm; fi
emulator -avd studio-phone -no-window -no-audio -no-boot-anim -no-snapshot -memory 2048 -cores 2 -gpu swiftshader_indirect >"$RUNNER_TEMP/phone-emulator.log" 2>&1 &
emulator_process=$!
trap 'kill "$emulator_process" 2>/dev/null || true' EXIT
for ((attempt=0;attempt<120;attempt++)); do
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" == 1 ]]; then break; fi
  if ! kill -0 "$emulator_process" 2>/dev/null; then tail -25 "$RUNNER_TEMP/phone-emulator.log"; exit 1; fi
  sleep 3
done
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0
adb reverse tcp:8787 tcp:8787
python3 -u tests/phone/run.py android
