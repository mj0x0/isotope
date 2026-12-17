// GPL-3.0. Vendored from the kiri checkout pinned at commit
// 6cec2ee3b915957e2a61625a7efac9fbcd87a534 (kiri is GPL-3.0, like this repo;
// see license.txt): src/tests/utils/mocks/* plus the helpers they use from
// src/tests/utils/{global,random}.ts, concatenated into one module and
// adapted to run without kiri's World: seeded rng instead of Math.random,
// no kglobalaccel/compiled-effect hooks, and the extra members Polonium's
// controller reads (rootTile, activityAdded/Removed, outputChanged,
// onAllDesktops, specialWindow, x11DesktopNumber).

import { LayoutDirection } from "kwin-api";
import { ClientAreaOption, MaximizedMode } from "../kiri/core";
import type {
    KwinClient,
    KwinDesktop,
    Output,
    QmlPoint,
    QmlRect,
    QmlSize,
} from "../kiri/core";

export interface MockDesktop extends KwinDesktop {
    x11DesktopNumber: number;
}

export let runLog: string[] = [];

export function resetRunLog(): void {
    runLog = [];
}

let rngState = 1;

export function seedRandom(seed: number): void {
    rngState = seed >>> 0 || 1;
}

// mulberry32; kiri uses Math.random, seeded here so failures replay
function random(): number {
    rngState = (rngState + 0x6d2b79f5) >>> 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function runMaybe(f: () => void): void {
    if (random() < 0.5) {
        f();
    }
}

export function runOneOf<T>(...fs: (() => T)[]): T {
    const index = randomInt(fs.length);
    runLog.push(`${getStackFrame(1)} - Chose ${index}`);
    return fs[index]();
}

export function runReorder(...fs: (() => void)[]): void {
    const fis = fs.map((f, index) => ({ f: f, index: index }));
    shuffle(fis);

    const indexes = fis.map((fi) => fi.index);
    runLog.push(`${getStackFrame(1)} - Order ${indexes}`);

    for (const fi of fis) {
        fi.f();
    }
}

export function randomJitter(): number {
    if (random() < 0.25) {
        return (random() - 0.5) * 0.5;
    } else {
        return 0;
    }
}

export function randomInt(n: number): number {
    return Math.floor(random() * n);
}

export function randomItem<T>(items: T[]): T {
    if (items.length === 0) {
        throw new Error("randomItem on an empty array");
    }
    return items[randomInt(items.length)];
}

function shuffle(items: unknown[]): void {
    for (let n = items.length; n > 1; n--) {
        const i = n - 1;
        const j = randomInt(n);
        [items[i], items[j]] = [items[j], items[i]];
    }
}

function getStackFrame(index: number): string {
    const stack = new Error().stack;
    if (stack === undefined) {
        return "?";
    }
    const line = stack.split("\n")[index + 2];
    return line === undefined ? "?" : line.trim();
}

export function rectRight(rect: QmlRect): number {
    return rect.x + rect.width;
}

export function rectBottom(rect: QmlRect): number {
    return rect.y + rect.height;
}

export function rectEquals(a: QmlRect, b: QmlRect): boolean {
    return (
        a.x === b.x &&
        a.y === b.y &&
        a.width === b.width &&
        a.height === b.height
    );
}

export function pointEquals(a: QmlPoint, b: QmlPoint): boolean {
    return a.x === b.x && a.y === b.y;
}

export function rectContainsPoint(rect: QmlRect, point: QmlPoint): boolean {
    return (
        point.x >= rect.x &&
        point.x <= rectRight(rect) &&
        point.y >= rect.y &&
        point.y <= rectBottom(rect)
    );
}

// the compiled effect's parked positions; no effects here, stays empty
const parkedPositions = new Map<string, [number, number]>();

export let screen: MockQmlRect;

export function initMockScreen(width = 800, height = 600): void {
    screen = new MockQmlRect(0, 0, width, height);
    parkedPositions.clear();
    MockQmlTimer.deferred = false;
    MockQmlTimer.deferIntervals.clear();
    MockQmlTimer.clearPending();
}

export let Workspace: MockWorkspace;

export function setWorkspace(workspace: MockWorkspace): void {
    Workspace = workspace;
}

export function activateRandomWindowOnDesktop(desktop: KwinDesktop): void {
    const windows = Workspace.windows.filter((w) =>
        w.desktops.includes(desktop),
    );
    if (windows.length > 0) {
        Workspace.activeWindow = randomItem(windows);
    }
}

export class MockQSignal<T extends unknown[]> {
    public readonly __brand = "QSignal";

    private readonly handlers = new Set<(...args: [...T]) => void>();

    public connect(handler: (...args: [...T]) => void): void {
        this.handlers.add(handler);
    }

    public disconnect(handler: (...args: [...T]) => void): void {
        this.handlers.delete(handler);
    }

    public fire(...args: [...T]): void {
        // like Qt: a handler connected while the signal is emitted is not called by this emission
        for (const handler of [...this.handlers]) {
            if (this.handlers.has(handler)) {
                handler(...args);
            }
        }
    }
}

export class MockQmlPoint {
    public readonly __brand = "QmlPoint";

    constructor(
        public x: number,
        public y: number,
    ) {}

    public clone(): MockQmlPoint {
        return new MockQmlPoint(this.x, this.y);
    }
}

export class MockQmlSize {
    public readonly __brand = "QmlSize";

    constructor(
        public width: number,
        public height: number,
    ) {}
}

export class MockQmlRect {
    public readonly __brand = "QmlRect";

    constructor(
        private _x: number,
        private _y: number,
        private _width: number,
        private _height: number,
        private readonly onChanged: (oldRect: MockQmlRect) => void = () => {},
    ) {}

    public get x(): number {
        return this._x;
    }

    public set x(x: number) {
        const oldRect = this.clone();
        this._x = x;
        this.onChanged(oldRect);
    }

    public get y(): number {
        return this._y;
    }

    public set y(y: number) {
        const oldRect = this.clone();
        this._y = y;
        this.onChanged(oldRect);
    }

    public get width(): number {
        return this._width;
    }

    public set width(width: number) {
        const oldRect = this.clone();
        this._width = width;
        this.onChanged(oldRect);
    }

    public get height(): number {
        return this._height;
    }

    public set height(height: number) {
        const oldRect = this.clone();
        this._height = height;
        this.onChanged(oldRect);
    }

    public set(target: QmlRect): void {
        const oldRect = this.clone();
        this._x = target.x;
        this._y = target.y;
        this._width = target.width;
        this._height = target.height;
        this.onChanged(oldRect);
    }

    public clone(): MockQmlRect {
        return new MockQmlRect(this._x, this._y, this._width, this._height);
    }

    public toString(): string {
        return `(${this.x} ${this.y} ${this.width} ${this.height})`;
    }
}

export class MockQmlTimer {
    public readonly __brand = "QmlObject";

    public interval = 0;
    public readonly triggered = new MockQSignal<[]>();

    // tests can hold timers back (to look at the state before they fire) and fire them later with `flush`
    public static deferred = false;
    public static readonly deferIntervals = new Set<number>();
    private static pending = new Set<MockQmlTimer>();

    public static flush(): void {
        const timers = [...MockQmlTimer.pending];
        MockQmlTimer.pending.clear();
        for (const timer of timers) {
            timer.triggered.fire();
        }
    }

    public static clearPending(): void {
        MockQmlTimer.pending.clear();
    }

    public repeat = false;

    public start(): void {}

    public stop(): void {
        MockQmlTimer.pending.delete(this);
    }

    public restart(): void {
        if (
            MockQmlTimer.deferred ||
            MockQmlTimer.deferIntervals.has(this.interval)
        ) {
            MockQmlTimer.pending.add(this);
            return;
        }
        // no need to wait in tests, just fire immediately
        this.triggered.fire();
    }

    public destroy(): void {
        MockQmlTimer.pending.delete(this);
    }
}

export class MockQt {
    public readonly __brand = "Qt";

    public point(x: number, y: number): MockQmlPoint {
        return new MockQmlPoint(x, y);
    }

    public rect(
        x: number,
        y: number,
        width: number,
        height: number,
    ): MockQmlRect {
        return new MockQmlRect(x, y, width, height);
    }

    public size(width: number, height: number): MockQmlSize {
        return new MockQmlSize(width, height);
    }

    public createQmlObject(qml: string, _parent: unknown): unknown {
        if (qml.includes("Timer")) {
            return new MockQmlTimer();
        } else {
            throw new Error("Unexpected qml string: " + qml);
        }
    }
}

// the root tile of a (output, desktop) pair and its children. split and the
// relativeGeometry setter are store-the-rect versions of KWin's edge-moving
// ones: buildLayout's final reverse sizing pass makes the result exact anyway
export class MockRootTile {
    public readonly __brand = "Tile";
    public readonly tiles: MockRootTile[] = [];
    public readonly windows: MockKwinClient[] = [];
    public parent: MockRootTile | null;
    public padding = 0;
    public layoutDirection = LayoutDirection.Floating;
    public relativeGeometry: MockQmlRect;
    public readonly relativeGeometryChanged = new MockQSignal<[]>();
    public readonly childTilesChanged = new MockQSignal<[]>();

    constructor(
        parent: MockRootTile | null = null,
        relativeGeometry: MockQmlRect = new MockQmlRect(0, 0, 1, 1),
        public readonly outputName: string | null = null,
    ) {
        this.parent = parent;
        this.relativeGeometry = relativeGeometry;
    }

    private outputRect(): MockQmlRect {
        let root: MockRootTile = this;
        while (root.parent !== null) {
            root = root.parent;
        }
        if (root.outputName !== null) {
            return Workspace.outputRects.get(root.outputName) ?? screen;
        }
        return screen;
    }

    public get absoluteGeometry(): MockQmlRect {
        const rel = this.relativeGeometry;
        const area = this.outputRect();
        return new MockQmlRect(
            area.x + rel.x * area.width,
            area.y + rel.y * area.height,
            rel.width * area.width,
            rel.height * area.height,
        );
    }

    // like KWin: a leaf whose parent flows the same way halves and gains a
    // sibling; any other tile gains two children covering it
    public split(direction: LayoutDirection): void {
        const geo = this.relativeGeometry.clone();
        const horizontal = direction === LayoutDirection.Horizontal;
        const first = new MockQmlRect(
            geo.x,
            geo.y,
            horizontal ? geo.width / 2 : geo.width,
            horizontal ? geo.height : geo.height / 2,
        );
        const second = new MockQmlRect(
            horizontal ? geo.x + geo.width / 2 : geo.x,
            horizontal ? geo.y : geo.y + geo.height / 2,
            first.width,
            first.height,
        );
        if (this.parent !== null && this.parent.layoutDirection === direction) {
            this.relativeGeometry = first;
            const sibling = new MockRootTile(this.parent, second);
            this.parent.tiles.splice(
                this.parent.tiles.indexOf(this) + 1,
                0,
                sibling,
            );
        } else {
            this.layoutDirection = direction;
            this.tiles.push(
                new MockRootTile(this, first),
                new MockRootTile(this, second),
            );
        }
    }

    public manage(window: MockKwinClient): void {
        window.tile = this;
    }

    public unmanage(window: MockKwinClient): void {
        if (window.tile === this) {
            window.tile = null;
        }
    }

    public pick(_point: QmlPoint): MockRootTile | null {
        return null;
    }

    public remove(): void {
        if (this.parent === null) {
            return;
        }
        const index = this.parent.tiles.indexOf(this);
        if (index >= 0) {
            this.parent.tiles.splice(index, 1);
        }
    }
}

function fixedByRefusal(asked: MockQmlRect, old: MockQmlRect): boolean {
    return (
        Math.round(asked.width) === Math.round(old.width) &&
        Math.round(asked.height) === Math.round(old.height)
    );
}

export class MockKwinClient {
    public readonly __brand = "KwinClient";

    private static readonly borderThickness = 10;

    public readonly internalId = `{${random().toString(16).slice(2)}}`;
    public caption = "App";
    public minSize: Readonly<QmlSize> = new MockQmlSize(
        randomJitter(),
        randomJitter(),
    );
    public maxSize: Readonly<QmlSize> = new MockQmlSize(9999, 9999);
    public readonly transient: boolean;
    public move = false;
    public resize = false;
    public fullScreenable = true;
    private _maximizable = true;

    // like KWin: a full-screen window cannot be maximized
    public get maximizable(): boolean {
        return this._maximizable && !this._fullScreen;
    }

    public set maximizable(maximizable: boolean) {
        this._maximizable = maximizable;
    }

    private readonly firstOutput: Output = Workspace.activeScreen;

    // like KWin: the output that has the center of the frame (with several outputs)
    public get output(): Output {
        if (Workspace.outputRects.size === 0) {
            return this.firstOutput;
        }
        return Workspace.outputAt(
            this._frameGeometry.x + this._frameGeometry.width / 2,
            this._frameGeometry.y + this._frameGeometry.height / 2,
        );
    }

    public resourceClass = "app";
    public resourceName = "app";
    public dock = false;
    public normalWindow = true;
    public desktopWindow = false;
    public hidden = false;
    public managed = true;
    public popupWindow = false;
    public appletPopup = false;
    public notification = false;
    public criticalNotification = false;
    public onScreenDisplay = false;
    public dialog = false;
    public modal = false;
    public specialWindow = false;
    public pid = 1;
    // like KWin's X11 modal dialogs: activating this window activates that one instead
    public modalDialog: MockKwinClient | null = null;
    public x11 = true;

    private _maximizedVertically = false;
    private _maximizedHorizontally = false;
    private _fullScreen = false;
    public activities: string[] = [];
    public skipSwitcher = false;
    public skipTaskbar = false;
    public wantsInput = true;
    private _keepAbove = false;
    private _keepBelow = false;
    public readonly keepAboveChanged = new MockQSignal<[]>();

    // like KWin::Window::setKeepAbove/setKeepBelow: the two exclude each other
    public get keepAbove(): boolean {
        return this._keepAbove;
    }

    public set keepAbove(keepAbove: boolean) {
        if (keepAbove === this._keepAbove) {
            return;
        }
        this._keepAbove = keepAbove;
        if (keepAbove) {
            this._keepBelow = false;
        }
        this.keepAboveChanged.fire();
    }

    public get keepBelow(): boolean {
        return this._keepBelow;
    }

    public set keepBelow(keepBelow: boolean) {
        if (keepBelow === this._keepBelow) {
            return;
        }
        this._keepBelow = keepBelow;
        if (keepBelow && this._keepAbove) {
            this._keepAbove = false;
            this.keepAboveChanged.fire();
        }
    }

    private _minimized = false;
    private _desktops: KwinDesktop[] = [];
    private _tile: MockRootTile | null = null;
    public opacity = 1.0;

    public readonly fullScreenChanged = new MockQSignal<[]>();
    public readonly demandsAttentionChanged = new MockQSignal<[]>();
    private _demandsAttention = false;

    public get demandsAttention(): boolean {
        return this._demandsAttention;
    }

    public set demandsAttention(value: boolean) {
        this._demandsAttention = value;
        this.demandsAttentionChanged.fire();
    }

    public readonly desktopsChanged = new MockQSignal<[]>();
    public readonly activitiesChanged = new MockQSignal<[]>();
    public readonly outputChanged = new MockQSignal<[]>();
    public readonly minimizedChanged = new MockQSignal<[]>();
    public readonly maximizedAboutToChange = new MockQSignal<[MaximizedMode]>();
    public readonly captionChanged = new MockQSignal<[]>();
    public readonly windowClassChanged = new MockQSignal<[]>();
    public readonly tileChanged = new MockQSignal<[]>();
    public readonly interactiveMoveResizeStarted = new MockQSignal<[]>();
    public readonly interactiveMoveResizeStepped = new MockQSignal<
        [geometry: QmlRect]
    >();
    public readonly interactiveMoveResizeFinished = new MockQSignal<[]>();
    public readonly frameGeometryChanged = new MockQSignal<
        [oldGeometry: QmlRect]
    >();

    private windowedFrameGeometry: MockQmlRect;
    private windowed = true;
    private hasBorder = true;
    private _noBorder = false;

    constructor(
        private _frameGeometry: MockQmlRect = new MockQmlRect(10, 10, 100, 200),
        public readonly transientFor: MockKwinClient | null = null,
    ) {
        this.windowedFrameGeometry = _frameGeometry.clone();
        this.transient = transientFor !== null;
        this._desktops = [Workspace.currentDesktopForScreen(this.output)];
        this.activities = [Workspace.currentActivity];
    }

    public get maximizedVertically(): boolean {
        return this._maximizedVertically;
    }

    public get maximizedHorizontally(): boolean {
        return this._maximizedHorizontally;
    }

    public setMaximize(vertically: boolean, horizontally: boolean): void {
        if (this._fullScreen) {
            return; // like KWin: a full-screen window is not resizable, the request is ignored
        }
        this.windowed = !(vertically || horizontally);

        if (
            vertically === this._maximizedVertically &&
            horizontally === this._maximizedHorizontally
        ) {
            return;
        }
        this._maximizedVertically = vertically;
        this._maximizedHorizontally = horizontally;

        this.maximizedAboutToChange.fire(
            vertically
                ? horizontally
                    ? MaximizedMode.Maximized
                    : MaximizedMode.Vertically
                : horizontally
                  ? MaximizedMode.Horizontally
                  : MaximizedMode.Unmaximized,
        );

        this.frameGeometry = this.restoredFrameGeometry();
    }

    // where the window goes when it is not full-screen: maximized as far as it is, else where it was
    private restoredFrameGeometry(): MockQmlRect {
        // KWin itself maximizes against a live desktop, even while it is still removing the current one
        const current = Workspace.currentDesktopForScreen(this.output);
        const area = Workspace.clientArea(
            ClientAreaOption.MaximizeArea,
            this.output,
            Workspace.desktops.includes(current as MockDesktop)
                ? current
                : Workspace.desktops[0],
        );
        const horizontally = this._maximizedHorizontally;
        const vertically = this._maximizedVertically;
        return new MockQmlRect(
            horizontally ? area.x : this.windowedFrameGeometry.x,
            vertically ? area.y : this.windowedFrameGeometry.y,
            horizontally ? area.width : this.windowedFrameGeometry.width,
            vertically ? area.height : this.windowedFrameGeometry.height,
        );
    }

    public get noBorder(): boolean {
        return this._noBorder;
    }

    // like KWin: the request is ignored while the window is full-screen
    public set noBorder(noBorder: boolean) {
        if (!this._fullScreen) {
            this._noBorder = noBorder;
        }
    }

    private get outputRect(): MockQmlRect {
        return Workspace.getOutputRect(this.output);
    }

    public get clientGeometry(): MockQmlRect {
        if (this.hasBorder && this._noBorder) {
            return this.frameGeometry;
        } else if (this.hasBorder) {
            return new MockQmlRect(
                this.frameGeometry.x + MockKwinClient.borderThickness,
                this.frameGeometry.y + MockKwinClient.borderThickness,
                this.frameGeometry.width - 2 * MockKwinClient.borderThickness,
                this.frameGeometry.height - 2 * MockKwinClient.borderThickness,
            );
        } else {
            return runOneOf(
                () => this.frameGeometry,
                () =>
                    new MockQmlRect(
                        this.frameGeometry.x - 20,
                        this.frameGeometry.y - 20,
                        this.frameGeometry.width + 40,
                        this.frameGeometry.height + 40,
                    ), // some full-screen windows managing their own decorations can be bigger than the screen
            );
        }
    }

    public get moveable(): boolean {
        return !this._fullScreen;
    }

    public fixedSize = false; // like a game window whose min and max size are the same

    public get resizeable(): boolean {
        return !this._fullScreen && !this.fixedSize;
    }

    public frameFirst = false; // the frame changes before the full-screen flag does

    public get fullScreen(): boolean {
        return this._fullScreen;
    }

    public set fullScreen(fullScreen: boolean) {
        const oldFullScreen = this._fullScreen;
        if (fullScreen === oldFullScreen) {
            return; // like KWin: nothing changes, the window keeps its frame
        }
        this.hasBorder = !fullScreen;
        const outputRect = this.outputRect;
        const targetFrameGeometry = fullScreen
            ? outputRect
            : this.restoredFrameGeometry();
        if (fullScreen) {
            // KWin remembers the windowed geometry before entering full-screen mode
            this.windowed = false;
        }

        // on Wayland the flag can come before the frame of the new size; `frameFirst` flips that
        const run = this.frameFirst
            ? (...fs: (() => void)[]) => {
                  fs[2]();
                  fs[0]();
              }
            : fullScreen && this._noBorder
              ? (...fs: (() => void)[]) => fs.forEach((f) => f())
              : runReorder;
        run(
            () => {
                this._fullScreen = fullScreen;
                if (fullScreen !== oldFullScreen) {
                    this.fullScreenChanged.fire();
                }
            },
            () => {
                if (oldFullScreen && !fullScreen) {
                    // leaving full-screen, KWin sometimes adds the frame before the final geometry
                    if (
                        !rectEquals(this.frameGeometry, outputRect) ||
                        this._maximizedHorizontally ||
                        this._maximizedVertically
                    ) {
                        return; // already has windowed frame geometry
                    }
                    runOneOf(
                        () => {
                            this.setFrameByKwin(
                                new MockQmlRect(
                                    0,
                                    0,
                                    outputRect.width +
                                        2 * MockKwinClient.borderThickness,
                                    outputRect.height +
                                        2 * MockKwinClient.borderThickness,
                                ),
                            );
                        },
                        () => {
                            this.setFrameByKwin(
                                new MockQmlRect(
                                    -MockKwinClient.borderThickness,
                                    -MockKwinClient.borderThickness,
                                    outputRect.width +
                                        2 * MockKwinClient.borderThickness,
                                    outputRect.height +
                                        2 * MockKwinClient.borderThickness,
                                ),
                            );
                        },
                        () => {},
                    );
                }
            },
            () => {
                this.windowed =
                    !fullScreen &&
                    !this._maximizedVertically &&
                    !this._maximizedHorizontally;
                this.setFrameByKwin(
                    fullScreen
                        ? targetFrameGeometry
                        : this.restoredFrameGeometry(),
                );
            },
        );
    }

    // for assertions: where the window is seen
    public getActualFrameGeometry(): MockQmlRect {
        const painted = parkedPositions.get(String(this.internalId));
        if (painted !== undefined) {
            return new MockQmlRect(
                painted[0],
                painted[1],
                this._frameGeometry.width,
                this._frameGeometry.height,
            );
        }
        return this._frameGeometry;
    }

    // where KWin and the client think the window is
    public getRealFrameGeometry(): MockQmlRect {
        return this._frameGeometry;
    }

    // a slow client: a new size only takes effect when it commits it
    public slowClient = false;
    public requestedGeometries: MockQmlRect[] = [];

    public commitRequestedGeometry(): void {
        const requested = this.requestedGeometries.pop();
        this.requestedGeometries = [];
        if (requested !== undefined) {
            this.committing = true;
            this.frameGeometry = requested;
        }
    }

    private committing = false;

    // like Chromium: a new size is committed in two steps, position at the old size first
    public twoStep = false;
    // like a fixed-size window that is moved but keeps its size
    public refusesSize = false;

    // a client that commits a height other than the asked one (a terminal snapping to cells)
    public heightStep: number | null = null;
    // like KWin, which keeps 100 px of a window on the screen whenever it commits an answer
    public keepsVisible = false;

    // every geometry the script assigned (KWin's own changes are not in it)
    public assignedGeometries: MockQmlRect[] = [];
    private kwinChange = false;

    public get frameGeometry(): MockQmlRect {
        return new MockQmlRect(
            this._frameGeometry.x + randomJitter(),
            this._frameGeometry.y + randomJitter(),
            this._frameGeometry.width + randomJitter(),
            this._frameGeometry.height + randomJitter(),
            // a slow client's change waits for its commit
            this.slowClient
                ? () => {}
                : this.frameGeometryChanged.fire.bind(
                      this.frameGeometryChanged,
                  ),
        );
    }

    public set frameGeometry(frameGeometry: MockQmlRect) {
        const byKwin = this.kwinChange;
        this.kwinChange = false; // what the change makes the script assign is the script's
        if (!byKwin && !this.committing) {
            this.assignedGeometries.push(
                new MockQmlRect(
                    frameGeometry.x,
                    frameGeometry.y,
                    frameGeometry.width,
                    frameGeometry.height,
                ),
            );
        }
        const commit = this.committing;
        this.committing = false;
        if (
            this.slowClient &&
            !commit &&
            (Math.round(frameGeometry.width) !==
                Math.round(this._frameGeometry.width) ||
                Math.round(frameGeometry.height) !==
                    Math.round(this._frameGeometry.height))
        ) {
            const last =
                this.requestedGeometries[this.requestedGeometries.length - 1];
            if (last === undefined || !rectEquals(last, frameGeometry)) {
                this.requestedGeometries.push(
                    new MockQmlRect(
                        frameGeometry.x,
                        frameGeometry.y,
                        frameGeometry.width,
                        frameGeometry.height,
                    ),
                );
            }
            return;
        }
        if (
            this.refusesSize &&
            !byKwin &&
            !fixedByRefusal(frameGeometry, this._frameGeometry)
        ) {
            frameGeometry = new MockQmlRect(
                frameGeometry.x,
                frameGeometry.y,
                this._frameGeometry.width,
                this._frameGeometry.height,
            );
        }
        if (this.twoStep && !byKwin) {
            const old = this._frameGeometry;
            const resized =
                Math.round(frameGeometry.width) !== Math.round(old.width) ||
                Math.round(frameGeometry.height) !== Math.round(old.height);
            const moved =
                Math.round(frameGeometry.x) !== Math.round(old.x) ||
                Math.round(frameGeometry.y) !== Math.round(old.y);
            if (resized && moved) {
                this._frameGeometry = new MockQmlRect(
                    frameGeometry.x,
                    frameGeometry.y,
                    old.width,
                    old.height,
                    this.frameGeometryChanged.fire.bind(
                        this.frameGeometryChanged,
                    ),
                );
                this.frameGeometryChanged.fire(old);
            }
        }
        const oldFrameGeometry = this._frameGeometry;
        if (!byKwin && (this.heightStep !== null || this.keepsVisible)) {
            const resized =
                Math.round(frameGeometry.width) !==
                    Math.round(oldFrameGeometry.width) ||
                Math.round(frameGeometry.height) !==
                    Math.round(oldFrameGeometry.height);
            if (resized) {
                const height =
                    this.heightStep === null
                        ? frameGeometry.height
                        : Math.floor(frameGeometry.height / this.heightStep) *
                          this.heightStep;
                let x = frameGeometry.x;
                if (this.keepsVisible) {
                    x = Math.max(
                        100 - frameGeometry.width,
                        Math.min(screen.width - 100, x),
                    );
                }
                frameGeometry = new MockQmlRect(
                    x,
                    frameGeometry.y,
                    frameGeometry.width,
                    height,
                );
            }
        }
        this._frameGeometry = new MockQmlRect(
            frameGeometry.x,
            frameGeometry.y,
            frameGeometry.width,
            frameGeometry.height,
            this.frameGeometryChanged.fire.bind(this.frameGeometryChanged),
        );
        if (this.windowed) {
            this.windowedFrameGeometry = this._frameGeometry.clone();
        }
        if (!rectEquals(frameGeometry, oldFrameGeometry)) {
            this.frameGeometryChanged.fire(oldFrameGeometry);
        }
    }

    // the app resizes its own window (KWin keeps the top left corner)
    public resizeWindowTo(width: number, height: number): void {
        const frame = this._frameGeometry;
        this.setFrameByKwin(new MockQmlRect(frame.x, frame.y, width, height));
    }

    // KWin or the user moves the window without the script's doing
    public moveByApp(x: number, y: number): void {
        const frame = this._frameGeometry;
        this.setFrameByKwin(new MockQmlRect(x, y, frame.width, frame.height));
    }

    private setFrameByKwin(frameGeometry: MockQmlRect): void {
        this.kwinChange = true;
        this.frameGeometry = frameGeometry;
    }

    public get minimized(): boolean {
        return this._minimized;
    }

    public set minimized(minimized: boolean) {
        this._minimized = minimized;
        this.minimizedChanged.fire();
    }

    public get desktops(): KwinDesktop[] {
        return this._desktops;
    }

    public set desktops(desktops: KwinDesktop[]) {
        this._desktops = desktops;
        this.desktopsChanged.fire();
        if (
            Workspace.activeWindow === this &&
            desktops.length > 0 &&
            !desktops.includes(Workspace.currentDesktop)
        ) {
            Workspace.activeWindow = null;
            runMaybe(() => {
                Workspace.activeWindow = null; // fired again for some reason
            });
            if (Workspace.activeWindow === null) {
                activateRandomWindowOnDesktop(Workspace.currentDesktop);
            }
        }
    }

    public get onAllDesktops(): boolean {
        return this._desktops.length === 0;
    }

    public set onAllDesktops(onAllDesktops: boolean) {
        if (onAllDesktops === this.onAllDesktops) {
            return;
        }
        this.desktops = onAllDesktops
            ? []
            : [Workspace.currentDesktopForScreen(this.output)];
    }

    public get tile(): MockRootTile | null {
        return this._tile;
    }

    public set tile(tile: MockRootTile | null) {
        this._tile = tile;
        this.tileChanged.fire();
    }

    public closeWindow(): void {}

    public getFrameGeometryCopy(): MockQmlRect {
        return this._frameGeometry.clone();
    }

    public toString(): string {
        return `MockKwinClient("${this.caption}")`;
    }
}

export class MockWorkspace {
    public readonly __brand = "Workspace";

    public activities = ["test-activity"];
    public desktops: MockDesktop[] = [
        {
            __brand: "KwinDesktop",
            id: "desktop1",
            name: "Desktop 1",
            x11DesktopNumber: 1,
        },
        {
            __brand: "KwinDesktop",
            id: "desktop2",
            name: "Desktop 2",
            x11DesktopNumber: 2,
        },
    ];
    public currentActivity = this.activities[0];
    public activeScreen: Output = { __brand: "Output", name: "DP-1" };
    public screens: Output[] = [this.activeScreen];
    public readonly windows: MockKwinClient[] = [];
    public cursorPos = new MockQmlPoint(0, 0);

    private _currentDesktop: KwinDesktop = this.desktops[0];
    // Plasma's "switch desktops independently for each screen"
    private perScreenDesktops = false;
    private readonly outputDesktops = new Map<string, KwinDesktop>();
    private _activeWindow: MockKwinClient | null = null;

    public readonly currentDesktopChanged = new MockQSignal<
        [KwinDesktop | undefined, KwinDesktop | undefined, Output | undefined]
    >();
    public readonly windowAdded = new MockQSignal<[MockKwinClient]>();
    public readonly windowRemoved = new MockQSignal<[MockKwinClient]>();
    public readonly windowActivated = new MockQSignal<
        [MockKwinClient | null]
    >();
    public readonly cursorPosChanged = new MockQSignal<[]>();
    public readonly stackingOrder: MockKwinClient[] = [];
    public readonly screensChanged = new MockQSignal<[]>();
    public readonly activitiesChanged = new MockQSignal<[]>();
    public readonly activityAdded = new MockQSignal<[string]>();
    public readonly activityRemoved = new MockQSignal<[string]>();
    public readonly desktopsChanged = new MockQSignal<[]>();
    public readonly currentActivityChanged = new MockQSignal<[]>();
    public readonly virtualScreenSizeChanged = new MockQSignal<[]>();

    public panelLeft = 0; // width of a panel reserved on the left screen edge

    // KWin activates another window when the focused one closes; off models
    // the close landing before KWin picked one
    public autoActivateOnRemove = true;

    // where each output is, for tests with more than one; without any, every output is `screen`
    public readonly outputRects = new Map<string, MockQmlRect>();

    private readonly rootTiles = new Map<string, MockRootTile>();

    public rootTile(output: Output, desktop: KwinDesktop): MockRootTile {
        const key = `${output.name}/${String(desktop.id)}`;
        let tile = this.rootTiles.get(key);
        if (tile === undefined) {
            tile = new MockRootTile(null, undefined, output.name);
            this.rootTiles.set(key, tile);
        }
        return tile;
    }

    public get virtualScreenGeometry(): MockQmlRect {
        return screen;
    }

    // the outputs in a row or any other layout: [name, rect] each; the first one is the active screen
    public setOutputs(...outputs: [string, MockQmlRect][]): void {
        this.outputRects.clear();
        const old = this.screens;
        this.screens = outputs.map(([name, rect]) => {
            this.outputRects.set(name, rect);
            return (
                old.find((output) => output.name === name) ??
                ({ __brand: "Output", name: name } as Output)
            );
        });
        this.activeScreen = this.screens[0];
        this.screensChanged.fire();
    }

    public removeOutput(name: string): MockQmlRect | undefined {
        const rect = this.outputRects.get(name);
        this.outputRects.delete(name);
        this.screens = this.screens.filter((output) => output.name !== name);
        if (this.activeScreen.name === name) {
            this.activeScreen = this.screens[0];
        }
        return rect;
    }

    public addOutput(name: string, rect: MockQmlRect): void {
        this.outputRects.set(name, rect);
        this.screens = [
            ...this.screens,
            { __brand: "Output", name: name } as Output,
        ];
    }

    public getOutputRect(output: Output): MockQmlRect {
        return this.outputRects.get(output.name) ?? screen;
    }

    // KWin puts a window on the output that has the center of its frame, or the nearest one
    public outputAt(x: number, y: number): Output {
        let best = this.screens[0];
        let bestDistance = Infinity;
        for (const output of this.screens) {
            const rect = this.getOutputRect(output);
            const dx = Math.max(rect.x - x, 0, x - rectRight(rect));
            const dy = Math.max(rect.y - y, 0, y - rectBottom(rect));
            const distance = dx * dx + dy * dy;
            if (distance < bestDistance) {
                best = output;
                bestDistance = distance;
            }
        }
        return best;
    }

    public clientArea(
        option: ClientAreaOption,
        outputOrClient: Output | MockKwinClient | KwinDesktop | KwinClient,
        kwinDesktop?: KwinDesktop,
    ): MockQmlRect {
        // Polonium's two-argument form: clientArea(option, window)
        if (kwinDesktop === undefined) {
            const client = outputOrClient as MockKwinClient;
            return this.clientArea(
                option,
                client.output,
                client.desktops[0] ?? this.currentDesktop,
            );
        }
        const output = outputOrClient as Output;
        // like KWin: a desktop that was removed is a dead object and the call fails
        if (this.removedDesktops.has(kwinDesktop)) {
            throw new Error(
                "Could not convert argument 2 to KWin::VirtualDesktop*",
            );
        }
        let rect = output === undefined ? screen : this.getOutputRect(output);
        if (option === ClientAreaOption.FullArea && this.outputRects.size > 0) {
            const rects = Array.from(this.outputRects.values());
            const left = Math.min(...rects.map((r) => r.x));
            const top = Math.min(...rects.map((r) => r.y));
            rect = new MockQmlRect(
                left,
                top,
                Math.max(...rects.map((r) => rectRight(r))) - left,
                Math.max(...rects.map((r) => rectBottom(r))) - top,
            );
        }
        if (
            this.panelLeft > 0 &&
            option !== ClientAreaOption.FullScreenArea &&
            option !== ClientAreaOption.ScreenArea &&
            option !== ClientAreaOption.FullArea
        ) {
            return new MockQmlRect(
                rect.x + this.panelLeft,
                rect.y,
                rect.width - this.panelLeft,
                rect.height,
            );
        }
        return rect;
    }

    // every raise, in order
    public readonly raised: MockKwinClient[] = [];

    public raiseWindow(kwinClient: MockKwinClient): void {
        this.raised.push(kwinClient);
    }

    // Real KWin does not announce the activation of the window that is the active one already
    public ignoreSameActivation = false;

    private desktopCounter = 100;

    public createDesktop(position: number, name: string): void {
        this.desktops.splice(position, 0, {
            __brand: "KwinDesktop",
            id: "desktop" + this.desktopCounter,
            name: name,
            x11DesktopNumber: position + 1,
        });
        this.desktopCounter++;
        this.desktopsChanged.fire();
    }

    private readonly removedDesktops = new Set<KwinDesktop>();

    public removeDesktop(desktop: MockDesktop): void {
        const index = this.desktops.indexOf(desktop);
        if (index < 0) {
            return;
        }
        this.desktops.splice(index, 1);
        // KWin deletes the desktop before it says so
        (desktop as { id: string | undefined }).id = undefined;
        this.removedDesktops.add(desktop);
        const fallback = this.desktops[Math.max(0, index - 1)];
        const moveWindows = () => {
            for (const window of this.windows) {
                if (window.desktops.includes(desktop)) {
                    const left = window.desktops.filter((d) => d !== desktop);
                    window.desktops = left.length === 0 ? [fallback] : left;
                }
            }
        };
        const switchCurrent = () => {
            if (this.perScreenDesktops) {
                for (const output of this.screens) {
                    if (this.currentDesktopForScreen(output) === desktop) {
                        this.outputDesktops.set(output.name, fallback);
                        this.currentDesktopChanged.fire(
                            desktop,
                            fallback,
                            output,
                        );
                    }
                }
            } else if (this._currentDesktop === desktop) {
                this._currentDesktop = fallback;
                this.fireDesktopChanged(desktop, this._currentDesktop);
            }
        };
        // KWin does not say in which order the script hears about these
        runOneOf(
            () => {
                moveWindows();
                switchCurrent();
                this.desktopsChanged.fire();
            },
            () => {
                this.desktopsChanged.fire();
                moveWindows();
                switchCurrent();
            },
            () => {
                switchCurrent();
                moveWindows();
                this.desktopsChanged.fire();
            },
        );
    }

    public createWindows(...kwinClients: MockKwinClient[]): void {
        for (const kwinClient of kwinClients) {
            this.windows.push(kwinClient);
            this.windowAdded.fire(kwinClient);
            this.activeWindow = kwinClient;
        }
    }

    // like KWin: the new window is activated before the script hears that it was added
    public createWindowActivatedFirst(frame: MockQmlRect): MockKwinClient {
        const client = new MockKwinClient(frame);
        this.windows.push(client);
        this.activeWindow = client;
        this.windowAdded.fire(client);
        return client;
    }

    // a window that does not take the focus
    public createWindowInBackground(frame: MockQmlRect): MockKwinClient {
        const client = new MockKwinClient(frame);
        this.windows.push(client);
        this.windowAdded.fire(client);
        return client;
    }

    public createClients(n: number): MockKwinClient[] {
        return this.createClientsWithWidths(
            ...(Array(n).fill(100) as number[]),
        );
    }

    public createClientsWithFrames(...frames: MockQmlRect[]): MockKwinClient[] {
        const clients = frames.map((rect) => new MockKwinClient(rect));
        clients.forEach(
            (client, index) => (client.caption = `Client ${index}`),
        );
        this.createWindows(...clients);
        return clients;
    }

    public createClientsWithWidths(...widths: number[]): MockKwinClient[] {
        return this.createClientsWithFrames(
            ...widths.map(
                (width) =>
                    new MockQmlRect(
                        randomInt(100),
                        randomInt(100),
                        width,
                        100 + randomInt(400),
                    ),
            ),
        );
    }

    public removeWindow(window: MockKwinClient): void {
        if (this.activeWindow === window) {
            this.activeWindow = null; // like KWin: closing another window leaves the focus where it is
        }
        runReorder(
            () => this.windows.splice(this.windows.indexOf(window), 1),
            () => this.windowRemoved.fire(window),
        );
        if (this.activeWindow === null && this.autoActivateOnRemove) {
            activateRandomWindowOnDesktop(this.currentDesktop);
        }
    }

    // a step is a pointer move, or a function that runs between two moves
    public moveWindow(
        window: MockKwinClient,
        ...deltas: (QmlPoint | (() => void))[]
    ): void {
        const frame = window.getFrameGeometryCopy();
        window.move = true;
        window.interactiveMoveResizeStarted.fire();

        for (const delta of deltas) {
            if (typeof delta === "function") {
                delta();
                continue;
            }
            if (delta.x !== 0) {
                frame.x += delta.x;
            }
            if (delta.y !== 0) {
                frame.y += delta.y;
            }
            // the pointer drags the window
            this.cursorPos = new MockQmlPoint(
                this.cursorPos.x + delta.x,
                this.cursorPos.y + delta.y,
            );
            runOneOf(
                () => window.getActualFrameGeometry().set(frame),
                () => (window.frameGeometry = frame),
            );
        }

        window.move = false;
        window.interactiveMoveResizeFinished.fire();
    }

    public static pressClock = 0;

    public resizeWindow(
        window: MockKwinClient,
        edgeResize: boolean,
        leftEdge: boolean,
        topEdge: boolean,
        ...deltas: QmlSize[]
    ): void {
        const frame = window.getFrameGeometryCopy();
        if (edgeResize) {
            this.cursorPos = new MockQmlPoint(
                leftEdge ? frame.x : rectRight(frame),
                topEdge ? frame.y : rectBottom(frame),
            );
        } else {
            this.cursorPos = new MockQmlPoint(
                Math.round(frame.x + frame.width / 2),
                Math.round(frame.y + frame.height * 0.9),
            );
        }
        window.resize = true;
        // a press soon after another is niri's double resize-click: every resize here is its own press
        const now = Date.now;
        MockWorkspace.pressClock += 1000;
        Date.now = () => now() + MockWorkspace.pressClock;
        try {
            window.interactiveMoveResizeStarted.fire();
        } finally {
            Date.now = now;
        }

        for (const delta of deltas) {
            // like KWin, an interactive resize stops at the window's minimum size
            if (delta.width !== 0) {
                const width = Math.max(
                    frame.width + delta.width,
                    window.minSize.width,
                    1,
                );
                if (leftEdge) {
                    frame.x -= width - frame.width;
                }
                frame.width = width;
            }
            if (delta.height !== 0) {
                const height = Math.max(
                    frame.height + delta.height,
                    window.minSize.height,
                    1,
                );
                if (topEdge) {
                    frame.y -= height - frame.height;
                }
                frame.height = height;
            }
            // KWin tells the geometry the pointer asks for, before the client commits it
            window.interactiveMoveResizeStepped.fire(frame.clone());
            runOneOf(
                () => window.getActualFrameGeometry().set(frame),
                () => (window.frameGeometry = frame),
            );
        }

        window.resize = false;
        window.interactiveMoveResizeFinished.fire();
    }

    // turn the per-screen desktops on or off again
    public setPerScreenDesktops(enabled: boolean): void {
        if (enabled === this.perScreenDesktops) {
            return;
        }
        this.perScreenDesktops = enabled;
        this.outputDesktops.clear();
        if (!enabled) {
            this._currentDesktop = this.currentDesktopForScreen(
                this.activeOutput(),
            );
        }
    }

    // like KWin: the output of the active window, or the one the pointer was last on
    private activeOutput(): Output {
        return this.perScreenDesktops && this._activeWindow !== null
            ? this._activeWindow.output
            : this.activeScreen;
    }

    public currentDesktopForScreen(output: Output): KwinDesktop {
        return this.perScreenDesktops
            ? (this.outputDesktops.get(output.name) ?? this._currentDesktop)
            : this._currentDesktop;
    }

    // switches that output only; without the per-screen setting it switches them all, like KWin
    public setCurrentDesktopForScreen(
        desktop: KwinDesktop,
        output: Output,
    ): void {
        if (this.perScreenDesktops) {
            const old = this.currentDesktopForScreen(output);
            if (old !== desktop) {
                this.outputDesktops.set(output.name, desktop);
                this.currentDesktopChanged.fire(old, desktop, output);
                this.focusAfterSwitch(output, desktop);
            }
            return;
        }
        const old = this._currentDesktop;
        this._currentDesktop = desktop;
        this.fireDesktopChanged(old, desktop);
    }

    private get hasSeveralOutputs(): boolean {
        return this.perScreenDesktops && this.outputRects.size > 1;
    }

    // like KWin: when the focus is not on the output's new desktop, a window there gets it
    private focusAfterSwitch(output: Output, desktop: KwinDesktop): void {
        if (!this.hasSeveralOutputs || this.activating) {
            return;
        }
        const active = this._activeWindow;
        if (
            active !== null &&
            (active.output !== output || active.desktops.includes(desktop))
        ) {
            return;
        }
        const pick = this.windows
            .filter(
                (w) =>
                    w.desktops.includes(desktop) &&
                    w.output === output &&
                    !w.minimized,
            )
            .pop();
        if (pick !== undefined) {
            this.activeWindow = pick;
        }
    }

    private activating = false;

    private fireDesktopChanged(old: KwinDesktop, desktop: KwinDesktop): void {
        for (const output of this.screens) {
            this.currentDesktopChanged.fire(old, desktop, output);
        }
    }

    public get currentDesktop(): KwinDesktop {
        return this.currentDesktopForScreen(this.activeOutput());
    }

    public set currentDesktop(currentDesktop: KwinDesktop) {
        this.setCurrentDesktopForScreen(currentDesktop, this.activeOutput());
    }

    public get activeWindow(): MockKwinClient | null {
        return this._activeWindow;
    }

    public set activeWindow(activeWindow: MockKwinClient | null) {
        if (
            this.ignoreSameActivation &&
            activeWindow !== null &&
            activeWindow === this._activeWindow
        ) {
            return;
        }
        // like KWin's Workspace::activateWindow: a window that is not on the
        // desktop its output shows switches that output
        if (
            this.hasSeveralOutputs &&
            activeWindow !== null &&
            activeWindow.desktops.length > 0
        ) {
            const output = activeWindow.output;
            const desktop =
                activeWindow.desktops[activeWindow.desktops.length - 1];
            if (
                !activeWindow.desktops.includes(
                    this.currentDesktopForScreen(output),
                )
            ) {
                this.activating = true;
                try {
                    this.setCurrentDesktopForScreen(desktop, output);
                } finally {
                    this.activating = false;
                }
            }
        }
        this._activeWindow = activeWindow;
        this.windowActivated.fire(activeWindow);
        const dialog =
            activeWindow === null ? null : (activeWindow.modalDialog ?? null);
        if (
            dialog !== null &&
            this._activeWindow === activeWindow &&
            this.windows.includes(dialog)
        ) {
            this.activeWindow = dialog;
        }
    }
}
