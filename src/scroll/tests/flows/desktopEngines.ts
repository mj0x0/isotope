// The rules file's [desktops] section pins engines per desktop: it beats
// kwinrc EngineForDesktops, applies live on file edits (kind swaps re-adopt
// the open windows), and invalid entries are skipped with a warning.

import { tests } from "../runner";
import * as Assert from "../assert";
import { init, Harness } from "../harness";
import { TilingEngineType } from "../../../engine";
import { MockKwinClient, rectRight } from "../mocks";

// three scrolling columns: all full height, chained left to right
function assertStrip(h: Harness, clients: MockKwinClient[]): void {
    const width = h.columnWidth(0.5);
    const columns = h.byX(clients);
    for (const [index, column] of columns.entries()) {
        const frame = column.getActualFrameGeometry();
        Assert.equal(frame.y, h.tilingArea.y, {
            message: `column ${index} starts at the top`,
        });
        Assert.equal(frame.height, h.tilingArea.height, {
            message: `column ${index} is full height`,
        });
        Assert.equal(frame.width, width, {
            message: `column ${index} has the configured width`,
        });
        if (index > 0) {
            const previous = columns[index - 1].getActualFrameGeometry();
            Assert.equal(frame.x, previous.x + width + h.gap, {
                message: `column ${index} sits next in the strip`,
            });
        }
    }
    Assert.assert(
        columns.some((column) => {
            const frame = column.getActualFrameGeometry();
            return (
                frame.x >= h.tilingArea.x &&
                rectRight(frame) <= rectRight(h.tilingArea)
            );
        }),
        { message: "the strip is anchored on the screen" },
    );
}

// the btree layout for three windows: one full-height half, the other half
// split in two - unmistakably a tree, never a strip
function assertTree(h: Harness, clients: MockKwinClient[]): void {
    const area = h.tilingArea;
    const halfWidth = (area.width - h.gap) / 2;
    const halfHeight = (area.height - h.gap) / 2;
    const expected = [
        `(${area.x} ${area.y} ${halfWidth} ${halfHeight})`,
        `(${area.x} ${area.y + halfHeight + h.gap} ${halfWidth} ${halfHeight})`,
        `(${area.x + halfWidth + h.gap} ${area.y} ${halfWidth} ${area.height})`,
    ];
    const actual = h
        .frames(clients)
        .map((frame) => String(frame))
        .sort();
    Assert.equalArrays(actual, expected.sort(), {
        message: "windows form the btree layout",
    });
}

tests.register("desktops file entry pins by number at startup", 10, () => {
    const h = init({ DefaultEngine: TilingEngineType.BTree });
    h.rulesFile({ desktops: { "1": "scrolling" } });

    assertStrip(h, h.open(300, 300, 300));

    h.workspace.currentDesktop = h.workspace.desktops[1];
    h.settle();
    assertTree(h, h.open(300, 300, 300));
});

tests.register("desktops file name entry beats a number entry", 10, () => {
    const h = init({ DefaultEngine: TilingEngineType.BTree });
    h.rulesFile({ desktops: { "desktop 2": "scrolling", "2": "btree" } });

    h.workspace.currentDesktop = h.workspace.desktops[1];
    h.settle();
    assertStrip(h, h.open(300, 300, 300));
});

tests.register("desktops file entry beats kwinrc EngineForDesktops", 10, () => {
    const h = init({
        DefaultEngine: TilingEngineType.BTree,
        EngineForDesktops: "1:half, 2:scrolling",
    });
    h.rulesFile({ desktops: { "1": "scrolling" } });

    assertStrip(h, h.open(300, 300, 300));

    // a desktop without a file entry keeps its kwinrc engine
    h.workspace.currentDesktop = h.workspace.desktops[1];
    h.settle();
    assertStrip(h, h.open(300, 300, 300));
});

tests.register("live desktops edit swaps the engine kind both ways", 10, () => {
    const h = init({ DefaultEngine: TilingEngineType.BTree });
    const clients = h.open(300, 300, 300);
    assertTree(h, clients);

    // a numeric engine value works like in kwinrc; 6 is scrolling
    h.rulesFile({ desktops: { "1": "6" } });
    assertStrip(h, clients);

    h.rulesFile({});
    assertTree(h, clients);
});

tests.register("invalid desktops entry is skipped with a warning", 10, () => {
    const h = init();
    const clients = h.open(300, 300);
    const before = h.frames(clients).map((frame) => String(frame));

    h.rulesFile({ desktops: { "1": "quantum" } });

    Assert.equalArrays(
        h.frames(clients).map((frame) => String(frame)),
        before,
        { message: "the desktop keeps its previous engine" },
    );
    Assert.assert(
        h.logLines.some((line) =>
            line.includes("invalid desktop engine entries"),
        ),
        { message: "the invalid entry is warned about" },
    );
});
