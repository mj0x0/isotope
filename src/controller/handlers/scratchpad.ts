import { Window } from "kwin-api";
import { Workspace } from "kwin-api/qml";
import { console, controller as ctrl } from "..";

interface Member {
    prevKeepAbove: boolean;
}

export class ScratchpadHandler {
    private workspace: Workspace;
    private members: Map<Window, Member> = new Map();
    private shown: boolean = false;
    private lastFocused: Window | null = null;
    // our own minimize/desktops writes must not read as the user's
    private syncing: boolean = false;

    constructor(workspace: Workspace) {
        this.workspace = workspace;
        this.workspace.windowActivated.connect(this.windowActivated.bind(this));
    }

    private guarded(f: () => void) {
        this.syncing = true;
        try {
            f();
        } finally {
            this.syncing = false;
        }
    }

    // joining summons the whole drawer
    join(window: Window) {
        if (this.members.has(window)) {
            return;
        }
        console().log("scratchpad: adding window", window.resourceClass);
        this.members.set(window, { prevKeepAbove: window.keepAbove });
        this.lastFocused = window;
        this.guarded(() => {
            window.onAllDesktops = true;
        });
        this.show();
    }

    private show() {
        this.shown = true;
        this.guarded(() => {
            for (const window of this.members.keys()) {
                window.minimized = false;
                window.keepAbove = true;
            }
        });
    }

    private hide() {
        this.shown = false;
        this.guarded(() => {
            for (const window of this.members.keys()) {
                window.minimized = true;
            }
        });
    }

    toggle() {
        if (this.members.size === 0) {
            return;
        }
        if (this.shown) {
            this.hide();
            return;
        }
        this.show();
        let target =
            this.lastFocused !== null &&
            this.members.has(this.lastFocused) &&
            ctrl().windowExists(this.lastFocused)
                ? this.lastFocused
                : null;
        if (target === null) {
            for (const window of this.members.keys()) {
                target = window;
                break;
            }
        }
        if (target !== null) {
            this.workspace.activeWindow = target;
        }
    }

    isShownMember(window: Window): boolean {
        return this.shown && this.members.has(window);
    }

    windowActivated(window: Window | null) {
        if (window !== null && this.members.has(window)) {
            this.lastFocused = window;
        }
    }

    // an external unminimize (dock click, session restore) summons the drawer
    minimizedChanged(window: Window) {
        if (this.syncing || !this.members.has(window)) {
            return;
        }
        if (!window.minimized && !this.shown) {
            this.lastFocused = window;
            this.show();
        }
    }

    // Plasma taking a member off all-desktops evicts it silently
    desktopsChanged(window: Window) {
        if (this.syncing || !this.members.has(window)) {
            return;
        }
        if (!window.onAllDesktops) {
            this.evict(window);
        }
    }

    evict(window: Window) {
        const member = this.members.get(window);
        if (member === undefined) {
            return;
        }
        console().log("scratchpad: releasing window", window.resourceClass);
        this.members.delete(window);
        if (this.lastFocused === window) {
            this.lastFocused = null;
        }
        this.guarded(() => {
            if (window.onAllDesktops) {
                window.desktops = [this.workspace.currentDesktop];
            }
            window.keepAbove = member.prevKeepAbove;
            if (window.minimized) {
                window.minimized = false;
            }
        });
        if (this.members.size === 0) {
            this.shown = false;
        }
    }

    windowClosed(window: Window) {
        this.members.delete(window);
        if (this.lastFocused === window) {
            this.lastFocused = null;
        }
        if (this.members.size === 0) {
            this.shown = false;
        }
    }
}
