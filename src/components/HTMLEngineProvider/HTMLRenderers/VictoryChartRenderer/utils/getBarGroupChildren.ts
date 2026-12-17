import type {TNode} from '@native-html/render';

/** Returns the bars of a `<victorygroup>` in the order they are drawn, reversed to match the legacy Victory chart. */
function getBarGroupChildren(groupNode: TNode): TNode[] {
    return groupNode.children.filter((child) => child.tagName === 'victorybar').reverse();
}

export default getBarGroupChildren;
