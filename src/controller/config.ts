import { KWin } from "kwin-api/qml";
import { VirtualDesktop } from "kwin-api";
import {
    BTreeInsertionStyle,
    PillarsInsertionStyle,
    TilingEngineType,
} from "../engine";

// the [settings] section of poloniumrulesrc; set values beat kwinrc
export interface SettingsFileConfig {
    tileGap?: number;
    floatingWindowWidth?: number;
    floatingWindowHeight?: number;
}

let fileSettingsObj: SettingsFileConfig | null = null;

export function setFileSettings(settings: SettingsFileConfig | null): void {
    fileSettingsObj = settings;
}

export interface WindowRule {
    class?: RegExp;
    caption?: RegExp;
    float?: boolean;
    scratchpad?: boolean;
    size?: { width: number; height: number };
}

export enum LogLevel {
    Error = 0,
    Warn,
    Log,
    Debug,
}
export enum Borders {
    None = 0,
    Floating,
    Active,
    FloatingActive,
    All,
}
export enum DragPolicy {
    Always = 0,
    Tiled,
    Never,
}
export enum DragRetilePoint {
    Mouse = 0,
    Center,
    Top,
}
export enum UltrawidePosition {
    Center = 0,
    Left,
    Right,
}
export enum ScrollingScroller {
    Lazy = 0,
    Centered,
    Grouped,
    OnOverflow,
}

export class Config {
    readonly rebuildDelay: number;
    readonly tileResizeAmount: number;
    private readonly kwinTileGap: number;
    private readonly kwinFloatingWindowWidth: number;
    private readonly kwinFloatingWindowHeight: number;
    readonly useDBusSaver: boolean;

    readonly logLevel: LogLevel;

    readonly defaultEngine: TilingEngineType;
    private readonly enginesByDesktopName: Map<string, TilingEngineType>;
    private readonly enginesByDesktopNumber: Map<number, TilingEngineType>;

    readonly btreeSettings: object;
    readonly halfSettings: object;
    readonly threeColumnSettings: object;
    readonly pillarSettings: object;
    readonly pagerSettings: object;
    readonly scrollingSettings: object;

    readonly borders: Borders;
    readonly tiledWindowsBelow: boolean;
    readonly mouseFollowsFocus: boolean;
    readonly mouseFollowsFocusDelay: number;
    readonly mouseFollowsFocusIgnoreEffects: string[];
    readonly windowDragPolicy: DragPolicy;
    readonly dragRetilePoint: DragRetilePoint;

    readonly ultrawideSingleWindow: boolean;
    readonly ultrawideOnly: boolean;
    readonly ultrawideSingleWindowWidth: number;
    readonly ultrawideSingleWindowPosition: UltrawidePosition;

    readonly rawRegex: boolean;
    readonly ignoreWindowClasses: RegExp;
    readonly ignoreWindowCaptions: RegExp;
    readonly untileWindowClasses: RegExp;
    readonly untileWindowCaptions: RegExp;
    readonly windowRules: WindowRule[];
    readonly tilePopups: boolean;

    constructor(kwinApi: KWin) {
        const rc = kwinApi.readConfig;

        this.rebuildDelay = rc("RebuildDelay", 10);
        this.tileResizeAmount = rc("TileResizeAmount", 10);
        this.kwinTileGap = rc("TileGap", 4);
        this.kwinFloatingWindowWidth = rc("FloatingWindowWidth", 1089);
        this.kwinFloatingWindowHeight = rc("FloatingWindowHeight", 467);
        this.useDBusSaver = rc("UseDBusSaver", false);

        this.logLevel = rc("LogLevel", LogLevel.Warn);

        this.defaultEngine = rc("DefaultEngine", TilingEngineType.BTree);
        const engineForDesktops = parseEngineForDesktops(
            rc("EngineForDesktops", ""),
        );
        this.enginesByDesktopName = engineForDesktops.byName;
        this.enginesByDesktopNumber = engineForDesktops.byNumber;
        this.btreeSettings = {
            swapInsertSide: rc("BTreeSwapInsertSide", false),
            rotateLayout: rc("BTreeRotateLayout", false),
            insertionStyle: rc(
                "BTreeInsertionStyle",
                BTreeInsertionStyle.Shallow,
            ),
            insertInActive: rc("BTreeInsertInActive", false),
        };
        this.halfSettings = {
            swapInsertSide: rc("HalfSwapInsertSide", false),
            middleSplit: rc("HalfMiddleSplit", 0.5),
            rotateLayout: rc("HalfRotateLayout", false),
            insertInActive: rc("HalfInsertInActive", false),
            keepMaster: rc("HalfKeepMaster", false),
        };
        this.threeColumnSettings = {
            swapInsertSide: rc("ThreeColumnSwapInsertSide", false),
            side1Size: rc("ThreeColumnSide1Size", 0.25),
            side2Size: rc("ThreeColumnSide2Size", 0.25),
            rotateLayout: rc("ThreeColumnRotateLayout", false),
        };
        this.pillarSettings = {
            pillarCount: rc("PillarsPillarCount", 3),
            swapInsertSide: rc("PillarsSwapInsertSide", false),
            insertionStyle: rc(
                "PillarsInsertionStyle",
                PillarsInsertionStyle.Rows,
            ),
            rotateLayout: rc("PillarsRotateLayout", false),
            insertInActive: rc("PillarsInsertInActive", false),
        };
        this.pagerSettings = {
            pageWidth: rc("PagerPageWidth", 0.15),
            swapInsertSide: rc("PagerSwapInsertSide", false),
            rotateLayout: rc("PagerRotateLayout", false),
        };
        this.scrollingSettings = {
            columnWidth: rc("ScrollingColumnWidth", 0.5),
            scroller: rc("ScrollingScroller", ScrollingScroller.Lazy),
            centerWhenFits: rc("ScrollingCenterWhenFits", false),
            alwaysCenterSingleColumn: rc(
                "ScrollingAlwaysCenterSingleColumn",
                false,
            ),
            maximizeSingleColumn: rc("ScrollingMaximizeSingleColumn", false),
            presetWidths: rc("ScrollingPresetWidths", "33.333%, 50%, 66.667%"),
            columnWidthStep: rc("ScrollingColumnWidthStep", 0.1),
            windowHeightStep: rc("ScrollingWindowHeightStep", 0.1),
            manualScrollStep: rc("ScrollingManualScrollStep", 200),
        };

        this.ultrawideSingleWindow = rc("UltrawideSingleWindow", false);
        this.ultrawideOnly = rc("UltrawideOnly", true);
        this.ultrawideSingleWindowWidth = rc("UltrawideSingleWindowWidth", 0.6);
        this.ultrawideSingleWindowPosition = rc(
            "UltrawideSingleWindowPosition",
            UltrawidePosition.Center,
        );

        this.rawRegex = rc("RawRegex", false);
        let ignoreWindowClasses = rc(
            "IgnoreWindowClasses",
            "krunner, yakuake, kded, polkit, plasmashell, xwaylandvideobridge",
        );
        let ignoreWindowCaptions = rc("IgnoreWindowCaptions", "");
        let untileWindowClasses = rc("UntileWindowClasses", "");
        let untileWindowCaptions = rc("UntileWindowCaptions", "");
        if (!this.rawRegex) {
            ignoreWindowClasses = "^" + commaRegex(ignoreWindowClasses) + "$";
            ignoreWindowCaptions = "^" + commaRegex(ignoreWindowCaptions) + "$";
            untileWindowClasses = "^" + commaRegex(untileWindowClasses) + "$";
            untileWindowCaptions = "^" + commaRegex(untileWindowCaptions) + "$";
        }
        this.ignoreWindowClasses = new RegExp(ignoreWindowClasses);
        this.ignoreWindowCaptions = new RegExp(ignoreWindowCaptions);
        this.untileWindowClasses = new RegExp(untileWindowClasses);
        this.untileWindowCaptions = new RegExp(untileWindowCaptions);
        this.windowRules = parseWindowRules(
            rc("WindowRules", "[]"),
            this.rawRegex,
        );

        this.borders = rc("Borders", Borders.All);
        this.tiledWindowsBelow = rc("TiledWindowsBelow", true);
        this.mouseFollowsFocus = rc("MouseFollowsFocus", false);
        this.mouseFollowsFocusDelay = rc("MouseFollowsFocusDelay", 50);
        this.mouseFollowsFocusIgnoreEffects = rc(
            "MouseFollowsFocusIgnoreEffects",
            "betteroverview",
        )
            .split(",")
            .map((x: string) => x.trim())
            .filter(Boolean);
        this.tilePopups = rc("TilePopups", false);
        this.windowDragPolicy = rc("WindowDragPolicy", DragPolicy.Tiled);
        this.dragRetilePoint = rc("DragRetilePoint", DragRetilePoint.Mouse);
    }

    get tileGap(): number {
        return fileSettingsObj?.tileGap ?? this.kwinTileGap;
    }

    get floatingWindowWidth(): number {
        return (
            fileSettingsObj?.floatingWindowWidth ?? this.kwinFloatingWindowWidth
        );
    }

    get floatingWindowHeight(): number {
        return (
            fileSettingsObj?.floatingWindowHeight ??
            this.kwinFloatingWindowHeight
        );
    }

    engineForDesktop(desktop: VirtualDesktop): TilingEngineType {
        return (
            this.enginesByDesktopName.get(desktop.name.trim().toLowerCase()) ??
            this.enginesByDesktopNumber.get(desktop.x11DesktopNumber) ??
            this.defaultEngine
        );
    }

    windowRuleFor(
        resourceClass: string,
        caption: string,
    ): WindowRule | undefined {
        return matchWindowRule(this.windowRules, resourceClass, caption);
    }
}

export function matchWindowRule(
    rules: WindowRule[],
    resourceClass: string,
    caption: string,
): WindowRule | undefined {
    for (const rule of rules) {
        if (rule.class !== undefined && !rule.class.test(resourceClass)) {
            continue;
        }
        if (rule.caption !== undefined && !rule.caption.test(caption)) {
            continue;
        }
        return rule;
    }
    return undefined;
}

export function compileWindowRule(
    classStr: string | undefined,
    captionStr: string | undefined,
    float: boolean | undefined,
    scratchpad: boolean | undefined,
    size: string | undefined,
    rawRegex: boolean,
): WindowRule | undefined {
    const rule: WindowRule = {};
    try {
        if (classStr !== undefined) {
            rule.class = new RegExp(
                rawRegex ? classStr : "^(?:" + classStr + ")$",
            );
        }
        if (captionStr !== undefined) {
            rule.caption = new RegExp(
                rawRegex ? captionStr : "^(?:" + captionStr + ")$",
            );
        }
    } catch (err) {
        return undefined;
    }
    if (rule.class === undefined && rule.caption === undefined) {
        return undefined;
    }
    if (float !== undefined) {
        rule.float = float;
    }
    if (scratchpad !== undefined) {
        rule.scratchpad = scratchpad;
    }
    if (size !== undefined) {
        const m = size.match(/^(\d+)x(\d+)$/);
        if (m !== null) {
            rule.size = {
                width: parseInt(m[1]),
                height: parseInt(m[2]),
            };
        }
    }
    return rule;
}

const engineNames: Record<string, TilingEngineType> = {
    btree: TilingEngineType.BTree,
    binarytree: TilingEngineType.BTree,
    half: TilingEngineType.Half,
    threecolumn: TilingEngineType.ThreeColumn,
    pillars: TilingEngineType.Pillars,
    pager: TilingEngineType.Pager,
    kwin: TilingEngineType.KWin,
    scrolling: TilingEngineType.Scrolling,
};

export interface DesktopEngineMaps {
    byName: Map<string, TilingEngineType>;
    byNumber: Map<number, TilingEngineType>;
}

// keys match x11DesktopNumber when numeric, the desktop name otherwise (names
// win when both match); values are engine names or numeric engine values
export function parseDesktopEngines(entries: Iterable<[string, string]>): {
    maps: DesktopEngineMaps;
    invalid: string[];
} {
    const byName = new Map<string, TilingEngineType>();
    const byNumber = new Map<number, TilingEngineType>();
    const invalid: string[] = [];
    for (const [rawKey, value] of entries) {
        const key = rawKey.trim();
        const engineKey = value.trim().toLowerCase();
        let engine: TilingEngineType | undefined = engineNames[engineKey];
        if (engine === undefined && /^\d+$/.test(engineKey)) {
            const n = parseInt(engineKey);
            if (n < TilingEngineType._Loop) {
                engine = n;
            }
        }
        if (engine === undefined || key.length === 0) {
            invalid.push(rawKey.trim());
            continue;
        }
        if (/^\d+$/.test(key)) {
            byNumber.set(parseInt(key), engine);
        } else {
            byName.set(key.toLowerCase(), engine);
        }
    }
    return { maps: { byName: byName, byNumber: byNumber }, invalid: invalid };
}

function parseEngineForDesktops(raw: string): DesktopEngineMaps {
    const entries: [string, string][] = [];
    for (const token of raw.split(",")) {
        const sep = token.lastIndexOf(":");
        if (sep === -1) {
            continue;
        }
        entries.push([token.slice(0, sep), token.slice(sep + 1)]);
    }
    return parseDesktopEngines(entries).maps;
}

function parseWindowRules(raw: string, rawRegex: boolean): WindowRule[] {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch (e) {
        return [];
    }
    if (!Array.isArray(parsed)) {
        return [];
    }
    const rules: WindowRule[] = [];
    for (const entry of parsed) {
        if (entry === null || typeof entry !== "object") {
            continue;
        }
        const e = entry as Record<string, unknown>;
        const rule = compileWindowRule(
            typeof e["class"] === "string" ? e["class"] : undefined,
            typeof e["caption"] === "string" ? e["caption"] : undefined,
            typeof e["float"] === "boolean" ? e["float"] : undefined,
            typeof e["scratchpad"] === "boolean" ? e["scratchpad"] : undefined,
            typeof e["size"] === "string" ? e["size"] : undefined,
            rawRegex,
        );
        if (rule !== undefined) {
            rules.push(rule);
        }
    }
    return rules;
}

function commaRegex(str: string): string {
    const pattern = str
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .join("|");
    // An empty pattern would become /^$/, matching windows with empty initial metadata.
    return pattern || "(?!)";
}
