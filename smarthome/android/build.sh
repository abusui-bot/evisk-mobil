#!/usr/bin/env bash
# Construiește CasaSmart.apk fără Android Studio / Gradle.
# Necesită: JDK 8+, aapt2, dx (dalvik-exchange), zipalign, apksigner și android.jar (API 23+).
# Pe Ubuntu/Debian: sudo apt install default-jdk aapt dalvik-exchange zipalign apksigner android-sdk-platform-23
set -euo pipefail
cd "$(dirname "$0")"

VERSION_NAME="${VERSION_NAME:-1.0.0}"
VERSION_CODE="${VERSION_CODE:-1}"
ANDROID_JAR="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
DX="$(command -v dalvik-exchange || command -v dx)"
KEYSTORE="${KEYSTORE:-$PWD/keystore/casasmart.jks}"
KS_ALIAS="${KS_ALIAS:-casasmart}"
export KS_PASS="${KS_PASS:-casasmart}"
OUT="$PWD/build"
APK="${APK_OUT:-$PWD/../CasaSmart.apk}"

rm -rf "$OUT"
mkdir -p "$OUT/classes" "$OUT/assets/www/core"

echo "› Copiez interfața în assets"
cp -r ../public/. "$OUT/assets/www/"
rm -f "$OUT/assets/www/sw.js"
cp ../core/*.js "$OUT/assets/www/core/"
cp www/local-backend.js "$OUT/assets/www/"
sed -i 's#<script src="app.js"></script>#<script src="core/tuya.js"></script>\n  <script src="core/mock.js"></script>\n  <script src="core/router.js"></script>\n  <script src="local-backend.js"></script>\n  <script src="app.js"></script>#' \
  "$OUT/assets/www/index.html"
grep -q local-backend.js "$OUT/assets/www/index.html" || { echo "index.html: nu am putut adăuga scripturile"; exit 1; }

echo "› Resurse (aapt2)"
aapt2 compile --dir res -o "$OUT/res.zip"
aapt2 link -o "$OUT/base.apk" -I "$ANDROID_JAR" --manifest AndroidManifest.xml \
  -A "$OUT/assets" --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" "$OUT/res.zip"

echo "› Compilare Java"
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -encoding UTF-8 \
  -d "$OUT/classes" $(find src -name '*.java')

echo "› DEX"
"$DX" --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"

echo "› Împachetare, aliniere, semnare"
cp "$OUT/base.apk" "$OUT/unsigned.apk"
(cd "$OUT" && zip -q -j unsigned.apk classes.dex)
zipalign -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
if [ ! -f "$KEYSTORE" ]; then
  echo "› Cheie de semnare nouă: $KEYSTORE (păstreaz-o! fără ea nu poți actualiza aplicația instalată)"
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -keystore "$KEYSTORE" -alias "$KS_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=Casa Smart" >/dev/null 2>&1
fi
apksigner sign --ks "$KEYSTORE" --ks-key-alias "$KS_ALIAS" --ks-pass env:KS_PASS --key-pass env:KS_PASS \
  --v4-signing-enabled false --out "$APK" "$OUT/aligned.apk"
apksigner verify "$APK"
echo "✓ Gata: $APK ($(du -h "$APK" | cut -f1))"
