// The rules file's [general] section: tilegap= and floatsize= beat the kwinrc
// TileGap and FloatingWindowWidth/Height, apply live on file edits, and fall
// back to kwinrc when removed.

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";
import { TilingEngineType } from "../../../engine";
import { screen } from "../mocks";

tests.register("file tilegap spaces the strip live", 10, () => {
    const h = init({ TileGap: 8 });
    const [c] = h.open(300);
    Assert.equal(c.getActualFrameGeometry().y, 8, {
        message: "kwinrc gap before any file entry",
    });

    h.rulesFile({ general: { tilegap: "20" } });
    let frame = c.getActualFrameGeometry();
    Assert.equal(frame.y, 20, { message: "file gap margins the strip" });
    Assert.equal(frame.height, screen.height - 40, {
        message: "file gap sets the column height",
    });

    h.rulesFile({});
    frame = c.getActualFrameGeometry();
    Assert.equal(frame.y, 8, { message: "removed entry falls back to kwinrc" });
    Assert.equal(frame.height, screen.height - 16);
});

tests.register("file tilegap respaces a tiled engine", 10, () => {
    const h = init({ DefaultEngine: TilingEngineType.BTree });
    const [c] = h.open(300);

    h.rulesFile({ general: { tilegap: "20" } });
    Assert.rect(
        c.getActualFrameGeometry(),
        20,
        20,
        screen.width - 40,
        screen.height - 40,
        { message: "tile padding follows the file gap" },
    );
});

tests.register("file floatsize sizes unruled floats", 10, () => {
    const h = init();
    h.rulesFile({
        rules: { app: { float: "true" } },
        general: { floatsize: "400x300" },
    });

    const [c] = h.open(300);
    Assert.rect(c.getActualFrameGeometry(), 200, 150, 400, 300, {
        message: "the file float size centres the float",
    });
});

tests.register("rule size beats the file floatsize", 10, () => {
    const h = init();
    h.rulesFile({
        rules: { app: { float: "true", size: "200x100" } },
        general: { floatsize: "400x300" },
    });

    const [c] = h.open(300);
    Assert.rect(c.getActualFrameGeometry(), 300, 250, 200, 100);
});

tests.register("floatsize falls back to kwinrc", 10, () => {
    const h = init({ FloatingWindowWidth: 500, FloatingWindowHeight: 200 });
    h.rulesFile({ rules: { app: { float: "true" } } });

    const [c] = h.open(300);
    Assert.rect(c.getActualFrameGeometry(), 150, 200, 500, 200);
});

tests.register("invalid general entries are warned and skipped", 10, () => {
    const h = init();
    const [c] = h.open(300);
    const before = String(c.getActualFrameGeometry());

    h.rulesFile({ general: { tilegap: "wide", floatsize: "big" } });

    Assert.equal(String(c.getActualFrameGeometry()), before, {
        message: "the gap keeps its kwinrc value",
    });
    Assert.assert(
        h.logLines.some((line) => line.includes("invalid tilegap")),
        { message: "the invalid gap is warned about" },
    );
    Assert.assert(
        h.logLines.some((line) => line.includes("invalid floatsize")),
        { message: "the invalid float size is warned about" },
    );
});
