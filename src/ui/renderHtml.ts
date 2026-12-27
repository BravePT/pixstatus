const renderedHtml = new WeakMap<HTMLElement, string>();

/** Writes markup only when it changed, so refreshes do not re-announce or repaint it. */
export function renderHtml(element: HTMLElement, html: string): void {
  if (renderedHtml.get(element) === html) {
    return;
  }

  renderedHtml.set(element, html);
  element.innerHTML = html;
}
