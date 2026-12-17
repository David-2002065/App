import type {YKey} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/types';
import {
    getVictoryBarInteractionGeometry,
    getVictoryHorizontalBarInteractionGeometry,
    isCursorInHorizontalBar,
    isCursorInVerticalBar,
} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getVictoryBarInteractionGeometry';

import type {ChartBounds, PointsArray} from 'victory-native';

const chartBounds: ChartBounds = {
    left: 0,
    right: 400,
    top: 0,
    bottom: 300,
};

function buildPoint(x: number, y: number): PointsArray[number] {
    return {
        x,
        xValue: 'Jan',
        y,
        yValue: 10,
    };
}

describe('getVictoryBarInteractionGeometry', () => {
    it('should scale an explicit bar width with the scale the chart is rendered at', () => {
        // Given a bar series that declares a 20px bar width, in a chart rendered at half its design size
        const seriesConfig = {barWidth: 20};

        // When the hit-test geometry is computed for the rendered chart
        const geometry = getVictoryBarInteractionGeometry(buildPoint(100, 80), chartBounds, 5, seriesConfig, 0.5);

        // Then the hit area is as wide as the bar that is drawn, which is scaled the same way
        expect(geometry?.width).toBe(10);
    });

    it('should scale grouped bar widths and offsets with the scale the chart is rendered at', () => {
        // Given two grouped bars that declare a width and a group offset in design pixels
        const yKeys = ['y0', 'y1'] as YKey[];
        const group = {yKeys, index: 1, barWidth: 20, offsetAttribute: '24'};
        const designGeometry = getVictoryBarInteractionGeometry(buildPoint(200, 80), chartBounds, 2, {group});

        // When the same chart is rendered at half its design size, with its bounds and points halved
        const scaledBounds: ChartBounds = {left: 0, right: 200, top: 0, bottom: 150};
        const scaledGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 40), scaledBounds, 2, {group}, 0.5);

        // Then the hit area is the design one at half size, so it stays on the drawn bar
        expect(scaledGeometry?.width).toBeCloseTo((designGeometry?.width ?? 0) / 2);
        expect(scaledGeometry?.x).toBeCloseTo((designGeometry?.x ?? 0) / 2);
    });

    it('uses the same fallback width formula as victory-native Bar', () => {
        const geometry = getVictoryBarInteractionGeometry(buildPoint(100, 80), chartBounds, 5);

        expect(geometry?.width).toBe(70);
        expect(geometry?.x).toBe(100);
    });

    it('offsets grouped bars to their rendered side-by-side centers', () => {
        const yKeys = ['y0', 'y1'] as YKey[];
        const firstGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 80), chartBounds, 2, {
            group: {
                yKeys,
                index: 0,
            },
        });
        const secondGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 120), chartBounds, 2, {
            group: {
                yKeys,
                index: 1,
            },
        });

        expect(firstGeometry?.x).toBeLessThan(100);
        expect(secondGeometry?.x).toBeGreaterThan(100);
        expect(firstGeometry?.x).not.toBe(secondGeometry?.x);
        expect(firstGeometry?.width).toBe(secondGeometry?.width);
    });

    it('mirrors explicit grouped bar width and offset attributes', () => {
        const yKeys = ['y0', 'y1'] as YKey[];
        const firstGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 80), chartBounds, 2, {
            group: {
                yKeys,
                index: 0,
                barWidth: 20,
                offsetAttribute: '30',
            },
        });
        const secondGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 120), chartBounds, 2, {
            group: {
                yKeys,
                index: 1,
                barWidth: 20,
                offsetAttribute: '30',
            },
        });

        expect(firstGeometry?.x).toBe(85);
        expect(secondGeometry?.x).toBe(115);
        expect(firstGeometry?.width).toBe(20);
        expect(secondGeometry?.width).toBe(20);
    });

    it('hit-tests negative bars against the zero baseline instead of the chart bottom', () => {
        expect(isCursorInVerticalBar(100, 225, 100, 250, 40, 200)).toBe(true);
        expect(isCursorInVerticalBar(100, 275, 100, 250, 40, 200)).toBe(false);
    });
});

describe('getVictoryHorizontalBarInteractionGeometry', () => {
    it('matches the rect victory-native draws for a horizontal bar', () => {
        // Given a horizontal bar whose value ends at x=300, centered on its category at y=100, with a 16px thickness
        const point = buildPoint(300, 100);

        // When the hit-test geometry is computed with the zero baseline at x=50
        const geometry = getVictoryHorizontalBarInteractionGeometry(point, chartBounds, 2, 50, {barWidth: 16});

        // Then it spans from the baseline to the bar end and covers the bar thickness, starting at its top edge
        expect(geometry).toEqual({x: 175, y: 92, width: 250, height: 16});
    });

    it('spans back to the baseline for negative values', () => {
        // Given a negative horizontal bar that ends left of the zero baseline
        const point = buildPoint(20, 100);

        // When the hit-test geometry is computed
        const geometry = getVictoryHorizontalBarInteractionGeometry(point, chartBounds, 2, 50, {barWidth: 16});

        // Then the hit area still covers the drawn bar between its end and the baseline
        expect(geometry?.x).toBe(35);
        expect(geometry?.width).toBe(30);
    });

    it('offsets grouped horizontal bars along the category axis', () => {
        // Given two grouped horizontal bars in the same category
        const yKeys = ['y0', 'y1'] as YKey[];
        const first = getVictoryHorizontalBarInteractionGeometry(buildPoint(300, 150), chartBounds, 2, 0, {group: {yKeys, index: 0}});
        const second = getVictoryHorizontalBarInteractionGeometry(buildPoint(300, 150), chartBounds, 2, 0, {group: {yKeys, index: 1}});

        // When their hit areas are compared
        // Then they sit one above the other with the same thickness, not at the same y
        expect(first?.height).toBeCloseTo(second?.height ?? 0);
        expect((first?.y ?? 0) + (first?.height ?? 0)).toBeLessThanOrEqual(second?.y ?? 0);
    });
});

describe('isCursorInHorizontalBar', () => {
    it('hits only inside the horizontal bar rect', () => {
        // Given a bar centered at x=175 that is 250 wide and 16 tall from y=92
        const args = [175, 92, 250, 16] as const;

        // When the cursor is inside the bar, past its end, or in the gap below it
        // Then only the cursor inside the bar hits
        expect(isCursorInHorizontalBar(200, 100, ...args)).toBe(true);
        expect(isCursorInHorizontalBar(320, 100, ...args)).toBe(false);
        expect(isCursorInHorizontalBar(200, 120, ...args)).toBe(false);
    });
});
