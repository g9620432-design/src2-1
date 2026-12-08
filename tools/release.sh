#!/bin/bash
set -e
V=2.1.0
[ -f /data/sr/app/hsr/manifest.sig ] || { echo 'no signed data pack in app/hsr'; exit 1; }
find /data/sr/app -name '*.pem' | grep -q . && { echo 'private key inside app!'; exit 1; }
cd /data/sr/app && rm -rf ../dist && node build.js
D="/data/sr/dist/HSR Chest Overlay-win32-x64"
(cd "$D/resources/app/node_modules" && for d in * .bin; do [ "$d" != koffi ] && rm -rf "$d"; done; true)
(cd "$D/locales" && for f in *; do [ "$f" != en-US.pak ] && [ "$f" != ru.pak ] && rm -f "$f"; done; true)
cd /data/sr && rm -rf "pkg/HSR Chest Overlay" && cp -r "$D" "pkg/HSR Chest Overlay" && cp release/README.txt "pkg/HSR Chest Overlay/README.txt"
rm -f release/HSR-Chest-Overlay-$V.zip && (cd pkg && zip -qr -9 ../release/HSR-Chest-Overlay-$V.zip "HSR Chest Overlay")
tar --exclude='app/node_modules' --exclude='chest3d/node_modules' --exclude='hsrpack/keys' --exclude='hsrpack/out' --exclude='*.pem' -czf release/HSR-Chest-Overlay-$V-source.tgz app/main.js app/boot.js app/preload.js app/package.json app/package-lock.json app/build.js app/hsr-config.json app/license-config.json app/assets app/data app/lib app/renderer app/hsr hsrpack/build.mjs hsrpack/build-engine.sh hsrpack/vite.bridge.config.ts hsrpack/bridge hsrpack/stubs hsrpack/ci-build.sh hsrpack/sparse.txt hosting/hsr-overlay-data installer/installer.nsi installer/*.bmp release/README.txt tools/gen_launcher_bg.py tools/release.sh tools/release-notes.json tools/make-patch.js tools/landing tools/video/src tools/video/public tools/video/remotion.config.ts tools/video/tsconfig.json tools/video/package.json tools/video/stills.mjs tools/i18n tools/license license/author tools/atlas/lib.js tools/atlas/pack.js tools/atlas/read.js tools/atlas/eval.js hoyo/build_portals.py chest3d/src chest3d/build.mjs chest3d/package.json
cd /data/sr/installer && NSISDIR=/data/sr/nsis /data/sr/nsis/linux/makensis -V2 -DAPPVER=$V installer.nsi
S=/data/sr/release/HSR-Chest-Overlay-Setup-$V.exe
[ -f "$S" ] && node -e 'const fs=require("fs"),[v,f]=process.argv.slice(1);const h=require("crypto").createHash("sha256").update(fs.readFileSync(f)).digest("hex");const H="/data/sr/hosting/hsr-overlay-data/app-release.json";let old={};try{old=JSON.parse(fs.readFileSync(H,"utf8"))}catch(e){}const shops=old.shops||JSON.parse(fs.readFileSync("/data/sr/app/license-config.json","utf8")).shops;const notes=JSON.parse(fs.readFileSync("/data/sr/tools/release-notes.json","utf8"));const out=JSON.stringify({version:v,url:`https://github.com/g9620432-design/HSR-CHESTOVERLAY/releases/download/v${v}/HSR-Chest-Overlay-Setup-${v}.exe`,sha256:h,notes,revoked:old.revoked||[],shops},null,2)+"\n";fs.writeFileSync("/data/sr/release/app-release.json",out);fs.writeFileSync(H,out)' $V "$S"
ls -la /data/sr/release
echo DONE
