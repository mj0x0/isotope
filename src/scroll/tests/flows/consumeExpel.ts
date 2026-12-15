// consumeOrExpelWindow (Polonium's single, leftward binding of kiri's
// consume-or-expel): a lone window joins the column on its left, a stacked
// window is expelled into its own column on the left; the moved window keeps
// the focus (kiri flows/consumeExpelFocus.ts, adapted).

import { tests } from "../runner";
import * as Assert from "../assert";
import { init } from "../harness";

tests.register("Consume or expel left round trip", 10, () => {
    const h = init();
    const width = h.columnWidth(0.5);
    const [a, b, c] = h.open(300, 300, 300);

    h.activate(b);
    h.fire("consumeOrExpelWindow"); // consume: [a b] [c]
    Assert.grid(width, [[a, b], [c]], false);
    Assert.equal(h.workspace.activeWindow, b, {
        message: "the moved window keeps the focus",
    });

    h.fire("consumeOrExpelWindow"); // expel: [b] [a] [c]
    Assert.grid(width, [[b], [a], [c]], false);
    Assert.equalArrays(h.byX([a, b, c]), [b, a, c]);
    Assert.equal(h.workspace.activeWindow, b);

    h.fire("consumeOrExpelWindow"); // no column on the left: nothing happens
    Assert.grid(width, [[b], [a], [c]], false);
    Assert.equal(h.workspace.activeWindow, b);
});

tests.register("Consume stacks windows and close unstacks", 10, () => {
    const h = init();
    const width = h.columnWidth(0.5);
    const [a, b, c] = h.open(300, 300, 300);

    h.activate(c);
    h.fire("consumeOrExpelWindow"); // [a] [b c]
    Assert.grid(width, [[a], [b, c]], false);

    h.fire("consumeOrExpelWindow"); // expel: [a] [c] [b]
    Assert.grid(width, [[a], [c], [b]], false);

    h.fire("consumeOrExpelWindow"); // consume again: [a c] [b]
    Assert.grid(width, [[a, c], [b]], false);

    h.close(c);
    Assert.grid(width, [[a], [b]], false);
    Assert.equal(h.workspace.activeWindow, a, {
        message: "the window that shared the column takes the focus",
    });
});
