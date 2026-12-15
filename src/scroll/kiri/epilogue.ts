// Hand-written epilogue for the vendored kiri core (concatenated into
// src/scroll/kiri/core.ts by tools/vendor-kiri.sh): exports the layout
// machinery the ScrollingDriver builds on. KiriHost, World, LayoutProfile,
// TabIndicator, PinManager, initKiriGlobals and setKiriHost are exported
// inline by the prologue.

export {
    CenterClamper,
    CenteredScroller,
    Clients,
    ClientState,
    ClientWrapper,
    Column,
    ContextualResizer,
    Delayer,
    Desktop,
    Doer,
    EdgeClamper,
    fillSpace,
    FocusPassing,
    Grid,
    GroupedScroller,
    KiriFocus,
    LazyScroller,
    LinkedList,
    NiriSnap,
    OnOverflowScroller,
    PresetWidths,
    Range,
    RateLimiter,
    RawResizer,
    SignalManager,
    SizeChange,
    VelocityTracker,
    Window,
};

export { ClientAreaOption, MaximizedMode };

export type {
    KwinClient,
    KwinDesktop,
    LayoutConfig,
    Output,
    QmlPoint,
    QmlRect,
    QmlSize,
    QSignal,
    Tile,
};
