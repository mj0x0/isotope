// Full-screen and maximized windows stay tiled: the vendored Window skips
// arranging them (skipArrange), re-asserts the mode while they are focused
// (reMaximize), and gives the exact slot back on leave (kiri
// flows/viewRestore.ts and flows/maximization.ts, adapted to tileFullScreen
// and tileMaximized being hardcoded off in this port).

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";
import { rectEquals, screen } from "../mocks";

tests.register("Full-screen round trip gives the slot back", 20, () => {
    const h = init();
    const width = h.columnWidth(0.5);
    const [a, b, c] = h.open(300, 300, 300);
    h.activate(b);
    const before = h.frames([a, b, c]);

    b.fullScreen = true;
    h.settle();
    Assert.assert(b.fullScreen);
    Assert.equalRects(b.getActualFrameGeometry(), screen);
    Assert.equal(b.keepAbove, true, {
        message: "fullscreen windows go above the shell",
    });

    b.fullScreen = false;
    h.settle();
    Assert.assert(!b.fullScreen);
    Assert.equal(b.keepAbove, false);
    [a, b, c].forEach((client, i) =>
        Assert.equalRects(client.getActualFrameGeometry(), before[i], {
            message: `window ${i} is back`,
        }),
    );
    Assert.grid(width, [[a], [b], [c]], false);
});

tests.register("Maximize round trip gives the slot back", 20, () => {
    const h = init();
    const [a, b, c] = h.open(300, 300, 300);
    h.activate(b);
    const before = h.frames([a, b, c]);

    b.setMaximize(true, true);
    h.settle();
    Assert.equalRects(b.getActualFrameGeometry(), screen);
    Assert.equalRects(a.getActualFrameGeometry(), before[0], {
        message: "a maximized window does not rearrange its neighbours",
    });
    Assert.equalRects(c.getActualFrameGeometry(), before[2]);

    b.setMaximize(false, false);
    h.settle();
    [a, b, c].forEach((client, i) =>
        Assert.equalRects(client.getActualFrameGeometry(), before[i], {
            message: `window ${i} is back`,
        }),
    );
});

tests.register("A focused full-screen window survives rearranges", 20, () => {
    const h = init();
    const width = h.columnWidth(0.5);
    const [a, b, c] = h.open(300, 300, 300);
    h.activate(b);

    b.fullScreen = true;
    h.settle();
    Assert.equalRects(b.getActualFrameGeometry(), screen);

    // closing an unfocused column rearranges the strip; skipArrange and
    // reMaximize keep the focused window full-screen through it
    h.close(c);
    Assert.assert(b.fullScreen, {
        message: "the rearrange must not kick the window out of full-screen",
    });
    Assert.equalRects(b.getActualFrameGeometry(), screen);

    b.fullScreen = false;
    h.settle();
    Assert.grid(width, [[a], [b]], false);
});

tests.register("A focused maximized window survives rearranges", 20, () => {
    const h = init();
    const width = h.columnWidth(0.5);
    const [a, b, c] = h.open(300, 300, 300);
    h.activate(b);

    b.setMaximize(true, true);
    h.settle();
    Assert.equalRects(b.getActualFrameGeometry(), screen);

    h.close(c);
    Assert.assert(b.maximizedVertically && b.maximizedHorizontally, {
        message: "the rearrange must not unmaximize the window",
    });
    Assert.equalRects(b.getActualFrameGeometry(), screen);

    b.setMaximize(false, false);
    h.settle();
    Assert.grid(width, [[a], [b]], false);
});

tests.register("View offset is restored after a full-screen trip", 10, () => {
    const h = init();
    const clients = h.open(300, 300, 300, 300, 300, 300);
    h.activate(clients[0]);
    h.activate(clients[4]); // far-scrolled: the view is right-aligned on it
    const before = h.xs(clients);
    Assert.fullyVisible(clients[4].getActualFrameGeometry());

    clients[4].fullScreen = true;
    h.settle();
    Assert.equalRects(clients[4].getActualFrameGeometry(), screen);

    clients[4].fullScreen = false;
    h.settle();
    Assert.equal(h.workspace.activeWindow, clients[4]);
    Assert.equalArrays(h.xs(clients), before, {
        message: "the view is back where it was",
    });
});

tests.register("View offset is restored after unmaximizing", 10, () => {
    const h = init();
    const clients = h.open(300, 300, 300, 300, 300, 300);
    h.activate(clients[0]);
    h.activate(clients[4]);
    const before = h.xs(clients);
    clients[4].setMaximize(true, true);
    h.settle();
    clients[4].setMaximize(false, false);
    h.settle();
    Assert.equalArrays(h.xs(clients), before);
});

tests.register(
    "View offset is not restored when the focus moved away",
    10,
    () => {
        const h = init();
        const clients = h.open(300, 300, 300, 300, 300, 300);
        h.activate(clients[0]);
        h.activate(clients[4]);
        clients[4].fullScreen = true;
        h.settle();
        // the focus leaves and comes back: niri forgets the stored offset
        h.activate(clients[1]);
        h.activate(clients[4]);
        clients[4].fullScreen = false;
        h.settle();
        Assert.equal(h.workspace.activeWindow, clients[4]);
        Assert.fullyVisible(clients[4].getActualFrameGeometry());
    },
);

tests.register(
    "Full-screen legs only ask for the slot or the screen",
    10,
    () => {
        // Polonium's fullscreen toggle workaround (setWindowProperties false,
        // then true + keepAbove) makes the strip re-place the window in between,
        // so an entering leg may also see slot-sized assignments - but never an
        // arbitrary size
        const h = init();
        const [, b] = h.open(300, 300, 300);
        h.activate(b);
        const slot = b.getActualFrameGeometry().clone();

        b.assignedGeometries = [];
        b.fullScreen = true;
        h.settle();
        const entering = [...b.assignedGeometries];
        Assert.assert(
            entering.every((r) => rectEquals(r, screen) || rectEquals(r, slot)),
            {
                message:
                    "entering full-screen handed the client a stray size: " +
                    entering.join(", "),
            },
        );

        b.assignedGeometries = [];
        b.fullScreen = false;
        h.settle();
        const leaving = b.assignedGeometries;
        Assert.assert(
            leaving.every((r) => rectEquals(r, slot)),
            {
                message:
                    "leaving full-screen must only ask for the slot: " +
                    leaving.join(", "),
            },
        );
        Assert.equalRects(b.getActualFrameGeometry(), slot);
    },
);
