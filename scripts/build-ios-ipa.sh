#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

command -v xcodebuild >/dev/null || { printf '%s\n' 'Xcode 26+ on macOS is required.' >&2; exit 1; }
version=$(node -p 'require("./package.json").version')
build=$(node -p 'require("./package.json").version.split(".").map(Number).reduce((n, part) => n * 100 + part)')
output="$PWD/artifacts/mobile"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

FILEFREE_NATIVE=ios BASE_PATH=/ npm run build
npx --no-install cap sync ios
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -sdk iphoneos -derivedDataPath "$scratch/derived" \
  ARCHS=arm64 ONLY_ACTIVE_ARCH=NO CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" DEVELOPMENT_TEAM="" PROVISIONING_PROFILE_SPECIFIER="" \
  "MARKETING_VERSION=$version" "CURRENT_PROJECT_VERSION=$build" build

app="$scratch/derived/Build/Products/Release-iphoneos/App.app"
plist="$app/Info.plist"
read_plist() { /usr/libexec/PlistBuddy -c "Print :$1" "$plist"; }
exe="$app/$(read_plist CFBundleExecutable)"
test "$(read_plist CFBundleShortVersionString)" = "$version"
test "$(read_plist UIDeviceFamily:0)" = 1
test "$(read_plist UIDeviceFamily:1)" = 2
test -f "$app/public/index.html"
test ! -e "$app/public/ocr-assets"
font=pdf-assets/text/unifont-15.0.06.bin
cmp "dist/$font" "$app/public/$font"
test "$(xcrun lipo -archs "$exe")" = arm64
xcrun vtool -show-build "$exe" | awk '$1 == "platform" && $2 == "IOS" { found=1 } END { exit !found }'
test ! -e "$app/embedded.mobileprovision"
test ! -e "$app/_CodeSignature"
if codesign -d "$exe" 2>/dev/null; then
  echo "The iOS executable unexpectedly contains a signature." >&2
  exit 1
fi

mkdir -p "$output" "$scratch/Payload"
ditto "$app" "$scratch/Payload/App.app"
name="FileFree-v$version-ios-arm64-unsigned.ipa"
ditto -c -k --keepParent "$scratch/Payload" "$output/$name"
unzip -tq "$output/$name"
test "$(unzip -p "$output/$name" Payload/App.app/Info.plist | wc -c)" -gt 0
(cd "$output" && shasum -a 256 "$name" > "$name.sha256")
printf '%s\n' "$output/$name"
