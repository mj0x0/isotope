// GPL-3.0. Vendored from kiri @ 6cec2ee src/tests/utils/Assert.ts, adapted:
// throws AssertionError instead of exiting (the runner reports), takes the
// tiling area and gaps from setContext instead of kiri's test globals, and
// drops the ClientManager-only helpers.

import type { QmlRect } from "../kiri/core";
import { MockKwinClient, MockQmlRect, rectEquals, rectRight } from "./mocks";

export class AssertionError extends Error {}

interface Options {
    message?: string;
}

let tilingArea: MockQmlRect;
let gapH = 0;
let gapV = 0;

export function setContext(
    area: MockQmlRect,
    gapHorizontal: number,
    gapVertical: number,
): void {
    tilingArea = area;
    gapH = gapHorizontal;
    gapV = gapVertical;
}

export function assert(assertion: boolean, { message }: Options = {}): void {
    if (assertion) {
        return;
    }
    throw new AssertionError(message ?? "Assertion failed");
}

function appendMessage(base: string, message?: string): string {
    if (message === undefined) {
        return base;
    }
    return `${base}\n    Message: ${message}`;
}

function buildMessage(
    actual: unknown,
    expected: unknown,
    header: string,
    message?: string,
): string {
    return appendMessage(
        `${header}\n    Expected: ${String(expected)}\n    Actual: ${String(actual)}`,
        message,
    );
}

export function equal(
    actual: unknown,
    expected: unknown,
    { message }: Options = {},
): void {
    assert(expected === actual, {
        message: buildMessage(actual, expected, "Values not equal", message),
    });
}

export function equalArrays(
    actual: unknown[],
    expected: unknown[],
    { message }: Options = {},
): void {
    assert(
        actual.length === expected.length &&
            actual.every((item, index) => item === expected[index]),
        {
            message: buildMessage(
                actual,
                expected,
                "Arrays not equal",
                message,
            ),
        },
    );
}

export function between(
    actual: number,
    min: number,
    max: number,
    { message }: Options = {},
): void {
    assert(actual >= min && actual <= max, {
        message: buildMessage(
            actual,
            `[${min}, ${max}]`,
            "Value not in range",
            message,
        ),
    });
}

export function equalRects(
    actual: QmlRect,
    expected: QmlRect,
    { message }: Options = {},
): void {
    assert(rectEquals(expected, actual), {
        message: buildMessage(actual, expected, "QmlRect not equal", message),
    });
}

export function rect(
    actual: QmlRect,
    x: number,
    y: number,
    width: number,
    height: number,
    { message }: Options = {},
): void {
    equalRects(actual, new MockQmlRect(x, y, width, height), {
        message: message,
    });
}

export function grid(
    columnWidths: number[] | number,
    gridClients: MockKwinClient[][],
    centered: boolean,
    { message }: Options = {},
): void {
    const nColumns = gridClients.length;
    function getGridWidth(): number {
        function getColumnsWidth(): number {
            if (columnWidths instanceof Array) {
                let columnsWidth = 0;
                for (const columnWidth of columnWidths) {
                    columnsWidth += columnWidth;
                }
                return columnsWidth;
            } else {
                return nColumns * columnWidths;
            }
        }

        const gapsWidth = (nColumns - 1) * gapH;
        return getColumnsWidth() + gapsWidth;
    }

    function getColumnWidth(column: number): number {
        if (columnWidths instanceof Array) {
            return columnWidths[column];
        } else {
            return columnWidths;
        }
    }

    const gridWidth = getGridWidth();
    const startX = centered
        ? tilingArea.x + (tilingArea.width - gridWidth) / 2
        : gridClients[0][0].getActualFrameGeometry().x;

    function getColumnX(column: number): number {
        if (columnWidths instanceof Array) {
            let x = startX;
            for (let i = 0; i < column; i++) {
                x += columnWidths[i] + gapH;
            }
            return x;
        } else {
            return startX + column * (columnWidths + gapH);
        }
    }

    // assumes uniformly sized windows within columns of uniform width
    function getRectInGrid(column: number, window: number, nWindows: number) {
        const columnWidth = getColumnWidth(column);
        const windowHeight =
            (tilingArea.height - gapV * (nWindows - 1)) / nWindows;
        return new MockQmlRect(
            getColumnX(column),
            tilingArea.y + (windowHeight + gapV) * window,
            columnWidth,
            windowHeight,
        );
    }

    for (let iColumn = 0; iColumn < nColumns; iColumn++) {
        const column = gridClients[iColumn];
        const nWindows = column.length;
        for (let iWindow = 0; iWindow < nWindows; iWindow++) {
            const window = column[iWindow];
            equalRects(
                window.getActualFrameGeometry(),
                getRectInGrid(iColumn, iWindow, nWindows),
                {
                    message: appendMessage(
                        `column ${iColumn}, window ${iWindow}`,
                        message,
                    ),
                },
            );
        }
    }
}

export function centered(
    client: MockKwinClient,
    { message }: Options = {},
): void {
    grid(client.getActualFrameGeometry().width, [[client]], true, {
        message: appendMessage("Window not centered", message),
    });
}

export function fullyVisible(r: QmlRect, { message }: Options = {}): void {
    assert(r.x >= tilingArea.x && rectRight(r) <= rectRight(tilingArea), {
        message: appendMessage(`Rect ${String(r)} not fully visible`, message),
    });
}

export function notFullyVisible(r: QmlRect, { message }: Options = {}): void {
    assert(r.x < tilingArea.x || rectRight(r) > rectRight(tilingArea), {
        message: appendMessage(
            `Rect ${String(r)} is fully visible, but shouldn't be`,
            message,
        ),
    });
}

export function columnsFillTilingArea(
    columns: MockKwinClient[],
    { message }: Options = {},
): void {
    const options = { message: message };
    let x = tilingArea.x;
    for (const column of columns) {
        const width = column.getActualFrameGeometry().width;
        fullyVisible(column.getActualFrameGeometry(), options);
        rect(
            column.getActualFrameGeometry(),
            x,
            tilingArea.y,
            width,
            tilingArea.height,
            options,
        );
        x += width + gapH;
    }
    equal(
        rectRight(columns[columns.length - 1].getActualFrameGeometry()),
        rectRight(tilingArea),
        options,
    );
}
