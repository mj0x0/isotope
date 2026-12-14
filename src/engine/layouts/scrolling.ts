// scrolling.ts - Tiling engine for a niri-style scrolling strip of columns.
// Only the columns around the focused one are on screen; the driver parks the
// rest past the virtual screen edge.

import {
    BaseEngineSettings,
    Direction,
    LayoutDirection,
    Tile,
    TilingEngineInterface,
    Window,
} from "../engine";

class ScrollingSettings extends BaseEngineSettings {
    columnWidth: number = 0.5;
}

const fitSlack = 0.0001;

export class ScrollingEngine implements TilingEngineInterface {
    private settings: ScrollingSettings = new ScrollingSettings();
    private columns: Window[][] = [];
    private shares: number[] = [];
    private first: number = 0;
    private active: Window | null = null;
    private tileColumns: Map<Tile, Window[]> = new Map();

    getEngineSettings(): object {
        return this.settings.getProps();
    }
    setEngineSettings(settings: object): void {
        this.settings.setProps(settings);
    }

    private clampShare(share: number): number {
        return Math.min(Math.max(share, 0.1), 1);
    }

    private columnOf(window: Window): number {
        for (let i = 0; i < this.columns.length; i += 1) {
            if (this.columns[i].includes(window)) {
                return i;
            }
        }
        return -1;
    }

    // first column index past the ones that fit on screen starting at start
    private endFrom(start: number): number {
        let total = 0;
        let end = start;
        while (
            end < this.columns.length &&
            total + this.shares[end] <= 1 + fitSlack
        ) {
            total += this.shares[end];
            end += 1;
        }
        return Math.max(end, start + 1);
    }

    private fitsAll(start: number): boolean {
        let total = 0;
        for (let i = start; i < this.columns.length; i += 1) {
            total += this.shares[i];
        }
        return total <= 1 + fitSlack;
    }

    // scrolling is a side effect of focus: keep the focused column visible,
    // then pull left while the view can stay full
    private computeFirst(): boolean {
        const old = this.first;
        let first = Math.min(this.first, Math.max(this.columns.length - 1, 0));
        const col = this.active === null ? -1 : this.columnOf(this.active);
        if (col !== -1) {
            if (col < first) {
                first = col;
            } else {
                while (this.endFrom(first) <= col) {
                    first += 1;
                }
            }
        }
        while (first > 0 && this.fitsAll(first - 1)) {
            first -= 1;
        }
        this.first = first;
        return first !== old;
    }

    buildLayout(): Tile {
        const rootTile = new Tile();
        rootTile.layoutDirection = LayoutDirection.Horizontal;
        this.tileColumns.clear();
        if (this.columns.length === 0) {
            return rootTile;
        }
        this.computeFirst();
        const end = this.endFrom(this.first);
        if (end - this.first === 1) {
            const column = this.columns[this.first];
            this.tileColumns.set(rootTile, column);
            if (column.length === 1) {
                rootTile.windows.push(column[0]);
            } else {
                rootTile.layoutDirection = LayoutDirection.Vertical;
                for (const window of column) {
                    const tile = rootTile.addChild();
                    tile.windows.push(window);
                }
            }
            return rootTile;
        }
        for (let i = this.first; i < end; i += 1) {
            const columnTile = rootTile.addChild();
            columnTile.size = this.shares[i];
            this.tileColumns.set(columnTile, this.columns[i]);
            const column = this.columns[i];
            if (column.length === 1) {
                columnTile.windows.push(column[0]);
            } else {
                for (const window of column) {
                    const tile = columnTile.addChild();
                    tile.windows.push(window);
                }
            }
        }
        return rootTile;
    }

    offscreenWindowsSided(): { left: Window[]; right: Window[] } {
        if (this.columns.length === 0) {
            return { left: [], right: [] };
        }
        const end = this.endFrom(this.first);
        const left: Window[] = [];
        const right: Window[] = [];
        for (let i = 0; i < this.columns.length; i += 1) {
            if (i < this.first) {
                left.push(...this.columns[i]);
            } else if (i >= end) {
                right.push(...this.columns[i]);
            }
        }
        return { left, right };
    }

    offscreenWindows(): Window[] {
        const s = this.offscreenWindowsSided();
        return [...s.left, ...s.right];
    }

    addWindow(window: Window): void {
        // re-adds happen (tile toggles, adoption races) - never duplicate
        if (this.columnOf(window) !== -1) {
            return;
        }
        const col = this.active === null ? -1 : this.columnOf(this.active);
        const insertAt = col === -1 ? this.columns.length : col + 1;
        this.columns.splice(insertAt, 0, [window]);
        this.shares.splice(
            insertAt,
            0,
            this.clampShare(this.settings.columnWidth),
        );
    }

    private columnOfTile(tile: Tile): number {
        const direct = this.tileColumns.get(tile);
        if (direct !== undefined) {
            const idx = this.columns.indexOf(direct);
            if (idx !== -1) {
                return idx;
            }
        }
        if (tile.parent !== null) {
            const parent = this.tileColumns.get(tile.parent);
            if (parent !== undefined) {
                const idx = this.columns.indexOf(parent);
                if (idx !== -1) {
                    return idx;
                }
            }
        }
        if (tile.windows.length > 0) {
            return this.columnOf(tile.windows[0]);
        }
        return -1;
    }

    placeWindow(window: Window, tile: Tile, direction?: Direction): void {
        const existing = this.columnOf(window);
        if (existing !== -1) {
            this.removeWindow(window);
        }
        const col = this.columnOfTile(tile);
        if (col === -1) {
            this.addWindow(window);
            return;
        }
        if (direction !== undefined && direction & Direction.Vertical) {
            // vertical intent stacks into the column
            if (direction & Direction.Down) {
                this.columns[col].push(window);
            } else {
                this.columns[col].splice(0, 0, window);
            }
            return;
        }
        const insertAt =
            direction !== undefined && direction & Direction.Right
                ? col + 1
                : col;
        if (direction === undefined) {
            this.columns[col].push(window);
            return;
        }
        this.columns.splice(insertAt, 0, [window]);
        this.shares.splice(
            insertAt,
            0,
            this.clampShare(this.settings.columnWidth),
        );
    }

    neighborWindow(window: Window, forward: boolean): Window | null {
        const col = this.columnOf(window);
        const n = this.columns.length;
        if (col === -1 || n < 2) {
            return null;
        }
        // the strip wraps, so walking one direction always cycles back
        const target = (col + (forward ? 1 : -1) + n) % n;
        return this.columns[target][0];
    }

    windowActivated(window: Window): boolean {
        if (this.columnOf(window) === -1) {
            return false;
        }
        this.active = window;
        return this.computeFirst();
    }

    removeWindow(window: Window): void {
        const col = this.columnOf(window);
        if (col === -1) {
            return;
        }
        const column = this.columns[col];
        column.splice(column.indexOf(window), 1);
        if (column.length === 0) {
            this.columns.splice(col, 1);
            this.shares.splice(col, 1);
            if (col < this.first) {
                this.first -= 1;
            }
        }
        if (this.active === window) {
            this.active = null;
        }
        this.first = Math.min(this.first, Math.max(this.columns.length - 1, 0));
    }

    updateTiles(rootTile: Tile): void {
        // absorb user resizes of visible columns back into their shares
        if (rootTile.children.length < 2) {
            return;
        }
        let budget = 0;
        const indices: number[] = [];
        for (const child of rootTile.children) {
            const arr = this.tileColumns.get(child);
            const col = arr === undefined ? -1 : this.columns.indexOf(arr);
            if (col === -1) {
                return;
            }
            budget += this.shares[col];
            indices.push(col);
        }
        if (!isFinite(budget) || budget <= 0) {
            return;
        }
        const total = rootTile.totalChildrenSize();
        if (total <= 0) {
            return;
        }
        for (let i = 0; i < rootTile.children.length; i += 1) {
            this.shares[indices[i]] = this.clampShare(
                (rootTile.children[i].size / total) * budget,
            );
        }
    }
}
