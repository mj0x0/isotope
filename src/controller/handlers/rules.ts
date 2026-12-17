import { config, console, controller as ctrl } from "..";
import {
    SettingsFileConfig,
    WindowRule,
    compileWindowRule,
    parseDesktopEngines,
} from "../config";
import { Rules as RulesQml } from "../../extern";

export class RulesHandler {
    private lastDump: string | null = null;

    constructor(rulesQml: RulesQml) {
        rulesQml.loaded.connect(this.loaded.bind(this));
        rulesQml.unavailable.connect(() => {
            console().warn(
                "rules file unavailable (no plasmashell); kwinrc WindowRules only",
            );
        });
        rulesQml.load();
    }

    private loaded(json: string) {
        this.lastDump = json;
        this.apply();
    }

    // RawRegex may have changed
    reparse() {
        if (this.lastDump !== null) {
            this.apply();
        }
    }

    private apply() {
        let parsed: unknown;
        try {
            parsed = JSON.parse(this.lastDump!);
        } catch (e) {
            console().warn(
                "rules file: unreadable dump, keeping previous rules",
            );
            return;
        }
        if (
            parsed === null ||
            typeof parsed !== "object" ||
            Array.isArray(parsed)
        ) {
            console().warn(
                "rules file: unreadable dump, keeping previous rules",
            );
            return;
        }
        const dump = parsed as Record<string, unknown>;
        const sections = asSection(dump["rules"]);
        const rules: WindowRule[] = [];
        // object order is the dump's enumeration order - alphabetical from kconfig
        for (const name of Object.keys(sections)) {
            const section = sections[name];
            if (section === null || typeof section !== "object") {
                continue;
            }
            const entries = section as Record<string, string>;
            const matchCaption = entries["match"] === "caption";
            const classStr =
                entries["class"] ?? (matchCaption ? undefined : name);
            const captionStr =
                entries["caption"] ?? (matchCaption ? name : undefined);
            const float =
                entries["float"] === "true"
                    ? true
                    : entries["float"] === "false"
                      ? false
                      : undefined;
            const scratchpad =
                entries["scratchpad"] === "true"
                    ? true
                    : entries["scratchpad"] === "false"
                      ? false
                      : undefined;
            const rule = compileWindowRule(
                classStr,
                captionStr,
                float,
                scratchpad,
                entries["size"],
                config().rawRegex,
            );
            if (rule !== undefined) {
                rules.push(rule);
            }
        }
        ctrl().rulesChanged(rules);

        const desktops = asSection(dump["desktops"]);
        const entries: [string, string][] = [];
        for (const key of Object.keys(desktops)) {
            entries.push([key, String(desktops[key])]);
        }
        const parsedEngines = parseDesktopEngines(entries);
        if (parsedEngines.invalid.length > 0) {
            console().warn(
                "rules file: invalid desktop engine entries skipped:",
                parsedEngines.invalid.join(", "),
            );
        }
        ctrl().desktopEnginesChanged(parsedEngines.maps);

        ctrl().settingsChanged(parseSettings(asSection(dump["settings"])));

        const engineCount =
            parsedEngines.maps.byName.size + parsedEngines.maps.byNumber.size;
        console().log(
            "rules file:",
            rules.length,
            "rule(s),",
            engineCount,
            "desktop engine(s)",
        );
    }
}

function parseSettings(section: Record<string, unknown>): SettingsFileConfig {
    const settings: SettingsFileConfig = {};
    const gap = String(section["tilegap"] ?? "").trim();
    if (/^\d+$/.test(gap)) {
        settings.tileGap = parseInt(gap);
    } else if (section["tilegap"] !== undefined) {
        console().warn("rules file: invalid tilegap:", gap);
    }
    const size = String(section["floatingsize"] ?? "").trim();
    const m = size.match(/^(\d+)x(\d+)$/);
    if (m !== null) {
        settings.floatingWindowWidth = parseInt(m[1]);
        settings.floatingWindowHeight = parseInt(m[2]);
    } else if (section["floatingsize"] !== undefined) {
        console().warn("rules file: invalid floatingsize:", size);
    }
    return settings;
}

function asSection(value: unknown): Record<string, unknown> {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        return {};
    }
    return value as Record<string, unknown>;
}
