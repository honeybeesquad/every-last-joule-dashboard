/**
 * Change an element's text in place.
 *
 * `textContent = …` swaps the text node for a new one, and any node coming or
 * going has the browser check the stylesheet's :has() rules again. On a
 * mid-range phone that was 4 to 5 ms for each figure the clock moved, against
 * nothing for changing the node's own value.
 */
export function setText(el: Element, text: string): void {
  const node = el.firstChild;
  if (node?.nodeType === 3 && !node.nextSibling) {
    if (node.nodeValue !== text) node.nodeValue = text;
  } else {
    el.textContent = text;
  }
}
