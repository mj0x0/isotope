import { Edge, Tile as KwinTile, Window as KwinWindow } from "kwin-api";
import { TilingEngineType } from "../engine";
import type { DriverInterface } from "./index";
import { config, console, controller as ctrl } from "../controller";
import { Direction } from "../util";
import { Display } from "../controller/event";
import { Config, DragPolicy, ScrollingScroller } from "../controller/config";
import {
    CenterClamper,
    CenteredScroller,
    ClientState,
    ClientWrapper,
    Desktop,
    EdgeClamper,
    FocusPassing,
    Grid,
    GroupedScroller,
    LazyScroller,
    OnOverflowScroller,
    PinManager,
    PresetWidths,
} from "../scroll/kiri/core";
import type {
    KiriClientManager,
    KiriDesktopManager,
    KiriHost,
    KwinClient,
    KwinDesktop,
    LayoutProfile,
    Output as KiriOutput,
    Window as KiriWindow,
    World,
} from "../scroll/kiri/core";

const dragStartDistance = 256;
const presetWidthsDefault = "33.333%, 50%, 66.667%";

interface ScrollingSettings {
    columnWidth: number;
    scroller: ScrollingScroller;
    centerWhenFits: boolean;
    alwaysCenterSingleColumn: boolean;
    maximizeSingleColumn: boolean;
    presetWidths: string;
    columnWidthStep: number;
    windowHeightStep: number;
    manualScrollStep: number;
}

function parseSettings(raw?: object): ScrollingSettings {
    const r = (raw ?? {}) as Record<string, unknown>;
    const share = (v: unknown, def: number): number =>
        typeof v === "number" && v > 0 && v <= 1 ? v : def;
    const bool = (v: unknown, def: boolean): boolean =>
        typeof v === "boolean" ? v : def;
    const scroller = r.scroller;
    return {
        columnWidth: share(r.columnWidth, 0.5),
        scroller:
            typeof scroller === "number" &&
            Number.isInteger(scroller) &&
            scroller >= ScrollingScroller.Lazy &&
            scroller <= ScrollingScroller.OnOverflow
                ? scroller
                : ScrollingScroller.Lazy,
        centerWhenFits: bool(r.centerWhenFits, false),
        alwaysCenterSingleColumn: bool(r.alwaysCenterSingleColumn, false),
        maximizeSingleColumn: bool(r.maximizeSingleColumn, false),
        presetWidths:
            typeof r.presetWidths === "string" && r.presetWidths.trim() !== ""
                ? r.presetWidths
                : presetWidthsDefault,
        columnWidthStep: share(r.columnWidthStep, 0.1),
        windowHeightStep: share(r.windowHeightStep, 0.1),
        manualScrollStep:
            typeof r.manualScrollStep === "number" && r.manualScrollStep >= 1
                ? Math.round(r.manualScrollStep)
                : 200,
    };
}

function createScroller(kind: ScrollingScroller): Desktop.Scroller {
    switch (kind) {
        case ScrollingScroller.Centered:
            return new CenteredScroller();
        case ScrollingScroller.Grouped:
            return new GroupedScroller();
        case ScrollingScroller.OnOverflow:
            return new OnOverflowScroller();
        default:
            return new LazyScroller();
    }
}

function asKiriClient(window: KwinWindow): KwinClient {
    return window as unknown as KwinClient;
}

function asKwinWindow(client: KwinClient): KwinWindow {
    return client as unknown as KwinWindow;
}

interface ScrollingWindowState {
    client: ClientWrapper;
    tiled: ClientState.Tiled | null;
}

export class ScrollingDriver implements DriverInterface {
    private settings: ScrollingSettings;
    private settingsOverridden: boolean;
    private readonly kiriDesktop: Desktop;
    private readonly passer = new FocusPassing.Passer();
    // assigned by buildProfile, which the Desktop constructor pulls through
    private presetWidths!: PresetWidths;
    private windowMap: Map<KwinWindow, ScrollingWindowState> = new Map();
    private untiledWindows: Set<KwinWindow> = new Set();
    private savedActiveWindow: KwinWindow | null = null;
    private clearedRootTile = false;
    private profileCache: LayoutProfile | null = null;
    private profileConfig: Config | null = null;
    // the gap can change under the same Config via the rules file layer
    private profileGap: number = -1;

    private readonly kiriClientManager: KiriClientManager = {
        tileClient: (client) =>
            this.tileWindow(asKwinWindow(client.kwinClient)),
        tileClientIfPossible: (kwinClient) =>
            this.tileWindow(asKwinWindow(kwinClient)),
        floatClient: (client) =>
            this.untileWindow(asKwinWindow(client.kwinClient)),
        pinClient: () => {},
        floatingDragStarted: () => {},
        floatingMinimized: () => {},
    };

    private readonly kiriDesktopManager: KiriDesktopManager = {
        getDesktopForClient: (kwinClient) =>
            this.windowMap.has(asKwinWindow(kwinClient))
                ? this.kiriDesktop
                : undefined,
    };

    private readonly kiriWorld: World = {
        do: (f) => {
            f(this.kiriClientManager, this.kiriDesktopManager);
            this.kiriDesktop.arrange();
        },
    };

    constructor(display: Display, engineSettings?: object) {
        this.settingsOverridden = engineSettings !== undefined;
        this.settings = parseSettings(
            engineSettings ?? config().scrollingSettings,
        );
        this.kiriDesktop = new Desktop(
            display.desktop as unknown as KwinDesktop,
            new PinManager(),
            () => this.buildProfile(),
            display.output.name,
            () => display.output as unknown as KiriOutput,
            // >1 enables kiri's parking offset, which expects a compositor effect
            () => 1,
            this.passer,
        );
    }

    private buildProfile(): LayoutProfile {
        const conf = config();
        if (
            this.profileCache !== null &&
            this.profileConfig === conf &&
            this.profileGap === conf.tileGap
        ) {
            return this.profileCache;
        }
        // a config reload refreshes the defaults unless dbus/the settings
        // dialog pinned per-display values
        if (this.profileConfig !== conf && !this.settingsOverridden) {
            this.settings = parseSettings(conf.scrollingSettings);
        }
        this.profileConfig = conf;
        this.profileGap = conf.tileGap;
        const s = this.settings;
        try {
            this.presetWidths = new PresetWidths(s.presetWidths, conf.tileGap);
        } catch (e) {
            console().warn("invalid preset widths:", s.presetWidths);
            this.presetWidths = new PresetWidths(
                presetWidthsDefault,
                conf.tileGap,
            );
        }
        this.profileCache = {
            desktop: {
                marginTop: conf.tileGap,
                marginBottom: conf.tileGap,
                marginLeft: conf.tileGap,
                marginRight: conf.tileGap,
                alwaysCenterSingleColumn: s.alwaysCenterSingleColumn,
                maximizeSingleColumn: s.maximizeSingleColumn,
                gestureScroll: false,
                gestureScrollInvert: false,
                gestureScrollStep: 1920,
                scroller: createScroller(s.scroller),
                clamper:
                    s.scroller === ScrollingScroller.Centered ||
                    s.scroller === ScrollingScroller.Grouped
                        ? new CenterClamper()
                        : new EdgeClamper(s.centerWhenFits),
            },
            layout: {
                gapsInnerHorizontal: conf.tileGap,
                gapsInnerVertical: conf.tileGap,
                offScreenOpacity: 1,
                tabbedColumnsByDefault: false,
                tabIndicatorEnabled: false,
                tabIndicatorWidth: 4,
                tabIndicatorGap: 5,
                tabIndicatorLength: 0.5,
                tabIndicatorPosition: "left",
                tabIndicatorHideWhenSingleTab: false,
                tabIndicatorPlaceWithinColumn: false,
                tabIndicatorGapsBetweenTabs: 0,
                resizeNeighborColumn: true,
                reMaximize: true,
                tileMaximized: false,
                tileFullScreen: false,
                hideTitlebars: false,
                skipSwitcher: false,
                tiledKeepBelow: conf.tiledWindowsBelow,
                maximizedKeepAbove: false,
                untileOnDrag: conf.windowDragPolicy === DragPolicy.Never,
            },
        };
        return this.profileCache;
    }

    private defaultColumnWidth(): number {
        const gap = config().tileGap;
        const area = this.kiriDesktop.tilingArea.width;
        return Math.max(
            1,
            Math.floor((area + gap) * this.settings.columnWidth - gap),
        );
    }

    // kiri floats multi-desktop and multi-activity windows
    private canTileHere(kwinWindow: KwinWindow): boolean {
        return (
            !kwinWindow.onAllDesktops &&
            kwinWindow.desktops.length === 1 &&
            kwinWindow.activities.length === 1
        );
    }

    private transientParent(kwinWindow: KwinWindow): ClientWrapper | null {
        const parent = kwinWindow.transientFor;
        if (parent === null) {
            return null;
        }
        return this.windowMap.get(parent)?.client ?? null;
    }

    changeTilingEngine(
        engineType?: TilingEngineType,
        engineSettings?: object,
    ): void {
        if (
            engineType !== undefined &&
            engineType !== TilingEngineType.Scrolling
        ) {
            console().error(
                "scrolling driver cannot swap engine kind in place",
            );
            return;
        }
        if (engineSettings !== undefined) {
            this.settings = parseSettings(engineSettings);
            this.settingsOverridden = true;
            this.profileCache = null;
            this.kiriDesktop.arrange();
        }
    }

    resetTilingEngine(_defaultEngine?: TilingEngineType): void {
        this.settings = parseSettings(config().scrollingSettings);
        this.settingsOverridden = false;
        this.profileCache = null;
        this.kiriDesktop.arrange();
    }

    getEngineType(): TilingEngineType {
        return TilingEngineType.Scrolling;
    }

    getEngineSettings(): object {
        // no object spread: qmlcachegen's parser rejects it
        const s = this.settings;
        return {
            columnWidth: s.columnWidth,
            scroller: s.scroller,
            centerWhenFits: s.centerWhenFits,
            alwaysCenterSingleColumn: s.alwaysCenterSingleColumn,
            maximizeSingleColumn: s.maximizeSingleColumn,
            presetWidths: s.presetWidths,
            columnWidthStep: s.columnWidthStep,
            windowHeightStep: s.windowHeightStep,
            manualScrollStep: s.manualScrollStep,
        };
    }

    hasWindow(kwinWindow: KwinWindow): boolean {
        return this.windowMap.has(kwinWindow);
    }

    hasTile(_kwinTile: KwinTile): boolean {
        return false;
    }

    isWindowTiled(kwinWindow: KwinWindow): boolean | undefined {
        if (!this.windowMap.has(kwinWindow)) {
            return undefined;
        }
        return !this.untiledWindows.has(kwinWindow);
    }

    buildLayout(rootTile: KwinTile, display: Display): void {
        if (!this.clearedRootTile) {
            this.clearedRootTile = true;
            // stale native tiles from a previous engine must not grab windows
            for (const child of [...rootTile.tiles]) {
                child.remove();
            }
        }
        for (const [kwinWindow, state] of this.windowMap) {
            if (
                !ctrl().windowExists(kwinWindow) ||
                !(
                    kwinWindow.desktops.includes(display.desktop) ||
                    kwinWindow.onAllDesktops
                ) ||
                !kwinWindow.activities.includes(display.activity) ||
                kwinWindow.output !== display.output
            ) {
                console().warn("invalid window in windowMap");
                this.removeWindow(kwinWindow);
                continue;
            }
            if (state.tiled !== null && !this.canTileHere(kwinWindow)) {
                this.untileWindow(kwinWindow);
            }
        }
        this.kiriDesktop.arrange();
    }

    addWindow(
        kwinWindow: KwinWindow,
        _tile?: KwinTile,
        _direction?: Direction,
    ): void {
        if (this.windowMap.has(kwinWindow)) {
            console().warn(
                "initializeWindow error - window already exists in map",
            );
            return;
        }
        if (!this.canTileHere(kwinWindow)) {
            this.addWindowUntiled(kwinWindow);
            return;
        }
        const width = this.defaultColumnWidth();
        const client = new ClientWrapper(
            asKiriClient(kwinWindow),
            (c) => {
                c.preferredWidth = width;
                return new ClientState.Tiled(
                    this.kiriWorld,
                    c,
                    this.kiriDesktop.grid,
                );
            },
            this.transientParent(kwinWindow),
            null,
        );
        const tiled = client.stateManager.getState() as ClientState.Tiled;
        this.windowMap.set(kwinWindow, { client: client, tiled: tiled });
        if (this.savedActiveWindow === kwinWindow) {
            tiled.window.onFocused();
        }
    }

    addWindowUntiled(kwinWindow: KwinWindow): void {
        if (this.windowMap.has(kwinWindow)) {
            console().warn(
                "initializeWindow error - window already exists in map",
            );
            return;
        }
        const client = new ClientWrapper(
            asKiriClient(kwinWindow),
            (c) =>
                new ClientState.Floating(
                    this.kiriWorld,
                    c,
                    { floatingKeepAbove: false },
                    false,
                ),
            this.transientParent(kwinWindow),
            null,
        );
        this.windowMap.set(kwinWindow, { client: client, tiled: null });
        this.untiledWindows.add(kwinWindow);
    }

    tileWindow(kwinWindow: KwinWindow): void {
        const state = this.windowMap.get(kwinWindow);
        if (state === undefined) {
            console().warn("tileWindow error - window not found in map");
            return;
        }
        if (state.tiled !== null || !this.canTileHere(kwinWindow)) {
            return;
        }
        const client = state.client;
        client.stateManager.setState(
            () =>
                new ClientState.Tiled(
                    this.kiriWorld,
                    client,
                    this.kiriDesktop.grid,
                ),
            FocusPassing.Type.None,
        );
        state.tiled = client.stateManager.getState() as ClientState.Tiled;
        this.untiledWindows.delete(kwinWindow);
        if (this.savedActiveWindow === kwinWindow) {
            state.tiled.window.onFocused();
        }
    }

    untileWindow(kwinWindow: KwinWindow): void {
        const state = this.windowMap.get(kwinWindow);
        if (state === undefined) {
            console().warn("untileWindow error - window not found in map");
            return;
        }
        if (state.tiled === null) {
            return;
        }
        const client = state.client;
        // Tiled.destroy runs restoreClientAfterTiling for sane float geometry
        client.stateManager.setState(
            () =>
                new ClientState.Floating(
                    this.kiriWorld,
                    client,
                    { floatingKeepAbove: false },
                    false,
                ),
            FocusPassing.Type.None,
        );
        state.tiled = null;
        this.untiledWindows.add(kwinWindow);
    }

    placeWindow(
        kwinWindow: KwinWindow,
        _kwinTile: KwinTile,
        _direction?: Direction,
    ): void {
        // no native tiles here; hasTile() makes the controller fall through
        if (this.windowMap.has(kwinWindow)) {
            this.tileWindow(kwinWindow);
        } else {
            this.addWindow(kwinWindow);
        }
    }

    windowActivated(kwinWindow: KwinWindow): boolean {
        this.savedActiveWindow = kwinWindow;
        const state = this.windowMap.get(kwinWindow);
        if (state === undefined) {
            return false;
        }
        this.passer.clearIfDifferent(state.client.kwinClient);
        if (state.tiled === null) {
            return false;
        }
        state.tiled.window.onFocused();
        return true;
    }

    removeWindow(kwinWindow: KwinWindow): void {
        const state = this.windowMap.get(kwinWindow);
        if (state === undefined) {
            console().warn(
                "Window",
                kwinWindow?.resourceClass,
                "not registered in windowMap",
            );
            return;
        }
        const active = ctrl().activeWindow();
        const passFocus =
            state.tiled !== null &&
            (active === null ||
                (active === kwinWindow && !ctrl().windowExists(kwinWindow)))
                ? FocusPassing.Type.Immediate
                : FocusPassing.Type.None;
        Grid.closingWindow = true;
        try {
            state.client.destroy(passFocus);
        } finally {
            Grid.closingWindow = false;
        }
        this.windowMap.delete(kwinWindow);
        this.untiledWindows.delete(kwinWindow);
    }

    rememberWindowSize(_kwinWindow: KwinWindow): void {
        // adoptFrameWidth in the vendored Window covers this
    }

    updateTiles(): void {}

    stripNeighbor(kwinWindow: KwinWindow, forward: boolean): KwinWindow | null {
        return this.neighborInDirection(
            kwinWindow,
            forward ? Edge.RightEdge : Edge.LeftEdge,
        );
    }

    private tiledKiriWindow(kwinWindow: KwinWindow): KiriWindow | null {
        return this.windowMap.get(kwinWindow)?.tiled?.window ?? null;
    }

    // column order, not geometry, so offscreen columns are reachable
    neighborInDirection(kwinWindow: KwinWindow, edge: Edge): KwinWindow | null {
        const window = this.tiledKiriWindow(kwinWindow);
        if (window === null) {
            return null;
        }
        const column = window.column;
        let neighbor: KiriWindow | null;
        switch (edge) {
            case Edge.LeftEdge:
            case Edge.RightEdge: {
                const target =
                    edge === Edge.RightEdge
                        ? column.grid.getRightColumn(column)
                        : column.grid.getLeftColumn(column);
                neighbor = target === null ? null : target.getWindowToFocus();
                break;
            }
            case Edge.TopEdge:
                neighbor = column.getAboveWindow(window);
                break;
            case Edge.BottomEdge:
                neighbor = column.getBelowWindow(window);
                break;
            default:
                return null;
        }
        return neighbor === null
            ? null
            : asKwinWindow(neighbor.client.kwinClient);
    }

    lastFocusedTiledWindow(): KwinWindow | null {
        const grid = this.kiriDesktop.grid;
        const window =
            grid.getLastFocusedWindow() ??
            grid.getFirstColumn()?.getWindowToFocus() ??
            null;
        return window === null ? null : asKwinWindow(window.client.kwinClient);
    }

    moveColumn(kwinWindow: KwinWindow, right: boolean): void {
        const window = this.tiledKiriWindow(kwinWindow);
        if (window === null) {
            return;
        }
        const column = window.column;
        if (right) {
            column.grid.moveColumnRight(column);
        } else {
            column.grid.moveColumnLeft(column);
        }
        this.kiriDesktop.arrange();
    }

    consumeOrExpel(kwinWindow: KwinWindow): void {
        const window = this.tiledKiriWindow(kwinWindow);
        if (window === null) {
            return;
        }
        window.column.grid.consumeOrExpel(window, true);
        this.kiriDesktop.arrange();
    }

    cyclePresetWidths(kwinWindow: KwinWindow): void {
        const window = this.tiledKiriWindow(kwinWindow);
        if (window === null) {
            return;
        }
        this.presetWidths.cycle(window.column, true);
        this.kiriDesktop.arrange();
    }

    arrangeNow(): void {
        this.kiriDesktop.arrange();
    }
}

let hostNesting = 0;
let dragPending: { client: ClientWrapper; start: () => void } | null = null;

function hostRun(f: () => void): void {
    hostNesting++;
    try {
        f();
    } finally {
        hostNesting--;
    }
    if (hostNesting === 0) {
        ctrl().forEachScrollingDriver((driver) => driver.arrangeNow());
    }
}

function floatScrollingWindow(kwinWindow: KwinWindow): void {
    const handler = ctrl().getWindowHandler(kwinWindow);
    if (handler !== undefined) {
        handler.wantsTiled = false;
    }
    ctrl().scrollingDriverFor(kwinWindow)?.untileWindow(kwinWindow);
    // queueEvent silently drops while the controller processes; force it
    ctrl().queueEvent({ t: "untileWindow", window: kwinWindow }, true);
}

// niri's double resize-click: an edge toggles the full column width, top or
// bottom resets the window height
function resizeEdgeDoubleClick(
    window: KiriWindow,
    horizontal: boolean,
    vertical: boolean,
): void {
    const column = window.column;
    const desktop = column.grid.desktop;
    if (horizontal) {
        const fullWidth = Math.min(
            Math.max(desktop.tilingArea.width, column.getMinWidth()),
            column.getMaxWidth(),
        );
        if (Math.abs(column.getWidth() - fullWidth) < 1) {
            let target = column.widthBeforeMaximize;
            if (
                target === undefined &&
                window.client.preferredWidth !== fullWidth
            ) {
                target = window.client.preferredWidth;
            }
            if (target === undefined) {
                target = Math.floor(
                    (desktop.tilingArea.width - config().tileGap) / 2,
                );
            }
            column.widthBeforeMaximize = undefined;
            column.setWidth(target, true, false, true);
        } else {
            column.widthBeforeMaximize = column.getWidth();
            column.setWidth(fullWidth, true);
        }
    }
    if (vertical) {
        column.resetWindowHeight(window);
    }
}

export function createKiriHost(): KiriHost {
    return {
        dragStartDistance: dragStartDistance,
        run: hostRun,
        scheduleArrange: () => ctrl().scheduleScrollingRebuild(),
        floatWindow: (client) =>
            hostRun(() =>
                floatScrollingWindow(asKwinWindow(client.kwinClient)),
            ),
        pinClient: (kwinClient) =>
            hostRun(() => floatScrollingWindow(asKwinWindow(kwinClient))),
        setDragPending: (client, start) => {
            dragPending =
                start === null ? null : { client: client, start: start };
        },
        floatForDrag: (client) =>
            hostRun(() =>
                floatScrollingWindow(asKwinWindow(client.kwinClient)),
            ),
        resizeEdgeDoubleClick: (window, horizontal, vertical) =>
            hostRun(() => resizeEdgeDoubleClick(window, horizontal, vertical)),
        tiledOnlyWhileFullScreen: () => false,
    };
}
