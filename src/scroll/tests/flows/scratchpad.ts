// The scratchpad drawer: scratchpad=true rules collect floaters shown and
// hidden as a set by one shortcut, summoned by launches and taskbar restores,
// and evicted back to normal windows when Plasma or a file edit takes them.

import { tests } from "../runner";
import * as Assert from "../assert";
import { init, Harness } from "../harness";
import { MockKwinClient, MockQmlRect } from "../mocks";

function openClass(h: Harness, cls: string): MockKwinClient {
    const client = new MockKwinClient(new MockQmlRect(10, 10, 300, 200));
    client.resourceClass = cls;
    h.workspace.createWindows(client);
    h.settle();
    return client;
}

tests.register("scratchpad rule floats on all desktops", 10, () => {
    const h = init();
    h.rulesFile({
        rules: { scratch: { scratchpad: "true", size: "400x300" } },
    });

    const c = openClass(h, "scratch");
    Assert.equal(c.onAllDesktops, true, {
        message: "member is on all desktops",
    });
    Assert.equal(c.keepAbove, true, { message: "shown member keeps above" });
    Assert.equal(c.minimized, false);
    Assert.rect(c.getActualFrameGeometry(), 200, 150, 400, 300, {
        message: "size= still applies to the centred float",
    });

    // tiled windows arrange around it without grabbing it
    h.open(300, 300);
    Assert.rect(c.getActualFrameGeometry(), 200, 150, 400, 300, {
        message: "the member is never tiled",
    });
});

tests.register("toggle hides and shows the set", 10, () => {
    const h = init();
    h.rulesFile({ rules: { "scratch.": { scratchpad: "true" } } });
    const c1 = openClass(h, "scratch1");
    const c2 = openClass(h, "scratch2");
    h.activate(c1);

    h.fire("toggleScratchpad");
    Assert.equal(c1.minimized, true, { message: "hidden member 1" });
    Assert.equal(c2.minimized, true, { message: "hidden member 2" });

    h.fire("toggleScratchpad");
    Assert.equal(c1.minimized, false);
    Assert.equal(c2.minimized, false);
    Assert.equal(c1.keepAbove, true);
    Assert.equal(c2.keepAbove, true);
    Assert.equal(h.workspace.activeWindow, c1, {
        message: "the last-focused member takes focus",
    });
});

tests.register("launching a member opens the drawer", 10, () => {
    const h = init();
    h.rulesFile({ rules: { "scratch.": { scratchpad: "true" } } });
    const c1 = openClass(h, "scratch1");
    h.fire("toggleScratchpad");
    Assert.equal(c1.minimized, true);

    // like KWin: the new window is activated before windowAdded fires
    const c2 = new MockKwinClient(new MockQmlRect(10, 10, 300, 200));
    c2.resourceClass = "scratch2";
    h.workspace.windows.push(c2);
    h.workspace.activeWindow = c2;
    h.workspace.windowAdded.fire(c2);
    h.settle();

    Assert.equal(c2.onAllDesktops, true);
    Assert.equal(c2.minimized, false);
    Assert.equal(c1.minimized, false, { message: "the whole drawer opened" });
    Assert.equal(c1.keepAbove, true);
});

tests.register("external unminimize opens the drawer", 10, () => {
    const h = init();
    h.rulesFile({ rules: { "scratch.": { scratchpad: "true" } } });
    const c1 = openClass(h, "scratch1");
    const c2 = openClass(h, "scratch2");
    h.fire("toggleScratchpad");

    // a dock click restores one member
    c1.minimized = false;
    h.settle();
    Assert.equal(c2.minimized, false, { message: "the whole drawer opened" });
    Assert.equal(c1.keepAbove, true);
    Assert.equal(c2.keepAbove, true);

    // the drawer knows it is shown: the next toggle hides
    h.fire("toggleScratchpad");
    Assert.equal(c1.minimized, true);
    Assert.equal(c2.minimized, true);
});

tests.register("desktops change evicts a member", 10, () => {
    const h = init();
    h.rulesFile({ rules: { scratch: { scratchpad: "true" } } });
    const c = openClass(h, "scratch");
    h.fire("toggleScratchpad");

    // Plasma pins the hidden member to one desktop
    c.desktops = [h.workspace.desktops[1]];
    h.settle();
    Assert.equal(c.onAllDesktops, false);
    Assert.equal(c.minimized, false, { message: "evicted member unminimized" });
    Assert.equal(c.keepAbove, false, { message: "saved keepAbove restored" });

    // off the ledger: toggling no longer touches it
    h.fire("toggleScratchpad");
    Assert.equal(c.minimized, false);
});

tests.register("rule removal evicts and restores", 10, () => {
    const h = init();
    h.rulesFile({ rules: { scratch: { scratchpad: "true" } } });
    const c = new MockKwinClient(new MockQmlRect(10, 10, 300, 200));
    c.resourceClass = "scratch";
    c.keepAbove = true;
    h.workspace.createWindows(c);
    h.settle();
    Assert.equal(c.onAllDesktops, true);
    h.fire("toggleScratchpad");
    Assert.equal(c.minimized, true);

    h.rulesFile({});
    Assert.equal(c.onAllDesktops, false);
    Assert.equalArrays(c.desktops, [h.workspace.currentDesktop], {
        message: "evicted member pinned to the current desktop",
    });
    Assert.equal(c.keepAbove, true, { message: "previous keepAbove restored" });
    Assert.equal(c.minimized, false);
});

tests.register("closed members leave the ledger", 10, () => {
    const h = init();
    h.rulesFile({ rules: { "scratch.": { scratchpad: "true" } } });
    const c1 = openClass(h, "scratch1");
    const c2 = openClass(h, "scratch2");
    h.fire("toggleScratchpad");

    h.close(c1);
    h.fire("toggleScratchpad");
    Assert.equal(c2.minimized, false, {
        message: "the survivor still toggles",
    });
    Assert.equal(h.workspace.activeWindow, c2, {
        message: "focus falls back to a live member",
    });

    // all members close while shown: the drawer resets to hidden
    h.close(c2);
    h.fire("toggleScratchpad");
    const c3 = openClass(h, "scratch3");
    Assert.equal(c3.minimized, false, {
        message: "a fresh member joins shown",
    });
    h.fire("toggleScratchpad");
    Assert.equal(c3.minimized, true);
});

tests.register("toggle with no members is a no-op", 10, () => {
    const h = init();
    const [n] = h.open(300);
    const before = String(n.getActualFrameGeometry());

    h.fire("toggleScratchpad");
    Assert.equal(n.minimized, false);
    Assert.equal(String(n.getActualFrameGeometry()), before, {
        message: "ordinary windows are untouched",
    });
});

tests.register("a live rule add captures a tiled window", 10, () => {
    const h = init();
    const c = openClass(h, "scratch");
    h.open(300);

    h.rulesFile({
        rules: { scratch: { scratchpad: "true", size: "400x300" } },
    });
    Assert.equal(c.onAllDesktops, true);
    Assert.equal(c.keepAbove, true);
    Assert.rect(c.getActualFrameGeometry(), 200, 150, 400, 300, {
        message: "the captured window untiled to its ruled size",
    });

    h.fire("toggleScratchpad");
    Assert.equal(c.minimized, true, { message: "the capture is a member" });
});

tests.register("a hidden last-focused member can close", 10, () => {
    const h = init();
    h.rulesFile({ rules: { "scratch.": { scratchpad: "true" } } });
    const c1 = openClass(h, "scratch1");
    const c2 = openClass(h, "scratch2");
    h.activate(c2);
    h.fire("toggleScratchpad");

    h.close(c2);
    h.fire("toggleScratchpad");
    Assert.equal(c1.minimized, false);
    Assert.equal(h.workspace.activeWindow, c1, {
        message: "focus falls back past the closed member",
    });
});

tests.register("ignored windows never join the drawer", 10, () => {
    const h = init({ IgnoreWindowClasses: "ghost" });
    h.rulesFile({ rules: { ghost: { scratchpad: "true" } } });
    const c = openClass(h, "ghost");

    Assert.equal(c.onAllDesktops, false);
    Assert.equal(c.keepAbove, false);
    h.fire("toggleScratchpad");
    Assert.equal(c.minimized, false, { message: "not a member" });
});

tests.register("fullscreen round trip keeps a shown member above", 10, () => {
    const h = init();
    h.rulesFile({ rules: { scratch: { scratchpad: "true" } } });
    const c = openClass(h, "scratch");
    Assert.equal(c.keepAbove, true);

    c.fullScreen = true;
    h.settle();
    c.fullScreen = false;
    h.settle();
    Assert.equal(c.minimized, false);
    Assert.equal(c.keepAbove, true, {
        message: "leaving fullscreen keeps the shown member above",
    });

    h.fire("toggleScratchpad");
    Assert.equal(c.minimized, true, { message: "drawer still toggles" });
});

tests.register("kwinrc window rules accept scratchpad", 10, () => {
    const h = init({
        WindowRules: JSON.stringify([{ class: "scratch", scratchpad: true }]),
    });
    const c = openClass(h, "scratch");

    Assert.equal(c.onAllDesktops, true);
    h.fire("toggleScratchpad");
    Assert.equal(c.minimized, true);
});
