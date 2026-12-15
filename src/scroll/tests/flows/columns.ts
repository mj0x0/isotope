// Column width behavior: the strip never squeezes existing columns to make
// room, and a window's min/max size binds its column.

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";
import { MockKwinClient, MockQmlRect, MockQmlSize, rectRight } from "../mocks";

tests.register("Columns are never squeezed by new windows", 10, () => {
    const h = init();
    const width = h.columnWidth(0.5);

    const [a] = h.open();
    Assert.grid(width, [[a]], false);
    Assert.equal(a.getActualFrameGeometry().x, h.tilingArea.x);

    const [b] = h.open();
    Assert.grid(width, [[a], [b]], false);
    Assert.equal(a.getActualFrameGeometry().x, h.tilingArea.x);

    const [c] = h.open();
    // the new column is scrolled in, nobody shrinks
    Assert.grid(width, [[a], [b], [c]], false);
    Assert.equal(
        rectRight(c.getActualFrameGeometry()),
        rectRight(h.tilingArea),
    );
    Assert.notFullyVisible(a.getActualFrameGeometry());
    for (const client of [a, b, c]) {
        Assert.equal(client.getActualFrameGeometry().width, width);
    }
});

tests.register("A window's min width binds its column", 5, () => {
    const h = init();
    const client = new MockKwinClient(new MockQmlRect(10, 10, 300, 300));
    client.minSize = new MockQmlSize(500, 100);
    h.workspace.createWindows(client);
    h.settle();
    Assert.equal(client.getActualFrameGeometry().width, 500);
});

tests.register("A window's max width binds its column", 5, () => {
    const h = init();
    const client = new MockKwinClient(new MockQmlRect(10, 10, 300, 300));
    client.maxSize = new MockQmlSize(250, 9999);
    h.workspace.createWindows(client);
    h.settle();
    Assert.equal(client.getActualFrameGeometry().width, 250);
});
