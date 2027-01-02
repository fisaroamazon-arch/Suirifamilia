#!/usr/bin/env bash
# Fluxo manual legado. A AAB usa o workflow play-aab.yml.
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:?Defina ANDROID_HOME para o SDK Android.}"
: "${SUIRI_ANDROID_KEYSTORE:?Informe o keystore do Suíri Família.}"
: "${SUIRI_ANDROID_KEY_ALIAS:?Informe o alias da chave.}"
: "${SUIRI_ANDROID_STORE_PASSWORD:?Informe a senha do keystore.}"
: "${SUIRI_ANDROID_KEY_PASSWORD:?Informe a senha da chave.}"
gradle --no-daemon --console=plain :app:assembleRelease
apk=app/build/outputs/apk/release/app-release.apk
"$sdk/build-tools/35.0.0/apksigner" verify "$apk"
mkdir -p build
cp "$apk" build/suiri-familia.apk
