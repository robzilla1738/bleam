#!/bin/sh
# Builds the iPhone, iPad and Apple TV app on a Mac with Xcode.
#   scripts/apple.sh ios-sim|tvos-sim     an app for the simulator, in build/apple/<target>/Bleam.app
#   scripts/apple.sh ios|tvos             the same for a device, not signed (Xcode signs: open apple/Bleam.xcodeproj)
#   ... --dev                             quick to build and slower to run
#   ... --lib                             only the Blood library, which is what the Xcode project asks for
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
dev=""; lib=""; target=""
for a in "$@"; do case "$a" in
    --dev) dev="--dev" ;; --lib) lib=1 ;; ios|tvos|ios-sim|tvos-sim) target="$a" ;;
    *) echo "usage: scripts/apple.sh ios|tvos|ios-sim|tvos-sim [--dev] [--lib]" >&2; exit 2 ;;
esac; done
case "$target" in
    ios) sdk=iphoneos; triple=arm64-apple-ios17.4; device=iphone; platform=iphoneos ;;
    ios-sim) sdk=iphonesimulator; triple=arm64-apple-ios17.4-simulator; device=iphone; platform=iphonesimulator ;;
    tvos) sdk=appletvos; triple=arm64-apple-tvos17.4; device=tv; platform=appletvos ;;
    tvos-sim) sdk=appletvsimulator; triple=arm64-apple-tvos17.4-simulator; device=tv; platform=appletvsimulator ;;
    *) echo "scripts/apple.sh: say which target: ios, tvos, ios-sim or tvos-sim" >&2; exit 2 ;;
esac
out="build/apple/$target"
mkdir -p "$out"
blood build bleam.apple $dev --target "$target-arm64" --emit staticlib -o "$out/libbleam.a"
[ -z "$lib" ] || exit 0

app="$out/Bleam.app"
rm -rf "$app"
mkdir -p "$app"
# The program starts in Blood: `bleam_main` takes the place of C's `main`.
xcrun -sdk "$sdk" clang -target "$triple" -o "$app/Bleam" "$out/libbleam.a" -Wl,-e,_bleam_main -Wl,-dead_strip \
    -framework UIKit -framework Foundation -framework QuartzCore -framework CoreGraphics -framework AVFoundation -framework AVKit \
    -framework CoreMedia -framework CoreText -framework Security -framework MediaPlayer -lobjc
sed -e "s/\$(PRODUCT_BUNDLE_IDENTIFIER)/app.bleam.client/" -e "s/\$(EXECUTABLE_NAME)/Bleam/" "apple/res/$device.plist" > "$app/Info.plist"
cp apple/res/Archivo.ttf apple/res/Archivo-license.txt "$app/"
/usr/libexec/PlistBuddy -c "Add :MinimumOSVersion string 17.4" -c "Add :CFBundleSupportedPlatforms array" -c "Add :CFBundleSupportedPlatforms:0 string $(case $platform in iphoneos) echo iPhoneOS ;; iphonesimulator) echo iPhoneSimulator ;; appletvos) echo AppleTVOS ;; *) echo AppleTVSimulator ;; esac)" "$app/Info.plist"
echo "ok: $app"
