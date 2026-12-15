// Preset width cycling through Polonium's cycleColumnWidth shortcut (kiri
// flows/presetWidths.ts, adapted: one forward binding, widths come from
// ScrollingPresetWidths / engine settings / the fallback).

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";

// kiri's PresetWidths math: floor((area + gap) * ratio - gap)
function preset(
    h: { tilingArea: { width: number }; gap: number },
    ratio: number,
) {
    return Math.floor((h.tilingArea.width + h.gap) * ratio - h.gap);
}

tests.register("Preset widths default cycle", 10, () => {
    const h = init();
    const [client] = h.open();
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.5));

    // from a non-preset start, forwards goes to the first wider preset
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.66667));
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.33333));
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.5));
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.66667));
    Assert.equal(client.getActualFrameGeometry().x, h.tilingArea.x);
});

tests.register("Preset widths from the KCM config", 10, () => {
    const h = init({ ScrollingPresetWidths: "25%, 50%, 75%" });
    const [client] = h.open();
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.75));
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.25));
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.5));
});

tests.register("Invalid preset widths fall back to the default", 10, () => {
    const h = init({ ScrollingPresetWidths: "garbage" });
    const [client] = h.open();
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.66667));
    Assert.assert(
        h.logLines.some((line) => line.includes("invalid preset widths")),
        { message: "the fallback is logged" },
    );
});

tests.register("Engine settings override presets until reset", 10, () => {
    const h = init();
    const [client] = h.open();

    h.saveEngineSettings({ presetWidths: "100px, 200px" });
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, 100);
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, 200);

    // a KCM reload does not touch an overridden display
    h.reload((conf) => {
        conf.ScrollingPresetWidths = "25%, 50%, 75%";
    });
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, 100);

    // reset returns to the config defaults
    h.resetEngineSettings();
    h.fire("cycleColumnWidth");
    Assert.equal(client.getActualFrameGeometry().width, preset(h, 0.25));
});
