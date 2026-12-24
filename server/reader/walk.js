/**
 * Visits everything inside `root`, in reading order. `enter` returns false to
 * skip what is inside a node; `leave` runs after an element that was entered.
 * There is no recursion, so a page nested a million levels deep can't overflow.
 */
export function walk(root, enter, leave = () => {}) {
  let node = root.firstChild;
  while (node) {
    const goIn = enter(node) !== false && node.nodeType === 1;
    if (goIn && node.firstChild) {
      node = node.firstChild;
      continue;
    }
    if (goIn) leave(node);
    while (!node.nextSibling) {
      node = node.parentNode;
      if (!node || node === root) return;
      leave(node);
    }
    node = node.nextSibling;
  }
}
