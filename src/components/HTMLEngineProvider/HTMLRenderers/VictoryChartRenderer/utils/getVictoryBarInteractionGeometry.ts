import BAR_INNER_PADDING from '@components/Charts/barChartConstants';
import type {YKey} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/types';

import type {ChartBounds, PointsArray} from 'victory-native';

import parseOffset from './parseOffset';
import scalePixels from './scalePixels';

const DEFAULT_BETWEEN_GROUP_PADDING = 0.25;

type BarGroupLayoutConfig = {
    yKeys: YKey[];
    index: number;
    barWidth?: number;
    offsetAttribute?: string;
};

type BarSeriesLayoutConfig = {
    barWidth?: number;
    group?: BarGroupLayoutConfig;
};

type BarInteractionGeometry = {
    x: number;
    y: number;
    width: number;
};

type HorizontalBarInteractionGeometry = BarInteractionGeometry & {
    height: number;
};

/** Size of the axis the categories are spread along, which is the vertical one for horizontal bars. */
function getCategoryAxisSize(chartBounds: ChartBounds, isHorizontal: boolean): number {
    return isHorizontal ? chartBounds.bottom - chartBounds.top : chartBounds.right - chartBounds.left;
}

function getUngroupedBarWidth(chartBounds: ChartBounds, pointCount: number, customBarWidth?: number, isHorizontal = false): number {
    if (customBarWidth) {
        return customBarWidth;
    }

    if (pointCount <= 0) {
        return 0;
    }

    const domainWidth = getCategoryAxisSize(chartBounds, isHorizontal);
    const denominator = pointCount - 1 <= 0 ? pointCount : pointCount - 1;
    return ((1 - BAR_INNER_PADDING) * domainWidth) / denominator;
}

function getGroupedBarGeometry(
    chartBounds: ChartBounds,
    pointCount: number,
    group: BarGroupLayoutConfig,
    pixelScale: number,
    isHorizontal = false,
): Pick<BarInteractionGeometry, 'width'> & {centerOffset: number} {
    const groupCount = group.yKeys.length;
    const boundSize = getCategoryAxisSize(chartBounds, isHorizontal);
    const barWidth = scalePixels(group.barWidth, pixelScale);
    const betweenGroupPadding = barWidth ? parseOffset(group.offsetAttribute ?? '', chartBounds, groupCount, barWidth, pointCount, isHorizontal, pixelScale) : DEFAULT_BETWEEN_GROUP_PADDING;
    const groupWidth = ((1 - betweenGroupPadding) * boundSize) / Math.max(1, pointCount);
    const width = barWidth ?? ((1 - BAR_INNER_PADDING) * groupWidth) / Math.max(1, groupCount);
    const gapWidth = (groupWidth - width * groupCount) / Math.max(1, groupCount - 1);
    const centerOffset = -groupWidth / 2 + group.index * (width + gapWidth) + width / 2;

    return {width, centerOffset};
}

/**
 * Returns where a bar is drawn, for hit testing. `barWidth` and the group offset in `seriesConfig` are the raw
 * chart attributes, so `pixelScale` must be the factor the chart is rendered at, as it is for the bars themselves.
 */
function getVictoryBarInteractionGeometry(
    point: PointsArray[number],
    chartBounds: ChartBounds,
    pointCount: number,
    seriesConfig?: BarSeriesLayoutConfig,
    pixelScale = 1,
): BarInteractionGeometry | undefined {
    if (typeof point.y !== 'number') {
        return;
    }

    if (seriesConfig?.group) {
        const groupedGeometry = getGroupedBarGeometry(chartBounds, pointCount, seriesConfig.group, pixelScale);
        return {
            x: point.x + groupedGeometry.centerOffset,
            y: point.y,
            width: groupedGeometry.width,
        };
    }

    return {
        x: point.x,
        y: point.y,
        width: getUngroupedBarWidth(chartBounds, pointCount, scalePixels(seriesConfig?.barWidth, pixelScale)),
    };
}

/**
 * Same as `getVictoryBarInteractionGeometry` for horizontal charts, where `point.x` is the end of the bar and `point.y` the
 * center of its category. Returns the center of the bar along x and its top edge, so the tooltip sits right above the bar.
 */
function getVictoryHorizontalBarInteractionGeometry(
    point: PointsArray[number],
    chartBounds: ChartBounds,
    pointCount: number,
    baselineX: number,
    seriesConfig?: BarSeriesLayoutConfig,
    pixelScale = 1,
): HorizontalBarInteractionGeometry | undefined {
    if (typeof point.y !== 'number') {
        return;
    }

    let centerY = point.y;
    let thickness: number;
    if (seriesConfig?.group) {
        const groupedGeometry = getGroupedBarGeometry(chartBounds, pointCount, seriesConfig.group, pixelScale, true);
        centerY += groupedGeometry.centerOffset;
        thickness = groupedGeometry.width;
    } else {
        thickness = getUngroupedBarWidth(chartBounds, pointCount, scalePixels(seriesConfig?.barWidth, pixelScale), true);
    }

    return {
        x: (baselineX + point.x) / 2,
        y: centerY - thickness / 2,
        width: Math.abs(point.x - baselineX),
        height: thickness,
    };
}

function isCursorInHorizontalBar(cursorX: number, cursorY: number, targetX: number, targetY: number, width: number, height: number): boolean {
    'worklet';

    if (height <= 0) {
        return false;
    }

    return Math.abs(cursorX - targetX) <= width / 2 && cursorY >= targetY && cursorY <= targetY + height;
}

function isCursorInVerticalBar(cursorX: number, cursorY: number, targetX: number, targetY: number, width: number, yZero: number): boolean {
    'worklet';

    if (width <= 0) {
        return false;
    }

    const barLeft = targetX - width / 2;
    const barRight = targetX + width / 2;
    const barTop = Math.min(targetY, yZero);
    const barBottom = Math.max(targetY, yZero);

    return cursorX >= barLeft && cursorX <= barRight && cursorY >= barTop && cursorY <= barBottom;
}

export {getVictoryBarInteractionGeometry, getVictoryHorizontalBarInteractionGeometry, isCursorInHorizontalBar, isCursorInVerticalBar};
export type {BarSeriesLayoutConfig};
