#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}
if [[ -z "$sdk" ]]; then
  printf '%s\n' 'Point ANDROID_HOME to an Android SDK with platform 36 and Build Tools 35.0.0 and 36.0.0.' >&2
  exit 1
fi
tools="${sdk}/build-tools/36.0.0"
version=$(node -p 'require("./package.json").version')
build=$(node -p 'require("./package.json").version.split(".").map(Number).reduce((n, part) => n * 100 + part)')
output="$PWD/artifacts/mobile"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
suffix=

BASE_PATH=/ npm run build
npx --no-install cap sync android
(
  cd android
  for attempt in 1 2 3; do
    if bash ./gradlew :app:assembleRelease "-PfilefreeVersion=$version" "-PfilefreeVersionCode=$build" \
        --no-daemon 2>&1 | tee "$scratch/gradle.log"; then
      break
    fi
    if [[ "$attempt" == 3 ]] || ! grep -Eq 'Received status code (429|502|503|504)|Read timed out|Connection reset' "$scratch/gradle.log"; then
      exit 1
    fi
    echo "Transient Gradle download failure. Retrying in $((attempt * 20)) seconds."
    sleep "$((attempt * 20))"
  done
)

if [[ -n "${ANDROID_KEYSTORE_BASE64:-}" ]]; then
  : "${ANDROID_KEY_ALIAS:?Set ANDROID_KEY_ALIAS for the project signing key}"
  : "${ANDROID_STORE_PASSWORD:?Set ANDROID_STORE_PASSWORD for the project signing key}"
  : "${ANDROID_KEY_PASSWORD:?Set ANDROID_KEY_PASSWORD for the project signing key}"
  printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$scratch/signing.jks"
else
  suffix=-ephemeral
  export ANDROID_STORE_PASSWORD
  ANDROID_STORE_PASSWORD=$(openssl rand -hex 24)
  export ANDROID_KEY_PASSWORD="$ANDROID_STORE_PASSWORD"
  export ANDROID_KEY_ALIAS=filefree
  keytool -genkeypair -noprompt -storetype JKS -keystore "$scratch/signing.jks" \
    -storepass:env ANDROID_STORE_PASSWORD -keypass:env ANDROID_KEY_PASSWORD \
    -alias "$ANDROID_KEY_ALIAS" -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=FileFree Local Build'
fi

mkdir -p "$output"
name="FileFree-v$version-android$suffix.apk"
"$tools/zipalign" -P 16 -f 4 android/app/build/outputs/apk/release/app-release-unsigned.apk "$scratch/aligned.apk"
"$tools/apksigner" sign --ks "$scratch/signing.jks" --ks-key-alias "$ANDROID_KEY_ALIAS" \
  --ks-pass env:ANDROID_STORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD \
  --out "$output/$name" "$scratch/aligned.apk"
"$tools/apksigner" verify --min-sdk-version 24 --print-certs "$output/$name"
"$tools/zipalign" -c -P 16 4 "$output/$name"
badging=$("$tools/aapt" dump badging "$output/$name")
grep -Fq "versionCode='$build' versionName='$version'" <<< "$badging"
unzip -p "$output/$name" assets/public/index.html > "$scratch/index.html"
test -s "$scratch/index.html"
for asset in dist/pdf-assets/text/unifont-15.0.06.bin dist/ocr-assets/*.bin; do
  unzip -p "$output/$name" "assets/public/${asset#dist/}" | cmp - "$asset"
done
(cd "$output" && sha256sum "$name" > "$name.sha256")
printf '%s\n' "$output/$name"
