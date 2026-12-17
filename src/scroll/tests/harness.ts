// Drives the real Polonium entry point (src/index.ts main) against the
// vendored kiri workspace mocks: scrolling is the default engine, the event
// timer is pumped by settle(), and every mutation helper settles afterwards
// like KWin's debounced rebuild would.

import { main } from "../../index";
import type { QmlApi, QmlObjects, Settings, Shortcuts } from "../../extern";
import { TilingEngineType } from "../../engine";
import type { Activity, Output, VirtualDesktop } from "kwin-api";
import type { ShortcutHandler } from "kwin-api/qml";
import {
    initMockScreen,
    MockKwinClient,
    MockQmlRect,
    MockQSignal,
    MockQt,
    MockWorkspace,
    screen,
    setWorkspace,
} from "./mocks";
import * as Assert from "./assert";

let logLines: string[] = [];

export function lastLogLines(): string[] {
    return logLines;
}

class MockEventTimer {
    public interval = 0;
    public repeat = false;
    public readonly triggered = new MockQSignal<[]>();

    constructor(private readonly pending: MockEventTimer[]) {}

    public start(): void {
        if (!this.pending.includes(this)) {
            this.pending.push(this);
        }
    }

    public stop(): void {
        const index = this.pending.indexOf(this);
        if (index >= 0) {
            this.pending.splice(index, 1);
        }
    }
}

const shortcutNames = [
    "toggleActiveTiling",
    "setEngineBTree",
    "setEngineHalf",
    "setEngineThreeColumn",
    "setEnginePillars",
    "setEnginePager",
    "setEngineKWin",
    "setEngineScrolling",
    "activateAbove",
    "activateBelow",
    "activateLeft",
    "activateRight",
    "placeAbove",
    "placeBelow",
    "placeLeft",
    "placeRight",
    "resizeUp",
    "resizeDown",
    "resizeLeft",
    "resizeRight",
    "toggleSettingsMenu",
    "cycleEngine",
    "rotateLayout",
    "moveColumnLeft",
    "moveColumnRight",
    "consumeOrExpelWindow",
    "cycleColumnWidth",
    "toggleScratchpad",
] as const;

export type ShortcutName = (typeof shortcutNames)[number];

function makeShortcuts(): {
    qml: Shortcuts;
    signals: Map<string, MockQSignal<[]>>;
} {
    const signals = new Map<string, MockQSignal<[]>>();
    const qml: Record<string, () => ShortcutHandler> = {};
    for (const name of shortcutNames) {
        const signal = new MockQSignal<[]>();
        signals.set(name, signal);
        qml[name] = () => ({ activated: signal }) as unknown as ShortcutHandler;
    }
    return { qml: qml as unknown as Shortcuts, signals: signals };
}

export interface Harness {
    workspace: MockWorkspace;
    qt: MockQt;
    gap: number;
    tilingArea: MockQmlRect;
    settle(): void;
    fire(name: ShortcutName): void;
    open(...widths: number[]): MockKwinClient[];
    openBurst(...widths: number[]): MockKwinClient[];
    activate(client: MockKwinClient): void;
    close(client: MockKwinClient, kwinRefocus?: boolean): void;
    reload(mutate: (conf: Record<string, unknown>) => void): void;
    rulesFile(dump: {
        rules?: Record<string, Record<string, string>>;
        desktops?: Record<string, string>;
        settings?: Record<string, string>;
    }): void;
    rulesFileRaw(json: string): void;
    saveEngineSettings(engineSettings: object): void;
    resetEngineSettings(): void;
    columnWidth(share: number): number;
    xs(clients: MockKwinClient[]): number[];
    byX(clients: MockKwinClient[]): MockKwinClient[];
    frames(clients: MockKwinClient[]): MockQmlRect[];
    logLines: string[];
}

export function init(
    overrides: Record<string, unknown> = {},
    screenSize: { width: number; height: number } = { width: 800, height: 600 },
): Harness {
    initMockScreen(screenSize.width, screenSize.height);
    const workspace = new MockWorkspace();
    setWorkspace(workspace);
    const qt = new MockQt();
    logLines = [];
    const lines = logLines;

    const conf: Record<string, unknown> = Object.assign(
        { DefaultEngine: TilingEngineType.Scrolling },
        overrides,
    );

    const qmlConsole = {
        info: (...args: unknown[]) => lines.push(args.join(" ")),
        warn: (...args: unknown[]) => lines.push(args.join(" ")),
        error: (...args: unknown[]) => lines.push(args.join(" ")),
    };

    const configChanged = new MockQSignal<[]>();
    const api = {
        workspace: workspace,
        options: { configChanged: configChanged },
        kwin: {
            readConfig: (key: string, defaultValue: unknown) =>
                key in conf ? conf[key] : defaultValue,
        },
        console: qmlConsole,
        qt: qt,
    } as unknown as QmlApi;

    const pending: MockEventTimer[] = [];
    const shortcuts = makeShortcuts();
    const settingsQml = {
        visible: false,
        show: () => {},
        hide: () => {},
        saveSettings: new MockQSignal<
            [
                VirtualDesktop,
                Activity,
                Output,
                TilingEngineType | undefined,
                object | undefined,
            ]
        >(),
        resetSettings: new MockQSignal<[VirtualDesktop, Activity, Output]>(),
    };

    const rulesLoaded = new MockQSignal<[string]>();
    const qmlObjects = {
        root: {},
        eventTimer: new MockEventTimer(pending),
        mffTimer: new MockEventTimer(pending),
        shortcuts: shortcuts.qml,
        settings: settingsQml as unknown as Settings,
        dbus: {},
        rules: {
            load: () => {},
            loaded: rulesLoaded,
            unavailable: new MockQSignal<[]>(),
        },
    } as unknown as QmlObjects;

    main(api, qmlObjects);

    const settle = () => {
        for (let i = 0; pending.length > 0; i++) {
            if (i > 1000) {
                throw new Error("settle: the event timer never went quiet");
            }
            const timer = pending.shift();
            timer?.triggered.fire();
        }
    };
    settle();

    const gap = typeof conf.TileGap === "number" ? conf.TileGap : 4;
    const tilingArea = new MockQmlRect(
        screen.x + gap,
        screen.y + gap,
        screen.width - 2 * gap,
        screen.height - 2 * gap,
    );
    Assert.setContext(tilingArea, gap, gap);

    const display = () =>
        [
            workspace.currentDesktop as unknown as VirtualDesktop,
            workspace.currentActivity as unknown as Activity,
            workspace.activeScreen as unknown as Output,
        ] as const;

    const harness: Harness = {
        workspace: workspace,
        qt: qt,
        gap: gap,
        tilingArea: tilingArea,
        settle: settle,
        fire: (name) => {
            const signal = shortcuts.signals.get(name);
            if (signal === undefined) {
                throw new Error("unknown shortcut " + name);
            }
            signal.fire();
            settle();
        },
        open: (...widths) => {
            if (widths.length === 0) {
                widths = [300];
            }
            const clients: MockKwinClient[] = [];
            for (const width of widths) {
                clients.push(...workspace.createClientsWithWidths(width));
                settle();
            }
            return clients;
        },
        openBurst: (...widths) => {
            const clients = workspace.createClientsWithWidths(...widths);
            settle();
            return clients;
        },
        activate: (client) => {
            workspace.activeWindow = client;
            settle();
        },
        close: (client, kwinRefocus = false) => {
            const previous = workspace.autoActivateOnRemove;
            workspace.autoActivateOnRemove = kwinRefocus;
            try {
                workspace.removeWindow(client);
            } finally {
                workspace.autoActivateOnRemove = previous;
            }
            settle();
        },
        reload: (mutate) => {
            mutate(conf);
            configChanged.fire();
            settle();
        },
        // what the plasmashell dump delivers, both at startup and when the
        // file watcher re-reads an edited poloniumrulesrc
        rulesFile: (dump) => {
            rulesLoaded.fire(
                JSON.stringify({
                    rules: dump.rules ?? {},
                    desktops: dump.desktops ?? {},
                    settings: dump.settings ?? {},
                }),
            );
            settle();
        },
        rulesFileRaw: (json) => {
            rulesLoaded.fire(json);
            settle();
        },
        saveEngineSettings: (engineSettings) => {
            const [desktop, activity, output] = display();
            settingsQml.saveSettings.fire(
                desktop,
                activity,
                output,
                TilingEngineType.Scrolling,
                engineSettings,
            );
            settle();
        },
        resetEngineSettings: () => {
            const [desktop, activity, output] = display();
            settingsQml.resetSettings.fire(desktop, activity, output);
            settle();
        },
        columnWidth: (share) =>
            Math.floor((tilingArea.width + gap) * share - gap),
        xs: (clients) =>
            clients.map((client) => client.getActualFrameGeometry().x),
        byX: (clients) =>
            [...clients].sort(
                (a, b) =>
                    a.getActualFrameGeometry().x - b.getActualFrameGeometry().x,
            ),
        frames: (clients) =>
            clients.map((client) => client.getActualFrameGeometry().clone()),
        logLines: lines,
    };
    return harness;
}
