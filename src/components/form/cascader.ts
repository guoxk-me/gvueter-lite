import type { SelectOptionValue, TreeOptionNode } from './types';

// AI modified: each selected key belongs to its parent, so sibling branches may reuse keys.
export function cascaderLevels(
  roots: readonly TreeOptionNode<SelectOptionValue>[],
  path: readonly SelectOptionValue[],
) {
  const levels: {
    options: readonly TreeOptionNode<SelectOptionValue>[];
    selected?: TreeOptionNode<SelectOptionValue>;
  }[] = [];
  let options = roots;
  do {
    const selected = options.find((node) => node.value === path[levels.length]);
    levels.push({ options, selected });
    options = selected?.children ?? [];
  } while (options.length);
  return levels;
}
