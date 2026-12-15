// Port of kiri's LazyScroller flow (src/tests/flows/lazyScroller.ts),
// adapted: column widths come from ScrollingColumnWidth instead of the client
// frame, centerWhenFits is off by default here (kiri's EdgeClamper default is
// on), and focus moves through Polonium's activateLeft/activateRight
// shortcuts instead of kiri's focus-N actions.

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";
import { rectRight } from "../mocks";

tests.register("LazyScroller", 10, () => {
    const h = init();
    const width = h.columnWidth(0.5);

    const [client1] = h.open();
    Assert.grid(width, [[client1]], false);
    Assert.equal(client1.getActualFrameGeometry().x, h.tilingArea.x);

    const [client2] = h.open();
    Assert.grid(width, [[client1], [client2]], false);
    Assert.equal(client1.getActualFrameGeometry().x, h.tilingArea.x);

    const [client3] = h.open();
    Assert.grid(width, [[client1], [client2], [client3]], false);
    Assert.equal(
        rectRight(client3.getActualFrameGeometry()),
        rectRight(h.tilingArea),
    );

    // a column that is already fully visible leaves the view alone
    h.activate(client2);
    Assert.grid(width, [[client1], [client2], [client3]], false);
    Assert.equal(
        rectRight(client3.getActualFrameGeometry()),
        rectRight(h.tilingArea),
    );

    // focusing an off-screen column on the left scrolls it to the left edge
    h.fire("activateLeft");
    Assert.equal(h.workspace.activeWindow, client1);
    Assert.grid(width, [[client1], [client2], [client3]], false);
    Assert.equal(client1.getActualFrameGeometry().x, h.tilingArea.x);

    // walking right: the visible neighbor does not move the view, the
    // off-screen one is scrolled in at the right edge
    h.fire("activateRight");
    Assert.equal(h.workspace.activeWindow, client2);
    Assert.equal(client1.getActualFrameGeometry().x, h.tilingArea.x);

    h.fire("activateRight");
    Assert.equal(h.workspace.activeWindow, client3);
    Assert.equal(
        rectRight(client3.getActualFrameGeometry()),
        rectRight(h.tilingArea),
    );
});

tests.register(
    "Lazy view offset survives focus between visible columns",
    10,
    () => {
        const h = init();
        const [, , c, d] = h.open(300, 300, 300, 300);
        h.activate(d); // view right-aligned on d
        const before = h.xs([c, d]);
        h.activate(c); // fully visible: no scrolling
        Assert.equalArrays(h.xs([c, d]), before);
        h.activate(d);
        Assert.equalArrays(h.xs([c, d]), before);
    },
);
