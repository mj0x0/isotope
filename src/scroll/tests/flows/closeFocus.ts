// Port of kiri's closeFocus flow (src/tests/flows/closeFocus.ts), adapted:
// focus moves through Polonium's activate shortcuts, consume goes through
// consumeOrExpelWindow (always left), and close() models the case where the
// script handles windowRemoved before KWin picked a replacement focus - the
// driver's FocusPassing path.

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";

tests.register("Close focus (niri)", 20, () => {
    const h = init();

    const [a, b, c, d] = h.open(300, 300, 300, 300);
    h.activate(b);
    const [e] = h.open(); // opened to the right of b: a b e c d
    h.fire("activateLeft");
    h.fire("activateRight");
    Assert.equal(h.workspace.activeWindow, e);
    h.close(e);
    Assert.equal(h.workspace.activeWindow, c, {
        message: "e was focused by hand, so closing it goes right",
    });

    h.activate(b);
    const [f] = h.open(); // a b f c d
    h.close(f);
    Assert.equal(h.workspace.activeWindow, b, {
        message: "a new window returns to the column it came from",
    });

    h.close(b);
    Assert.equal(h.workspace.activeWindow, c, {
        message: "closing a focused column goes to the right neighbour",
    });

    h.activate(d);
    h.close(d);
    Assert.equal(h.workspace.activeWindow, c, {
        message: "the last column goes left",
    });

    h.close(c);
    Assert.equal(h.workspace.activeWindow, a);
});

tests.register("Close focus in a column (niri)", 20, () => {
    const h = init();

    const [a, b, c] = h.open(300, 300, 300);
    h.activate(b);
    h.fire("consumeOrExpelWindow"); // [a b] [c]
    h.activate(c);
    h.fire("consumeOrExpelWindow"); // [a b c] in one column
    h.activate(b);
    h.close(b);
    Assert.equal(h.workspace.activeWindow, c, {
        message: "the window below takes the place",
    });
    h.close(c);
    Assert.equal(h.workspace.activeWindow, a, {
        message: "the bottom window goes up",
    });
});

tests.register(
    "Close the new window returns the view to where it was",
    10,
    () => {
        const h = init();

        const clients = h.open(300, 300, 300, 300, 300, 300);
        h.activate(clients[2]);
        const before = h.xs(clients);
        const [extra] = h.open();
        h.close(extra);
        Assert.equal(h.workspace.activeWindow, clients[2]);
        Assert.equal(clients[2].getActualFrameGeometry().x, before[2]);
        Assert.equal(clients[4].getActualFrameGeometry().x, before[4]);
    },
);

tests.register(
    "Closing many windows in a row keeps a focused window",
    10,
    () => {
        const h = init();

        const clients = h.open(300, 300, 300, 300, 300, 300, 300);
        h.activate(clients[1]);
        for (let i = 1; i < 6; i++) {
            h.close(clients[i]);
        }
        Assert.equal(h.workspace.activeWindow, clients[6], {
            message: "each close goes to the right neighbour",
        });
        h.close(clients[6]);
        Assert.equal(h.workspace.activeWindow, clients[0]);
    },
);

tests.register("A focus KWin already moved is left alone on close", 10, () => {
    const h = init();
    const [a, b, c] = h.open(300, 300, 300);
    h.activate(b);
    // KWin picked a replacement before the batched event ran: the driver does
    // not fight it, and the picked column is scrolled into view
    h.close(b, true);
    const active = h.workspace.activeWindow;
    Assert.assert(active === a || active === c, {
        message: "one of the remaining windows keeps the focus",
    });
    Assert.fullyVisible(active!.getActualFrameGeometry());
});
