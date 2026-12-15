// Live config reload: buildProfile rebuilds on Config identity, so gap
// changes apply to the open strip while column widths only affect new
// windows; margins follow the gap and re-anchor the open strip live.

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";
import { rectRight } from "../mocks";

tests.register("TileGap reload re-spaces the strip via margins", 10, () => {
    // margins follow TileGap, so a reload changes the tiling area; the area
    // change re-anchors the strip (Grid.columnsSetX) with the new gap
    const h = init();
    const width = h.columnWidth(0.5);
    const [a, b] = h.open(300, 300);
    Assert.equal(b.getActualFrameGeometry().x, h.tilingArea.x + width + h.gap);

    const ng = 10;
    const screenRight = h.tilingArea.x + h.tilingArea.width + h.gap;
    const screenBottom = h.tilingArea.y + h.tilingArea.height + h.gap;
    h.reload((conf) => {
        conf.TileGap = ng;
    });
    const ga = a.getActualFrameGeometry();
    const gb = b.getActualFrameGeometry();
    Assert.equal(ga.width, width, { message: "existing column widths stay" });
    Assert.equal(ga.y, h.tilingArea.y - h.gap + ng, {
        message: "new top margin applies live",
    });
    Assert.equal(ga.height, screenBottom - ng - ga.y, {
        message: "new bottom margin applies live",
    });
    Assert.equal(gb.x - rectRight(ga), ng, {
        message: "existing columns re-space with the new gap",
    });
    Assert.equal(rectRight(gb), screenRight - ng, {
        message: "the view re-clamps to keep the focused column flush",
    });

    const newArea = h.tilingArea.width + 2 * h.gap - 2 * ng;
    const [c] = h.open();
    Assert.equal(
        c.getActualFrameGeometry().width,
        Math.floor((newArea + ng) * 0.5 - ng),
        { message: "a new column is sized with the new gap" },
    );
    Assert.equal(
        c.getActualFrameGeometry().x - rectRight(b.getActualFrameGeometry()),
        ng,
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
