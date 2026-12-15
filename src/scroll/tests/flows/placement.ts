// New windows open as a column right of the focused one; KWin activates the
// new window before windowAdded fires, which the driver resolves through
// savedActiveWindow.

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";

tests.register("A new window opens right of the focused column", 10, () => {
    const h = init();
    const [a, b, c] = h.open(300, 300, 300);
    Assert.equalArrays(h.byX([a, b, c]), [a, b, c]);

    h.activate(a);
    const [d] = h.open();
    Assert.equalArrays(h.byX([a, b, c, d]), [a, d, b, c]);
    Assert.equal(h.workspace.activeWindow, d);

    h.activate(b);
    const [e] = h.open();
    Assert.equalArrays(h.byX([a, b, c, d, e]), [a, d, b, e, c]);
});

tests.register("Windows added in one batch keep opening order", 10, () => {
    const h = init();
    const width = h.columnWidth(0.5);
    const [a, b, c] = h.openBurst(300, 300, 300);
    Assert.equalArrays(h.byX([a, b, c]), [a, b, c]);
    Assert.grid(width, [[a], [b], [c]], false);
    Assert.equal(h.workspace.activeWindow, c);
});

tests.register("A new window keeps the focus KWin gave it", 10, () => {
    const h = init();
    const [a] = h.open();
    h.activate(a);
    const [b] = h.open();
    Assert.equal(h.workspace.activeWindow, b);
    Assert.fullyVisible(b.getActualFrameGeometry());
});
