#!/bin/sh
# Builds the iPhone, iPad and Apple TV app on a Mac with Xcode.
#   scripts/apple.sh ios-sim|tvos-sim     an app for the simulator, in build/apple/<target>/Circulate.app
#   scripts/apple.sh ios|tvos             the same for a device, not signed
#   ... --dev                             quick to build and slower to run
# To run it on your own iPhone or Apple TV, open apple/Circulate.xcodeproj and choose your team. Xcode then calls
# this script with --xcode for the program itself, and does the resources and the signing.
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
dev=""; xcode=""; target=""
for a in "$@"; do case "$a" in
    --dev) dev="--dev" ;; --xcode) xcode=1 ;; ios|tvos|ios-sim|tvos-sim) target="$a" ;;
    *) echo "usage: scripts/apple.sh ios|tvos|ios-sim|tvos-sim [--dev]" >&2; exit 2 ;;
esac; done
if [ -n "$xcode" ]; then
    [ "${CONFIGURATION:-Debug}" = Release ] || dev="--dev"
    case "$PLATFORM_NAME" in iphoneos) target=ios ;; iphonesimulator) target=ios-sim ;; appletvos) target=tvos ;; appletvsimulator) target=tvos-sim ;; esac
    command -v blood > /dev/null || { echo "error: Blood isn't installed. See https://blood-lang.org" >&2; exit 1; }
fi
case "$target" in
    ios) platform=iphoneos; name=iPhoneOS; triple=arm64-apple-ios17.4; res=ios; plist=iphone ;;
    ios-sim) platform=iphonesimulator; name=iPhoneSimulator; triple=arm64-apple-ios17.4-simulator; res=ios; plist=iphone ;;
    tvos) platform=appletvos; name=AppleTVOS; triple=arm64-apple-tvos17.4; res=tv; plist=tv ;;
    tvos-sim) platform=appletvsimulator; name=AppleTVSimulator; triple=arm64-apple-tvos17.4-simulator; res=tv; plist=tv ;;
    *) echo "scripts/apple.sh: say which target: ios, tvos, ios-sim or tvos-sim" >&2; exit 2 ;;
esac
out="build/apple/$target"
mkdir -p "$out"
blood build circulate.apple $dev --target "$target-arm64" --emit staticlib -o "$out/libcirculate.a"

# The program starts in Blood: `circulate_main` takes the place of C's `main`.
link() {
    mkdir -p "$(dirname "$1")"
    xcrun -sdk "$platform" clang -target "$triple" -o "$1" "$out/libcirculate.a" -Wl,-e,_circulate_main -Wl,-dead_strip \
        -framework UIKit -framework Foundation -framework QuartzCore -framework CoreGraphics -framework AVFoundation -framework AVKit \
        -framework CoreMedia -framework CoreText -framework Security -framework MediaPlayer -lobjc
}
if [ -n "$xcode" ]; then
    link "$TARGET_BUILD_DIR/$EXECUTABLE_PATH"
    exit 0
fi

app="$out/Circulate.app"
rm -rf "$app"
link "$app/Circulate"
sed -e "s/\$(PRODUCT_BUNDLE_IDENTIFIER)/app.circulate.client/" -e "s/\$(EXECUTABLE_NAME)/Circulate/" "apple/res/$plist.plist" > "$app/Info.plist"
cp apple/res/*.ttf apple/res/*-license.txt "apple/res/grain@2x.png" "$app/"
if [ "$res" = tv ]; then icon="--app-icon Icon --target-device tv"; families=3
else icon="--app-icon AppIcon --target-device iphone --target-device ipad"; families="1 2"; fi
xcrun actool "apple/res/$res/Assets.xcassets" --compile "$app" --platform "$platform" --minimum-deployment-target 17.4 $icon \
    --output-partial-info-plist "$PWD/$out/icons.plist" --errors --warnings --output-format human-readable-text
/usr/libexec/PlistBuddy -c "Merge $out/icons.plist" -c "Add :MinimumOSVersion string 17.4" -c "Add :CFBundleSupportedPlatforms array" -c "Add :CFBundleSupportedPlatforms:0 string $name" \
    -c "Add :UIDeviceFamily array" "$app/Info.plist"
for f in $families; do /usr/libexec/PlistBuddy -c "Add :UIDeviceFamily: integer $f" "$app/Info.plist"; done
echo "ok: $app"
