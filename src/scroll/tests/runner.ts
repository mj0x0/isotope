// GPL-3.0. Vendored from kiri @ 6cec2ee src/tests/utils/TestRunner.ts,
// adapted: seeds the mock rng per iteration so a failure replays, catches
// AssertionError instead of exiting mid-run, and dumps the controller log.

import { resetRunLog, runLog, seedRandom } from "./mocks";
import { lastLogLines } from "./harness";

// the repo tsconfig has no node types; the runner only runs under node
declare const process: { argv: string[]; exitCode?: number };
declare const console: {
    log: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
};

interface Test {
    name: string;
    count: number;
    f: () => void;
}

function hashName(name: string): number {
    let hash = 2166136261;
    for (let i = 0; i < name.length; i++) {
        hash ^= name.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

class TestRunner {
    private readonly tests: Test[] = [];

    public register(name: string, count: number, f: () => void): void {
        this.tests.push({ name: name, count: count, f: f });
    }

    public run(): void {
        const nameRegexp = new RegExp(process.argv[2] ?? "");
        let ran = 0;
        let failed = 0;
        for (const test of this.tests) {
            if (!nameRegexp.test(test.name)) {
                continue;
            }
            console.log("Running test " + test.name);
            ran++;
            for (let i = 0; i < test.count; i++) {
                const seed = (hashName(test.name) ^ i) >>> 0;
                seedRandom(seed);
                resetRunLog();
                try {
                    test.f();
                } catch (e) {
                    failed++;
                    console.error(
                        `FAILED: ${test.name} (iteration ${i}, seed ${seed})`,
                    );
                    console.error(
                        e instanceof Error ? (e.stack ?? e.message) : e,
                    );
                    console.error("Random branches:");
                    for (const line of runLog) {
                        console.error("    " + line);
                    }
                    console.error("Controller log tail:");
                    for (const line of lastLogLines().slice(-20)) {
                        console.error("    " + line);
                    }
                    break;
                }
            }
        }
        console.log(
            failed === 0
                ? `All ${ran} tests passed`
                : `${failed} of ${ran} tests FAILED`,
        );
        process.exitCode = failed === 0 ? 0 : 1;
    }
}

export const tests = new TestRunner();
