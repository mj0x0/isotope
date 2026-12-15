// Hand-written prologue for the vendored kiri core (concatenated into
// src/scroll/kiri/core.ts by tools/vendor-kiri.sh). It provides everything
// the vendored files expect from kiri's non-vendored surroundings: mutable
// Workspace/KWin/Qt bindings the controller injects at startup, no-op stubs
// for kiri's compiled-effect channels, and the KiriHost seam the edited
// Tiled client state calls instead of kiri's ClientManager/World.

declare global {
    interface Number {
        round(this: number): number;
        floor(this: number): number;
        ceil(this: number): number;
    }
    interface Function {
        partial<H extends any[], T extends any[], R>(
            this: (...args: [...H, ...T]) => R,
            ...head: H
        ): (...tail: T) => R;
    }
}

// kiri's extern/global.d.ts: the QML runtime provides console
declare const console: Console;

let Workspace: Workspace = undefined as unknown as Workspace;
let KWin: KWin = undefined as unknown as KWin;
let Qt: Qt = undefined as unknown as Qt;
// kiri's QML root item; parents the Delayer timers. Until it is set, every
// Delayer silently no-ops.
let qmlBase: any = undefined;

let kiriLogger: ((...args: unknown[]) => void) | null = null;

export function initKiriGlobals(globals: {
    workspace: unknown;
    qt: unknown;
    kwin?: unknown;
    qmlRoot?: unknown;
    log?: (...args: unknown[]) => void;
}): void {
    Workspace = globals.workspace as Workspace;
    Qt = globals.qt as Qt;
    if (globals.kwin !== undefined) {
        KWin = globals.kwin as KWin;
    }
    if (globals.qmlRoot !== undefined) {
        qmlBase = globals.qmlRoot;
    }
    if (globals.log !== undefined) {
        kiriLogger = globals.log;
    }
}

function log(...args: unknown[]): void {
    if (kiriLogger !== null) {
        kiriLogger(...args);
    } else {
        console.log("Polonium scrolling:", ...args);
    }
}

function i18n(text: string): string {
    return text;
}

// the operations the edited Tiled.ts needs from the scrolling driver
export interface KiriHost {
    readonly dragStartDistance: number;
    // run a layout mutation, then arrange (kiri's world.do)
    run(f: () => void): void;
    scheduleArrange(): void;
    floatWindow(client: ClientWrapper): void;
    pinClient(kwinClient: KwinClient): void;
    setDragPending(client: ClientWrapper, start: (() => void) | null): void;
    floatForDrag(client: ClientWrapper, immediately?: boolean): void;
    resizeEdgeDoubleClick(
        window: Window,
        horizontal: boolean,
        vertical: boolean,
    ): void;
    tiledOnlyWhileFullScreen(kwinClient: KwinClient): boolean;
}

let kiriHost: KiriHost = undefined as unknown as KiriHost;

export function setKiriHost(host: KiriHost): void {
    kiriHost = host;
}

// narrow structural stand-ins for kiri's World/ClientManager/DesktopManager,
// implemented by the scrolling driver (Floating.ts and TiledMinimized.ts call
// through these verbatim)
export interface KiriClientManager {
    tileClient(
        client: ClientWrapper,
        grid: Grid,
        placement?: ClientState.Tiled.Placement,
    ): void;
    tileClientIfPossible(kwinClient: KwinClient): void;
    floatClient(client: ClientWrapper, recover?: boolean): void;
    pinClient(kwinClient: KwinClient): void;
    floatingDragStarted(client: ClientWrapper): void;
    floatingMinimized(kwinClient: KwinClient): void;
}

export interface KiriDesktopManager {
    getDesktopForClient(
        kwinClient: KwinClient,
        outputName?: string,
    ): Desktop | undefined;
}

export interface World {
    do(
        f: (
            clientManager: KiriClientManager,
            desktopManager: KiriDesktopManager,
        ) => void,
    ): void;
}

namespace ClientManager {
    export interface Config {
        floatingKeepAbove: boolean;
    }
}

export interface LayoutProfile {
    desktop: Desktop.Config;
    layout: LayoutConfig;
}

export interface TabIndicator {
    x: number;
    y: number;
    width: number;
    height: number;
    vertical: boolean;
    count: number;
    active: number;
    windows: string[];
    tabs: { x: number; y: number; width: number; height: number }[];
}

// kiri's pins (windows reserving tiling space) are not ported: the whole
// client area is available
export class PinManager {
    public getAvailableSpace(
        kwinDesktop: KwinDesktop,
        clientArea: QmlRect,
    ): { top: number; bottom: number; left: number; right: number } {
        return {
            top: clientArea.y,
            bottom: clientArea.y + clientArea.height,
            left: clientArea.x,
            right: clientArea.x + clientArea.width,
        };
    }
}

// kiri's activateWindow (utils/log.ts) without the journal
function activateWindow(kwinClient: KwinClient, cause: string): void {
    if (!isOnCurrentActivity(kwinClient)) {
        // KWin would switch the activity to show it
        return;
    }
    Workspace.activeWindow = kwinClient;
}

// kiri's compiled-effect channels (Kiri.ts): no effects here, every channel
// no-ops
function setWindowOutput(id: string, name: string | null): void {}

function setParkedPosition(
    id: string,
    position: [number, number] | null,
): void {}

function setVisualPosition(
    id: string,
    position: [number, number] | null,
): void {}

function setWindowOpacity(id: string, opacity: number | null): void {}

function setWindowFloating(id: string, floating: boolean): void {}

function setWindowUrgent(id: string, urgent: boolean): void {}

function setWindowDecorations(id: string, rule: unknown): void {}

function publishTabIndicators(
    owner: Desktop,
    indicators: TabIndicator[],
): void {}

function canParkWindows(): boolean {
    return false;
}

function opacityByEffect(): boolean {
    return false;
}
