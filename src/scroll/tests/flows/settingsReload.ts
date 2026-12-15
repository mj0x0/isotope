// Live config reload: buildProfile rebuilds on Config identity, so gap
// changes apply to the open strip while column widths only affect new
// windows.

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";
import { rectRight } from "../mocks";

tests.register("TileGap reload spaces new placements only", 10, () => {
    // column x positions bake the gap in when a column is added or moved
    // (Grid.columnsSetX); a reload alone does not re-space the open strip
    const h = init();
    const width = h.columnWidth(0.5);
    const [a, b] = h.open(300, 300);
    Assert.equal(b.getActualFrameGeometry().x, width + h.gap);

    h.reload((conf) => {
        conf.TileGap = 10;
    });
    Assert.equal(a.getActualFrameGeometry().width, width, {
        message: "existing column widths stay",
    });
    Assert.equal(b.getActualFrameGeometry().x, width + h.gap, {
        message: "the strip keeps its old spacing until columns move",
    });

    const [c] = h.open();
    Assert.equal(
        c.getActualFrameGeometry().width,
        Math.floor((h.tilingArea.width + 10) * 0.5 - 10),
        { message: "a new column is sized with the new gap" },
    );
    Assert.equal(
        c.getActualFrameGeometry().x - rectRight(b.getActualFrameGeometry()),
        10,
        { message: "a new column is spaced with the new gap" },
    );
});

tests.register(
    "ScrollingColumnWidth reload affects new windows only",
    10,
    () => {
        const h = init();
        const width = h.columnWidth(0.5);
        const [a, b] = h.open(300, 300);

        h.reload((conf) => {
            conf.ScrollingColumnWidth = 0.25;
        });
        Assert.equal(a.getActualFrameGeometry().width, width);
        Assert.equal(b.getActualFrameGeometry().width, width);

        const [c] = h.open();
        Assert.equal(c.getActualFrameGeometry().width, h.columnWidth(0.25));
        Assert.equal(a.getActualFrameGeometry().width, width);
    },
);
