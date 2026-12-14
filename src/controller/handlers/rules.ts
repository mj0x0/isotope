import { config, console, controller as ctrl } from "..";
import { WindowRule, compileWindowRule } from "../config";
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
        const sections = parsed as Record<string, unknown>;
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
            const rule = compileWindowRule(
                classStr,
                captionStr,
                float,
                entries["size"],
                config().rawRegex,
            );
            if (rule !== undefined) {
                rules.push(rule);
            }
        }
        ctrl().rulesChanged(rules);
        console().log("rules file:", rules.length, "rule(s)");
    }
}
