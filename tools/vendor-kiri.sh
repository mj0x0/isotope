#!/usr/bin/env bash
# Vendors the kiri scrolling layout core into src/scroll/kiri/core.ts.
# kiri compiles with module "none" (cross-file references are bare global
# identifiers), so the files below are concatenated into one module between
# the hand-written prologue.ts and epilogue.ts. Every file is byte-for-byte
# upstream except world/clientState/Tiled.ts, edited by the anchored patch
# below; patch runs with --fuzz=0 and the script fails loudly if an anchor
# stops matching.
set -euo pipefail

KIRI=${KIRI:-/home/doobs/Documents/Development/kiri}
PIN=6cec2ee

cd "$(dirname "$0")/.."

ACTUAL=$(git -C "$KIRI" rev-parse --short HEAD)
if [ "$ACTUAL" != "$PIN" ]; then
    echo "vendor-kiri: kiri checkout at $ACTUAL, expected pin $PIN" >&2
    exit 1
fi
FULL=$(git -C "$KIRI" rev-parse HEAD)

OUT=src/scroll/kiri/core.ts
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# dependency order; extern/qt.ts and extern/kwin.ts carry the ambient types
# the code needs (module-scoped here, so they cannot collide with Polonium's
# globals). utils/niriSwipe.ts (NiriSnap/NiriSpring), world/PinManager's
# replacement and world/clientState/Shell.ts are extras the listed files need.
FILES="
src/lib/extern/qt.ts
src/lib/extern/kwin.ts
src/lib/utils/functions.ts
src/lib/utils/math.ts
src/lib/utils/collections.ts
src/lib/utils/LinkedList.ts
src/lib/utils/Delayer.ts
src/lib/utils/Doer.ts
src/lib/utils/RateLimiter.ts
src/lib/utils/SignalManager.ts
src/lib/utils/outputDesktops.ts
src/lib/utils/gestureScroll.ts
src/lib/utils/fillSpace.ts
src/lib/utils/niriSwipe.ts
src/lib/layout/Range.ts
src/lib/layout/LayoutConfig.ts
src/lib/layout/Window.ts
src/lib/layout/Column.ts
src/lib/layout/Grid.ts
src/lib/layout/Desktop.ts
src/lib/behavior/SizeChange.ts
src/lib/behavior/PresetWidths.ts
src/lib/behavior/columnResizer/ContextualResizer.ts
src/lib/behavior/columnResizer/RawResizer.ts
src/lib/behavior/scroller/CenteredScroller.ts
src/lib/behavior/scroller/GroupedScroller.ts
src/lib/behavior/scroller/LazyScroller.ts
src/lib/behavior/scroller/OnOverflowScroller.ts
src/lib/behavior/scrollClamper/CenterClamper.ts
src/lib/behavior/scrollClamper/EdgeClamper.ts
src/lib/world/Clients.ts
src/lib/world/ClientWrapper.ts
src/lib/world/FocusPassing.ts
src/lib/world/KiriFocus.ts
src/lib/world/clientState/Manager.ts
src/lib/world/clientState/Shell.ts
src/lib/world/clientState/Floating.ts
src/lib/world/clientState/TiledMinimized.ts
src/lib/world/clientState/Tiled.ts
"

for f in $FILES; do
    if [ ! -f "$KIRI/$f" ]; then
        echo "vendor-kiri: missing $KIRI/$f" >&2
        exit 1
    fi
done

# Tiled.ts edits: drop the desktopsChanged/activitiesChanged/minimizedChanged
# connects (Polonium's controller owns display routing and minimize) and route
# the ClientManager.*/world.do calls through the KiriHost seam.
cp "$KIRI/src/lib/world/clientState/Tiled.ts" "$TMP/Tiled.ts"
patch --batch --fuzz=0 --no-backup-if-mismatch "$TMP/Tiled.ts" <<'TILED_PATCH'
--- Tiled.ts
+++ Tiled.ts
@@ -45,7 +45,7 @@
 
             this.window = window;
             this.relayoutDelayer = new Delayer(Tiled.maxExternalFrameGeometryChangedIntervalMs, () => {
-                world.do(() => window.column.grid.desktop.onLayoutChanged());
+                kiriHost.run(() => window.column.grid.desktop.onLayoutChanged());
             });
             // KWin does not take a geometry for a window that is being maximized or restored: the layout reacts when it
             // is done
@@ -53,14 +53,14 @@
                 const mode = this.pendingMaximized;
                 this.pendingMaximized = null;
                 if (mode !== null) {
-                    world.do(() => { window.onMaximizedChanged(mode); });
+                    kiriHost.run(() => { window.onMaximizedChanged(mode); });
                 }
             });
             // KWin changes the frame of a window entering or leaving full-screen before it sets the flag: the layout
             // waits for the flag
             this.fullScreenDelayer = new Delayer(0, () => {
                 this.fullScreenFrame.pending = false;
-                world.do(() => window.onFrameGeometryChanged());
+                kiriHost.run(() => window.onFrameGeometryChanged());
             });
             this.signalManager = Tiled.initSignalManager(world, window, grid.config, this.relayoutDelayer, this.maximizedDelayer, this.fullScreenDelayer, this.fullScreenFrame, this.userResize, mode => { this.pendingMaximized = mode; });
         }
@@ -90,37 +90,6 @@
             const kwinClient = client.kwinClient;
             const manager = new SignalManager();
 
-            manager.connect(kwinClient.desktopsChanged, () => {
-                world.do((clientManager, desktopManager) => {
-                    const desktop = desktopManager.getDesktopForClient(kwinClient, window.column.grid.desktop.outputName);
-                    if (desktop === undefined) {
-                        // windows on multiple desktops are not supported; the window is tiled again when the desktop settles
-                        clientManager.floatClient(client, true);
-                        return;
-                    }
-                    Tiled.moveWindowToGrid(window, desktop.grid);
-                });
-            });
-
-            manager.connect(kwinClient.activitiesChanged, () => {
-                world.do((clientManager, desktopManager) => {
-                    const desktop = desktopManager.getDesktopForClient(kwinClient, window.column.grid.desktop.outputName);
-                    if (desktop === undefined) {
-                        // windows on multiple activities are not supported (see above)
-                        clientManager.floatClient(client, true);
-                        return;
-                    }
-                    Tiled.moveWindowToGrid(window, desktop.grid);
-                });
-            });
-
-            manager.connect(kwinClient.minimizedChanged, () => {
-                console.assert(kwinClient.minimized);
-                world.do((clientManager, desktopManager) => {
-                    clientManager.minimizeClient(kwinClient);
-                });
-            });
-
             manager.connect(kwinClient.maximizedAboutToChange, (maximizedMode: MaximizedMode) => {
                 setPendingMaximized(maximizedMode);
                 maximizedDelayer.run();
@@ -145,16 +114,16 @@
                         // niri: the window stays in the grid until the pointer has travelled 256 px
                         dragStart = { x: Workspace.cursorPos.x, y: Workspace.cursorPos.y };
                         dragHome = { x: kwinClient.frameGeometry.x, y: kwinClient.frameGeometry.y };
-                        dragLimit = ClientManager.dragStartDistance;
+                        dragLimit = kiriHost.dragStartDistance;
                         // the other mouse button takes it out of the grid at once, as a floating window
-                        world.do((clientManager, desktopManager) => clientManager.setDragPending(client, () => {
+                        kiriHost.setDragPending(client, () => {
                             if (dragStart !== null) {
                                 dragStart = null;
                                 moving = false;
-                                clientManager.setDragPending(client, null);
-                                clientManager.floatForDrag(client, true);
+                                kiriHost.setDragPending(client, null);
+                                kiriHost.floatForDrag(client, true);
                             }
-                        }));
+                        });
                     }
                     moving = true;
                     return;
@@ -181,7 +150,7 @@
                         const common = edges & last.edges;
                         client.userResizeIgnored = true;
                         resizeIgnored = true;
-                        world.doResizeEdgeDoubleClick(window, (common & Tiled.edgesLeftRight) !== 0, (common & Tiled.edgesTopBottom) !== 0);
+                        kiriHost.resizeEdgeDoubleClick(window, (common & Tiled.edgesLeftRight) !== 0, (common & Tiled.edgesTopBottom) !== 0);
                         return;
                     }
                     resizing = true;
@@ -225,7 +194,7 @@
                 }
                 resizeRequest = requested;
                 let allowed = requested;
-                world.do(() => { allowed = window.column.onUserResizeRequested(window, requested, previous, leftEdge); });
+                kiriHost.run(() => { allowed = window.column.onUserResizeRequested(window, requested, previous, leftEdge); });
                 if (allowed.width !== asked.width || allowed.height !== asked.height || allowed.x !== asked.x) {
                     resizeRequest = allowed;
                     client.setFrame(allowed);
@@ -234,19 +203,19 @@
 
             manager.connect(kwinClient.interactiveMoveResizeFinished, () => {
                 if (dragStart !== null) {
-                    world.do((clientManager, desktopManager) => clientManager.setDragPending(client, null));
+                    kiriHost.setDragPending(client, null);
                 }
                 dragStart = null;
                 setVisualPosition(String(kwinClient.internalId), null);
                 if (moving) {
                     moving = false;
-                    world.do(() => window.column.grid.desktop.onLayoutChanged()); // move the dragged window back to its position
+                    kiriHost.run(() => window.column.grid.desktop.onLayoutChanged()); // move the dragged window back to its position
                 }
                 if (resizeIgnored) {
                     resizeIgnored = false;
                     resizeHeld = null;
                     client.userResizeIgnored = false;
-                    world.do(() => window.column.grid.desktop.onLayoutChanged());
+                    kiriHost.run(() => window.column.grid.desktop.onLayoutChanged());
                 }
                 if (resizing) {
                     resizing = false;
@@ -261,9 +230,7 @@
             manager.connect(kwinClient.frameGeometryChanged, (oldGeometry: QmlRect) => {
                 // on Wayland, this fires after `tileChanged`
                 if (kwinClient.tile !== null) {
-                    world.do((clientManager, desktopManager) => {
-                        clientManager.pinClient(kwinClient);
-                    });
+                    kiriHost.pinClient(kwinClient);
                     return;
                 }
 
@@ -274,10 +241,8 @@
                     if (squared >= dragLimit * dragLimit) {
                         dragStart = null;
                         moving = false;
-                        world.do((clientManager, desktopManager) => {
-                            clientManager.setDragPending(client, null);
-                            clientManager.floatForDrag(client);
-                        });
+                        kiriHost.setDragPending(client, null);
+                        kiriHost.floatForDrag(client);
                     } else {
                         // niri's rubber band (limit 0.5, stiffness 1): the effect paints the window at (1 - 1 / (2x +
                         // 1)) / 2 of the travel
@@ -310,7 +275,7 @@
                     if (resizeIgnored) {
                         return;
                     }
-                    world.do(() => {
+                    kiriHost.run(() => {
                         if (newGeometry.width !== oldGeometry.width) {
                             window.column.onUserResizeWidth(
                                 resizeStartWidth,
@@ -328,10 +293,10 @@
                         }
                     });
                 } else if (window.column.grid.isUserResizing() && !client.isManipulatingGeometry(newGeometry)) {
-                    world.do(() => window.column.grid.desktop.onLayoutChanged());
+                    kiriHost.run(() => window.column.grid.desktop.onLayoutChanged());
                 } else if (client.windowedFullScreen && kwinClient.fullScreen && !window.column.grid.isUserResizing() &&
                     Clients.isFrameFullScreenSize(kwinClient)) {
-                    world.do(() => window.column.grid.desktop.onLayoutChanged());
+                    kiriHost.run(() => window.column.grid.desktop.onLayoutChanged());
                 } else if (
                     config.tileMaximized && client.getMaximizedMode() !== MaximizedMode.Unmaximized && !kwinClient.move &&
                     !window.column.grid.isUserResizing() && !client.isManipulatingGeometry(newGeometry)
@@ -371,12 +336,12 @@
                         return;
                     }
                     if (client.takeLearnedHeight()) {
-                        world.do(() => {
+                        kiriHost.run(() => {
                             window.onFrameGeometryChanged();
                             window.column.resizeWindows();
                         });
                     } else if (externalFrameGeometryChangedRateLimiter.acquire()) {
-                        world.do(() => window.onFrameGeometryChanged());
+                        kiriHost.run(() => window.onFrameGeometryChanged());
                     } else {
                         relayoutDelayer.run();
                     }
@@ -392,13 +357,13 @@
                     fullScreenFrame.pending = false;
                     fullScreenDelayer.stop();
                     if (!kwinClient.fullScreen) {
-                        world.do(() => window.onLeftFullScreenFrame());
+                        kiriHost.run(() => window.onLeftFullScreenFrame());
                     }
                 }
-                world.do((clientManager, desktopManager) => {
+                kiriHost.run(() => {
                     // some clients only turn out to be untileable after exiting full-screen mode
-                    if (!Clients.canTileEver(kwinClient) || clientManager.tiledOnlyWhileFullScreen(kwinClient)) {
-                        clientManager.floatClient(client);
+                    if (!Clients.canTileEver(kwinClient) || kiriHost.tiledOnlyWhileFullScreen(kwinClient)) {
+                        kiriHost.floatWindow(client);
                         return;
                     }
 
@@ -412,9 +377,7 @@
             manager.connect(kwinClient.tileChanged, () => {
                 // on X11, this fires after `frameGeometryChanged`
                 if (kwinClient.tile !== null) {
-                    world.do((clientManager, desktopManager) => {
-                        clientManager.pinClient(kwinClient);
-                    });
+                    kiriHost.pinClient(kwinClient);
                 }
             });
 
TILED_PATCH

if grep -qE 'world\.|ClientManager\.|desktopsChanged|activitiesChanged|minimizedChanged' "$TMP/Tiled.ts"; then
    echo "vendor-kiri: unexpected reference survived the Tiled.ts patch" >&2
    exit 1
fi

{
    cat <<HEADER
// GENERATED by tools/vendor-kiri.sh - DO NOT EDIT
//
// kiri scrolling layout core, vendored from the kiri checkout pinned at
// commit $FULL (kiri is GPL-3.0, like this repo; see license.txt).
//
// kiri compiles with module "none": its files reference each other by bare
// global identifiers, so they are concatenated into this single module and
// must not be given per-file imports. Every file is byte-for-byte upstream
// except src/lib/world/clientState/Tiled.ts, whose documented edits are the
// anchored patch in tools/vendor-kiri.sh.

HEADER
    cat src/scroll/kiri/prologue.ts
    for f in $FILES; do
        echo
        echo "// ==== kiri:$f ===="
        if [ "$f" = src/lib/world/clientState/Tiled.ts ]; then
            cat "$TMP/Tiled.ts"
        else
            cat "$KIRI/$f"
        fi
    done
    echo
    cat src/scroll/kiri/epilogue.ts
} > "$TMP/core.ts"

mv "$TMP/core.ts" "$OUT"
echo "vendor-kiri: wrote $OUT from kiri $FULL"
