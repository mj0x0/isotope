import { Edge, Window, Tile, ClientAreaOption, VirtualDesktop } from "kwin-api";
import {
    Event,
    PostEvent,
    simplifyEvents,
    simplifyPostEvents,
    DisplaySymbol,
    Display,
} from "./event";
import { QmlApi, QmlObjects } from "../extern";
import { Workspace } from "kwin-api/qml";
import {
    WorkspaceHandler,
    WindowHandler,
    ShortcutsHandler,
    SettingsHandler,
    DBusHandler,
    MouseFollowsFocusHandler,
    RulesHandler,
    ScratchpadHandler,
} from "./handlers";
import { Direction, directionFromPoint, Queue } from "../util";
import { Console } from "./console";
import { DriverInterface, createDriver, driverKindForEngine } from "../driver";
import { QPoint, QRect, QTimer, Qt } from "kwin-api/qt";
import {
    Config,
    DesktopEngineMaps,
    SettingsFileConfig,
    WindowRule,
    matchWindowRule,
    setFileSettings,
} from "./config";
import { TilingEngineType } from "../engine";
import { initKiriGlobals, setKiriHost } from "../scroll/kiri/core";
import { ScrollingDriver, createKiriHost } from "../driver/scrolling";

class Controller {
    private workspace: Workspace;
    private qmlObjects: QmlObjects;

    private eventQueue: Queue<Event> = new Queue();
    private postEventQueue: Queue<PostEvent> = new Queue();
    private eventTimer: QTimer;
    private processingEvents: boolean = false;

    private drivers: Map<DisplaySymbol, DriverInterface> = new Map();

    private windowHandlers: Map<Window, WindowHandler> = new Map();
    private previousDisplays: Map<Window, Display[]> = new Map();
    private workspaceHandler: WorkspaceHandler;
    private shortcutsHandler: ShortcutsHandler;
    private settingsHandler: SettingsHandler;
    private rulesHandler: RulesHandler;
    private dbusHandler: DBusHandler | null = null;
    private mffHandler: MouseFollowsFocusHandler | null = null;
    private scratchpadHandler: ScratchpadHandler;

    constructor(qmlApi: QmlApi, qmlObjects: QmlObjects) {
        this.workspace = qmlApi.workspace;
        //this.options = qmlApi.options;
        //this.kwin = qmlApi.kwin;
        this.qmlObjects = qmlObjects;

        this.eventTimer = this.qmlObjects.eventTimer;
        this.eventTimer.interval = config().rebuildDelay;
        this.eventTimer.repeat = false;
        this.eventTimer.triggered.connect(this.processEvents.bind(this));

        if (config().useDBusSaver) {
            this.dbusHandler = new DBusHandler(this.qmlObjects.dbus);
        }
        this.settingsHandler = new SettingsHandler(this.qmlObjects.settings);
        // its dbus callbacks land after adoptExistingWindows, outside processEvents
        this.rulesHandler = new RulesHandler(this.qmlObjects.rules);
        if (config().mouseFollowsFocus) {
            this.mffHandler = new MouseFollowsFocusHandler(
                this.workspace,
                this.qmlObjects.mffTimer,
                this.qmlObjects.dbus,
            );
        }
        this.scratchpadHandler = new ScratchpadHandler(this.workspace);
        this.workspaceHandler = new WorkspaceHandler(this.workspace);
        this.shortcutsHandler = new ShortcutsHandler(
            this.workspace,
            this.qmlObjects.shortcuts,
        );
        this.updateDrivers();
    }

    // adopt windows that already exist, so a mid-session (re)load does not
    // orphan everything that was open. runs after initialization because
    // windowAdded reaches back through ctrl()
    adoptExistingWindows() {
        for (const window of this.workspace.stackingOrder) {
            this.workspaceHandler.windowAdded(window);
        }
    }

    configReloaded() {
        this.eventTimer.interval = config().rebuildDelay;
        this.rulesHandler.reparse();
        this.mffHandler?.dispose();
        this.mffHandler = config().mouseFollowsFocus
            ? new MouseFollowsFocusHandler(
                  this.workspace,
                  this.qmlObjects.mffTimer,
                  this.qmlObjects.dbus,
              )
            : null;
        this.queueEvent({ t: "rebuildDisplays" });
    }

    queueEvent(ev: Event, forcePush: boolean = false) {
        // dont add events if processing because processing itself causes a lot of signals to trigger
        if (this.processingEvents && !forcePush) return;
        this.eventQueue.push(ev);
        this.eventTimer.start();
    }

    queuePostEvent(ev: PostEvent, forcePush: boolean = false) {
        if (this.processingEvents && !forcePush) return;
        this.postEventQueue.push(ev);
        this.eventTimer.start();
    }

    private processEvents() {
        this.processingEvents = true;
        const queue = simplifyEvents(this.eventQueue);
        this.eventQueue = new Queue<Event>();
        console().debug("Handling", queue.size, "event(s)");
        const rebuildDisplays = new Map<DisplaySymbol, Display>();
        while (!queue.isEmpty) {
            const ev = queue.pop();
            if (ev === undefined) {
                break;
            }
            const displays = this.handleEvent(ev);
            for (const display of displays) {
                rebuildDisplays.set(display.toSymbol(), display);
            }
        }
        if (rebuildDisplays.size > 0) {
            this.mffHandler?.beforeRebuild();
        }
        for (const [_, display] of rebuildDisplays) {
            if (display.desktop == undefined || display.output == undefined) {
                continue;
            }
            // dont rebuild for other activities because tiles are shared between them
            if (display.activity !== this.workspace.currentActivity) {
                continue;
            }
            console().debug("Rebuilding for display", display.toString());
            const driver = this.getDriver(display);
            const rootTile = this.workspace.rootTile(
                display.output,
                display.desktop,
            );
            if (driver != undefined && rootTile != undefined) {
                driver.buildLayout(rootTile, display);
            } else {
                console().error(
                    "no driver found for display",
                    display.toString(),
                );
                continue;
            }
        }
        if (rebuildDisplays.size > 0) {
            this.mffHandler?.retiled();
        }
        const postQueue = simplifyPostEvents(this.postEventQueue);
        this.postEventQueue = new Queue<PostEvent>();
        console().debug("Handling", postQueue.size, "post event(s)");
        while (!postQueue.isEmpty) {
            const ev = postQueue.pop();
            if (ev === undefined) {
                break;
            }
            this.handlePostEvent(ev);
        }
        this.processingEvents = false;
    }

    // returns a list of displays that need a rebuild
    // one event returning yes guarantees a rebuild
    // error handling - break in case statement to exit and log error message
    private handleEvent(ev: Event): Display[] {
        console().debug("handling event", ev.t);
        try {
            switch (ev.t) {
                case "newWindow":
                    return this.evNewWindow(
                        ev.window,
                        ev.forceTile,
                        ev.tile,
                        ev.direction,
                    );
                case "deleteWindow":
                    return this.evDeleteWindow(ev.window, ev.displays);
                case "updateWindow":
                    return this.evUpdateWindow(ev.window);
                case "tileWindow":
                    return this.evTileWindow(ev.window);
                case "untileWindow":
                    return this.evUntileWindow(ev.window);
                case "placeWindow":
                    return this.evPlaceWindow(ev.window, ev.tile, ev.direction);
                case "placeWindowPoint":
                    return this.evPlaceWindowPoint(ev.window, ev.point);
                case "windowActivated":
                    return this.evWindowActivated(ev.window);
                case "updateDrivers":
                    return this.updateDrivers();
                case "rebuildDisplays":
                    return this.displaysToRebuild();
                case "updateTiles":
                    return this.evUpdateTiles(ev.display, ev.rebuild);
                case "changeEngine":
                    return this.evChangeEngine(
                        ev.display,
                        ev.engineType,
                        ev.engineSettings,
                        ev.noDBusUpdate,
                    );
                case "resetEngine":
                    return this.evResetEngine(ev.display);
                default: {
                    console().error("invalid event type", (ev as any).t);
                    return [];
                }
            }
        } catch (e) {
            console().error("event type", ev.t, "failed to execute");
            console().error("error message -", (e as Error).message);
        }
        return [];
    }

    private evNewWindow(
        window: Window,
        forceTile: boolean | undefined,
        tile: Tile | undefined,
        direction: Direction | undefined,
    ): Display[] {
        console().log("registering window", window.resourceClass);
        const handler = new WindowHandler(window, this.workspace);
        this.windowHandlers.set(window, handler);
        // before the display snapshot: joining puts the window on all desktops
        if (handler.rule?.scratchpad === true) {
            this.scratchpadHandler.join(window);
        }
        this.previousDisplays.set(window, [...Display.generateWindow(window)]);
        const ret = [];
        for (const display of Display.generateWindow(window)) {
            const driver = this.getDriver(display);
            if (driver === undefined) {
                continue;
            }
            if (
                forceTile === false ||
                (forceTile === undefined && !handler.wantsTiled)
            ) {
                // untiled windows don't change the tree; rebuilding anyway
                // makes every popup visibly jolt xwayland windows
                driver.addWindowUntiled(window);
                continue;
            } else if (
                forceTile === true &&
                tile != undefined &&
                driver.hasTile(tile)
            ) {
                driver.placeWindow(window, tile, direction);
            } else {
                driver.addWindow(window, tile, direction);
            }
            ret.push(display);
        }
        // rule-floated windows get their rule placement on open, not only
        // when untiled later
        if (
            !handler.wantsTiled &&
            (handler.rule?.float === true ||
                handler.rule?.scratchpad === true ||
                handler.rule?.size !== undefined)
        ) {
            this.postEventQueue.push({ t: "floatWindow", window: window });
        }
        return ret;
    }
    private evDeleteWindow(window: Window, displays: Display[]): Display[] {
        console().log("destroying window", window.resourceClass);
        this.scratchpadHandler.windowClosed(window);
        if (this.previousDisplays.has(window)) {
            this.previousDisplays.delete(window);
        }
        const ret = [];
        for (const display of displays) {
            const driver = this.getDriver(display);
            if (driver === undefined) {
                continue;
            }
            const wasTiled = driver.isWindowTiled(window) === true;
            driver.removeWindow(window);
            if (wasTiled) {
                ret.push(display);
            }
        }
        this.windowHandlers.delete(window);
        return ret;
    }
    private evUpdateWindow(window: Window): Display[] {
        console().log("updating window", window.resourceClass);
        const newDisplays = [...Display.generateWindow(window)];
        const oldDisplays = this.previousDisplays.get(window);
        if (oldDisplays === undefined) {
            return [];
        }
        let tiled = false;
        const ret = [];
        for (const oldDisplay of oldDisplays) {
            const driver = this.getDriver(oldDisplay);
            if (driver === undefined) {
                continue;
            }
            if (driver.isWindowTiled(window)) {
                tiled = true;
            }
            if (newDisplays.some((d) => d.equals(oldDisplay))) {
                continue;
            }
            driver.removeWindow(window);
            ret.push(oldDisplay);
        }
        for (const newDisplay of newDisplays) {
            if (oldDisplays.some((d) => d.equals(newDisplay))) {
                continue;
            }
            const driver = this.getDriver(newDisplay);
            if (driver === undefined) {
                continue;
            }
            if (tiled) {
                driver.addWindow(window);
            } else {
                driver.addWindowUntiled(window);
            }
            ret.push(newDisplay);
        }
        this.previousDisplays.set(window, newDisplays);
        return ret;
    }
    private evTileWindow(window: Window): Display[] {
        console().log("tiling window", window.resourceClass);
        const ret = [];
        for (const display of Display.generateWindow(window)) {
            const driver = this.getDriver(display);
            if (driver === undefined) {
                throw new Error(
                    "driver not found for display " + display.toString(),
                );
            }
            ret.push(display);
            driver.tileWindow(window);
        }
        return ret;
    }
    private evUntileWindow(window: Window): Display[] {
        console().log("untiling window", window.resourceClass);
        const ret = [];
        for (const display of Display.generateWindow(window)) {
            const driver = this.getDriver(display);
            if (driver === undefined) {
                throw new Error(
                    "driver not found for display " + display.toString(),
                );
            }
            ret.push(display);
            driver.untileWindow(window);
        }
        // direct push: queuePostEvent drops events while processing, and
        // untile events are always handled mid-pass
        this.postEventQueue.push({ t: "floatWindow", window: window });
        return ret;
    }
    private evPlaceWindow(
        window: Window,
        tile: Tile,
        direction: Direction | undefined,
    ): Display[] {
        console().log(
            "placing window",
            window.resourceClass,
            "in tile at",
            tile.absoluteGeometry,
        );
        const displays = [];
        for (const display of Display.generateWindow(window)) {
            const driver = this.getDriver(display);
            if (driver == undefined) continue;
            if (!driver.hasTile(tile)) {
                if (driver.hasWindow(window)) {
                    driver.tileWindow(window);
                } else {
                    driver.addWindow(window);
                }
                continue;
            }
            driver.placeWindow(window, tile, direction);
            displays.push(display);
        }
        return displays;
    }
    private evPlaceWindowPoint(window: Window, point: QPoint): Display[] {
        console().log(
            "placing window",
            window.resourceClass,
            "at point",
            point,
        );
        //const output = this.workspace.screenAt(point);
        const displays = [];
        for (const display of Display.generateWindow(window)) {
            // dont do this as window.output is readonly
            /*
            let display = windowDisplay;
            // if the target output is different than the window output
            // then remove the window from the old output
            if (display.output !== output) {
                this.getDriver(display)?.removeWindow(window);
                displays.push(display);
                display = new Display(
                    display.desktop,
                    display.activity,
                    output,
                );
            }
            */
            const driver = this.getDriver(display);
            if (driver == undefined) continue;
            displays.push(display);
            // can only get tiles for current activity
            if (display.activity !== this.workspace.currentActivity) {
                if (driver.hasWindow(window)) {
                    driver.tileWindow(window);
                } else {
                    driver.addWindow(window);
                }
                continue;
            }
            const rootTile = this.workspace.rootTile(
                display.output,
                display.desktop,
            );
            const tile =
                rootTile.tiles.length == 0 ? rootTile : rootTile.pick(point);
            if (tile === null || !driver.hasTile(tile)) {
                if (driver.hasWindow(window)) {
                    driver.tileWindow(window);
                } else {
                    driver.addWindow(window);
                }
            } else {
                const direction = directionFromPoint(
                    tile.absoluteGeometry,
                    point,
                );
                driver.placeWindow(window, tile, direction);
            }
        }
        /*
        if (output !== window.output) {
            window.output = output;
        }
        */
        return displays;
    }
    private evWindowActivated(window: Window): Display[] {
        console().log("window activated", window.resourceClass);
        const displays = [];
        for (const display of Display.generateWindow(window)) {
            const driver = this.getDriver(display);
            if (driver == undefined) continue;
            if (driver.windowActivated(window)) {
                displays.push(display);
            }
        }
        return displays;
    }
    private updateDrivers(): Display[] {
        const ret = [];
        for (const display of Display.generate(
            this.workspace.desktops,
            this.workspace.activities,
            this.workspace.screens,
        )) {
            const id = display.toSymbol();
            const driver = this.drivers.get(id);
            if (driver === undefined) {
                console().debug(
                    "adding driver for display",
                    display.toString(),
                );
                const driver = createDriver(
                    desktopEngine(display.desktop),
                    undefined,
                    display,
                );
                this.drivers.set(id, driver);
                this.dbusHandler?.getSettings(display);
                ret.push(display);
            }
        }
        return ret;
    }
    private displaysToRebuild(): Display[] {
        const displays = [];
        for (const display of Display.generate(
            this.workspace.desktops,
            [this.workspace.currentActivity],
            this.workspace.screens,
        )) {
            // make sure the driver exists and if it doesnt try to create it
            if (this.getDriver(display) !== undefined) {
                displays.push(display);
            }
        }
        return displays;
    }
    private evUpdateTiles(display: Display, rebuild: boolean): Display[] {
        console().log("updating tiles for display", display.toString());
        const driver = this.getDriver(display);
        if (driver === undefined) {
            return [];
        }
        // sometimes changing tiles updates engine settings so make sure to send out for dbus
        const oldSettings = JSON.stringify(driver.getEngineSettings());
        driver.updateTiles();
        const settings = driver.getEngineSettings();
        // dont need to update dialog as it should be impossible to update tiles with it open
        if (oldSettings !== JSON.stringify(settings)) {
            this.dbusHandler?.setSettings(
                display,
                driver.getEngineType(),
                settings,
            );
        }
        return rebuild ? [display] : [];
    }
    private evChangeEngine(
        display: Display,
        engineType: TilingEngineType | undefined,
        engineSettings: object | undefined,
        noDBusUpdate: boolean | undefined,
    ): Display[] {
        console().log(
            "changing engine type/settings for display",
            display.toString(),
        );
        const driver = this.getDriver(display);
        if (driver === undefined) {
            throw new Error("no driver for display " + display.toString());
        }
        const oldEngine = driver.getEngineType();
        const oldSettings = JSON.stringify(driver.getEngineSettings());
        let newDriver = driver;
        if (
            engineType !== undefined &&
            driverKindForEngine(engineType) !== driverKindForEngine(oldEngine)
        ) {
            newDriver = this.replaceDriver(
                display,
                driver,
                engineType,
                engineSettings,
            );
        } else {
            driver.changeTilingEngine(engineType, engineSettings);
        }
        // only rebuild if something changed
        const engine = newDriver.getEngineType();
        const settings = newDriver.getEngineSettings();
        if (
            newDriver === driver &&
            oldEngine === engine &&
            oldSettings === JSON.stringify(settings)
        ) {
            return [];
        }
        if (this.settingsHandler.isVisible()) {
            this.settingsHandler.show(display, engine, settings);
        }
        if (noDBusUpdate === undefined || !noDBusUpdate) {
            this.dbusHandler?.setSettings(display, engine, settings);
        }
        return [display];
    }

    // a kind switch needs a different driver class, so the display's windows
    // are re-adopted by a fresh driver instead of swapping engines in place
    private replaceDriver(
        display: Display,
        oldDriver: DriverInterface,
        engineType: TilingEngineType,
        engineSettings?: object,
    ): DriverInterface {
        const newDriver = createDriver(engineType, engineSettings, display);
        for (const window of this.windowHandlers.keys()) {
            const tiled = oldDriver.isWindowTiled(window);
            if (tiled === undefined) {
                continue;
            }
            // release first: a scrolling driver's vendored states keep writing
            // frameGeometry until destroyed
            oldDriver.removeWindow(window);
            if (tiled) {
                newDriver.addWindow(window);
            } else {
                newDriver.addWindowUntiled(window);
            }
        }
        this.drivers.set(display.toSymbol(), newDriver);
        return newDriver;
    }
    private evResetEngine(display: Display): Display[] {
        console().log(
            "resetting to default engine settings for display",
            display.toString(),
        );
        const driver = this.getDriver(display);
        if (driver === undefined) {
            throw new Error(
                "driver undefined for display " + display.toString(),
            );
        }
        const oldEngine = driver.getEngineType();
        const oldSettings = JSON.stringify(driver.getEngineSettings());
        const defaultEngine = desktopEngine(display.desktop);
        let newDriver = driver;
        if (
            driverKindForEngine(defaultEngine) !==
            driverKindForEngine(oldEngine)
        ) {
            newDriver = this.replaceDriver(display, driver, defaultEngine);
        } else {
            driver.resetTilingEngine(defaultEngine);
        }
        // reset dbus handler regardless of if anything changes
        this.dbusHandler?.resetSettings(display);
        const engine = newDriver.getEngineType();
        const settings = newDriver.getEngineSettings();
        if (
            newDriver === driver &&
            oldEngine === engine &&
            oldSettings === JSON.stringify(settings)
        ) {
            return [];
        }
        if (this.settingsHandler.isVisible()) {
            this.settingsHandler.show(display, engine, settings);
        }
        return [display];
    }

    private handlePostEvent(ev: PostEvent) {
        console().debug("handling post event", ev.t);
        switch (ev.t) {
            case "setWindowProperties": {
                if (!this.windowExists(ev.window)) {
                    break;
                }
                console().log(
                    "setting properties for window",
                    ev.window.resourceClass,
                );
                if (ev.fullscreen !== undefined) {
                    ev.window.fullScreen = ev.fullscreen;
                }
                if (ev.noBorder !== undefined) {
                    ev.window.noBorder = ev.noBorder;
                }
                if (ev.keepAbove !== undefined) {
                    ev.window.keepAbove = ev.keepAbove;
                }
                return;
            }
            case "floatWindow": {
                if (this.windowExists(ev.window)) {
                    this.sizeFloatingWindow(ev.window);
                }
                return;
            }
            case "activateWindow": {
                if (
                    this.windowExists(ev.window) &&
                    ev.window.fullScreen &&
                    this.workspace.activeWindow !== ev.window
                ) {
                    this.workspace.activeWindow = ev.window;
                }
                return;
            }
            case "toggleSettingsMenu": {
                console().log("toggling settings menu");
                if (this.settingsHandler.isVisible()) {
                    this.settingsHandler.hide();
                    return;
                }
                const driver = this.getDriver(ev.display);
                if (driver === undefined) {
                    break;
                }
                this.settingsHandler.show(
                    ev.display,
                    driver.getEngineType(),
                    driver.getEngineSettings(),
                );
                return;
            }
            default: {
                console().error("invalid post event type", (ev as any).t);
                return;
            }
        }
        console().error("post event type", ev.t, "failed to execute");
        return;
    }

    parseDisplay(display: DisplaySymbol | string): Display | undefined {
        let str: string | undefined;
        if (typeof display === "symbol") {
            str = Symbol.keyFor(display);
        } else if (typeof display === "string") {
            str = display;
        }
        if (str === undefined) {
            return undefined;
        }
        let parsed: any;
        try {
            parsed = JSON.parse(str);
        } catch (_) {
            return undefined;
        }
        const d = this.workspace.desktops.find((d) => d.id === parsed.d);
        const a = this.workspace.activities.find((a) => a === parsed.a);
        const o = this.workspace.screens.find((s) => s.name === parsed.o);
        if (d === undefined || a === undefined || o === undefined) {
            return undefined;
        }
        return new Display(d, a, o);
    }

    // gets a driver, if it doesn't exist then it calls updateDrivers and tries to get it again.
    // if it still doesn't exist, then it returns undefined.
    private getDriver(
        display: Display | DisplaySymbol | string,
    ): DriverInterface | undefined {
        let id: DisplaySymbol;
        if (typeof display === "string") {
            id = Symbol.for(display);
        } else if (typeof display === "symbol") {
            id = display;
        } else if (typeof display === "object") {
            id = (display as Display).toSymbol();
        } else {
            console().error("Invalid call to getDriver");
            return undefined;
        }
        let driver = this.drivers.get(id);
        if (driver !== undefined) return driver;
        console().warn(
            "driver not found for id",
            id,
            "updating drivers and trying again",
        );
        this.updateDrivers();
        driver = this.drivers.get(id);
        if (driver === undefined) {
            console().error("driver was still not found for id", id);
        }
        return driver;
    }

    getWindowHandler(window: Window): WindowHandler | undefined {
        return this.windowHandlers.get(window);
    }

    activeWindow(): Window | null {
        return this.workspace.activeWindow;
    }

    scrollingDriverFor(window: Window): ScrollingDriver | null {
        for (const display of Display.generateWindow(window)) {
            const driver = this.drivers.get(display.toSymbol());
            if (driver instanceof ScrollingDriver && driver.hasWindow(window)) {
                return driver;
            }
        }
        return null;
    }

    // a scrolling display's windows never hold a kwin tile; the vendored
    // signal manager owns their interactive move/resize
    isScrollingManaged(window: Window): boolean {
        return this.scrollingDriverFor(window) !== null;
    }

    forEachScrollingDriver(f: (driver: ScrollingDriver) => void): void {
        for (const [id, driver] of this.drivers) {
            if (!(driver instanceof ScrollingDriver)) {
                continue;
            }
            // a driver whose display is gone must not arrange
            if (this.parseDisplay(id) === undefined) {
                continue;
            }
            f(driver);
        }
    }

    scheduleScrollingRebuild(): void {
        for (const [id, driver] of this.drivers) {
            if (!(driver instanceof ScrollingDriver)) {
                continue;
            }
            const display = this.parseDisplay(id);
            if (display === undefined) {
                continue;
            }
            this.queueEvent(
                { t: "updateTiles", display: display, rebuild: true },
                true,
            );
        }
    }

    // a file edit is explicit: a changed resolution applies even over a
    // dbus/dialog override, and a removed entry falls back the same way
    desktopEnginesChanged(maps: DesktopEngineMaps) {
        const old = fileDesktopEnginesObj;
        fileDesktopEnginesObj = maps;
        for (const id of this.drivers.keys()) {
            const display = this.parseDisplay(id);
            if (display === undefined) {
                continue;
            }
            const engine = resolveDesktopEngine(maps, display.desktop);
            if (engine === resolveDesktopEngine(old, display.desktop)) {
                continue;
            }
            // forcePush: queueEvent drops events while a pass is running
            this.queueEvent(
                {
                    t: "changeEngine",
                    display: display,
                    engineType: engine,
                    noDBusUpdate: true,
                },
                true,
            );
        }
    }

    // file [settings] wins over kwinrc; a changed gap re-spaces live, a
    // changed float size only applies to future floats, like a kwinrc reload
    settingsChanged(settings: SettingsFileConfig) {
        const oldGap = config().tileGap;
        setFileSettings(settings);
        if (config().tileGap !== oldGap) {
            // forcePush: queueEvent drops events while a pass is running
            this.queueEvent({ t: "rebuildDisplays" }, true);
        }
    }

    // only deltas act; removing a rule or float=false never retiles an open window
    rulesChanged(rules: WindowRule[]) {
        fileRulesObj = rules;
        for (const [window, handler] of this.windowHandlers) {
            const old = handler.rule;
            handler.refreshRule();
            const rule = handler.rule;
            if (rule?.scratchpad === true && old?.scratchpad !== true) {
                if (this.isWindowTiled(window)) {
                    handler.wantsTiled = false;
                    this.queueEvent({ t: "untileWindow", window: window });
                }
                this.scratchpadHandler.join(window);
            } else if (old?.scratchpad === true && rule?.scratchpad !== true) {
                this.scratchpadHandler.evict(window);
            }
            if (
                rule?.float === true &&
                old?.float !== true &&
                this.isWindowTiled(window)
            ) {
                handler.wantsTiled = false;
                this.queueEvent({ t: "untileWindow", window: window });
            } else if (
                !this.isWindowTiled(window) &&
                (rule?.float !== old?.float ||
                    rule?.size?.width !== old?.size?.width ||
                    rule?.size?.height !== old?.size?.height)
            ) {
                this.queuePostEvent({ t: "floatWindow", window: window });
            }
        }
    }

    // sometimes the window can be destroyed before rebuild but the ref will still exist, so make sure it exists before calling stuff on it
    windowExists(window: Window | null | undefined): boolean {
        return (
            window !== null &&
            window !== undefined &&
            this.workspace.windows.includes(window)
        );
    }
    // centred in the work area; skipped for drags and maximize/fullscreen/minimize untiles
    private sizeFloatingWindow(window: Window): void {
        const handler = this.windowHandlers.get(window);
        const width =
            handler?.rule?.size?.width ?? config().floatingWindowWidth;
        const height =
            handler?.rule?.size?.height ?? config().floatingWindowHeight;
        if (
            width <= 0 ||
            height <= 0 ||
            window.move ||
            window.resize ||
            window.fullScreen ||
            window.minimized ||
            handler === undefined ||
            handler.maximized
        ) {
            return;
        }
        const area = this.workspace.clientArea(
            ClientAreaOption.MaximizeArea,
            window,
        );
        const w = Math.min(width, area.width);
        const h = Math.min(height, area.height);
        window.frameGeometry = qt().rect(
            area.x + Math.round((area.width - w) / 2),
            area.y + Math.round((area.height - h) / 2),
            w,
            h,
        );
    }

    rememberWindowSize(window: Window): void {
        for (const display of Display.generateWindow(window)) {
            this.drivers.get(display.toSymbol())?.rememberWindowSize(window);
        }
    }

    // copied numbers: relativeGeometry is a live reference into kwin
    snapshotTileSizes(tile: Tile): TileSizes {
        let root = tile;
        while (root.parent !== null) {
            root = root.parent;
        }
        const sizes: TileSizes = new Map();
        const stack = [root];
        while (stack.length > 0) {
            const t = stack.pop()!;
            if (t.tiles.length === 0) {
                const g = t.relativeGeometry;
                sizes.set(t, [g.width, g.height]);
            } else {
                stack.push(...t.tiles);
            }
        }
        return sizes;
    }

    // a resize moves a shared edge, so every window on it was resized
    rememberResizedWindows(before: TileSizes): void {
        for (const [tile, [width, height]] of before) {
            const g = tile.relativeGeometry;
            if (g.width === width && g.height === height) {
                continue;
            }
            for (const window of tile.windows) {
                this.rememberWindowSize(window);
            }
        }
    }

    mouseFollowsFocus(): MouseFollowsFocusHandler | null {
        return this.mffHandler;
    }

    scratchpad(): ScratchpadHandler {
        return this.scratchpadHandler;
    }

    // avoid making driver instance public and get current tiling layout to enable cycling
    getEngineType(display: Display): TilingEngineType | undefined {
        return this.drivers.get(display.toSymbol())?.getEngineType();
    }

    getEngineSettings(display: Display): object | undefined {
        return this.drivers.get(display.toSymbol())?.getEngineSettings();
    }

    stripNeighbor(window: Window, forward: boolean): Window | null {
        for (const display of Display.generateWindow(window)) {
            const neighbor = this.drivers
                .get(display.toSymbol())
                ?.stripNeighbor(window, forward);
            if (neighbor != null) {
                return neighbor;
            }
        }
        return null;
    }

    neighborInDirection(window: Window, edge: Edge): Window | null {
        for (const display of Display.generateWindow(window)) {
            const neighbor = this.drivers
                .get(display.toSymbol())
                ?.neighborInDirection(window, edge);
            if (neighbor != null) {
                return neighbor;
            }
        }
        return null;
    }

    lastFocusedTiledWindow(display: Display): Window | null {
        const window =
            this.getDriver(display)?.lastFocusedTiledWindow() ?? null;
        return window !== null && this.windowExists(window) ? window : null;
    }

    virtualScreenGeometry(): QRect {
        return this.workspace.virtualScreenGeometry;
    }

    currentDesktop(): VirtualDesktop {
        return this.workspace.currentDesktop;
    }

    // kwin exposes maximize state only through signals, so the handler's
    // tracked flag is the single source of truth
    isWindowMaximized(window: Window): boolean {
        return this.windowHandlers.get(window)?.maximized ?? false;
    }

    isWindowTiled(window: Window, display?: Display): boolean | undefined {
        if (display != undefined) {
            return this.getDriver(display)?.isWindowTiled(window);
        }
        for (const display of Display.generateWindow(window)) {
            const driver = this.getDriver(display);
            if (driver?.isWindowTiled(window)) {
                return true;
            }
        }
        return false;
    }
}

export type TileSizes = Map<Tile, [number, number]>;

let controllerObj: Controller;
let consoleObj: Console;
let configObj: Config;
let qtObject: Qt;
let fileRulesObj: WindowRule[] | null = null;
let fileDesktopEnginesObj: DesktopEngineMaps | null = null;

function resolveDesktopEngine(
    maps: DesktopEngineMaps | null,
    desktop: VirtualDesktop,
): TilingEngineType {
    return (
        maps?.byName.get(desktop.name.trim().toLowerCase()) ??
        maps?.byNumber.get(desktop.x11DesktopNumber) ??
        config().engineForDesktop(desktop)
    );
}

// file [desktops] wins; kwinrc EngineForDesktops then DefaultEngine below it
export function desktopEngine(desktop: VirtualDesktop): TilingEngineType {
    return resolveDesktopEngine(fileDesktopEnginesObj, desktop);
}

// the file layer wins entirely; kwinrc rules only when no file section matches
export function windowRuleFor(
    resourceClass: string,
    caption: string,
): WindowRule | undefined {
    return (
        (fileRulesObj !== null
            ? matchWindowRule(fileRulesObj, resourceClass, caption)
            : undefined) ?? config().windowRuleFor(resourceClass, caption)
    );
}

export function initializeController(qmlApi: QmlApi, qmlObjects: QmlObjects) {
    // a fresh controller must not inherit a previous run's file layer
    fileRulesObj = null;
    fileDesktopEnginesObj = null;
    setFileSettings(null);
    configObj = new Config(qmlApi.kwin);
    consoleObj = new Console(qmlApi.console);
    qtObject = qmlApi.qt;
    console().debug("config -", JSON.stringify(config()));
    // before any vendored kiri class is constructed; qmlRoot parents the
    // Delayer timers, without it they silently no-op
    initKiriGlobals({
        workspace: qmlApi.workspace,
        qt: qmlApi.qt,
        kwin: qmlApi.kwin,
        qmlRoot: qmlObjects.root,
        log: (...args: unknown[]) => console().debug(...args),
    });
    setKiriHost(createKiriHost());
    controllerObj = new Controller(qmlApi, qmlObjects);
    controllerObj.adoptExistingWindows();
    // kwin re-reads script config on reconfigure, so a plain
    // `qdbus6 org.kde.KWin /KWin reconfigure` applies changes live
    qmlApi.options.configChanged.connect(() => {
        configObj = new Config(qmlApi.kwin);
        console().log("configuration reloaded");
        controllerObj.configReloaded();
    });
    console().log("controller initialized. Welcome to Polonium!");
}

// controller should exist at all points other than right after initialization
// also it creates everything that would call this, so logically it should exist(?)
export function controller(): Controller {
    return controllerObj;
}
export function console(): Console {
    return consoleObj;
}
export function config(): Config {
    return configObj;
}
export function qt(): Qt {
    return qtObject;
}
