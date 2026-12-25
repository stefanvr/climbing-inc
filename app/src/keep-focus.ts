// A render that comes from another read puts new nodes in the page. The control that has the keyboard focus must
// keep it, with its text selection: a node that comes back keeps the focus (Available routes and Today keep their nodes), and a
// new node with the same `data-keep` takes it (the date bar of a fresh Today view).
// A node that is in both lists stays where it is, so that a focused field is never detached: a detached field
// loses its focus, and a browser may fire a change event for the half-typed text.
export function replaceKeepingFocus(host: HTMLElement, kids: Node[]): void {
  const active = document.activeElement;
  const key = active instanceof HTMLElement ? active.dataset.keep : undefined;
  const range = active instanceof HTMLInputElement && host.contains(active) ? [active.selectionStart, active.selectionEnd] as const : null;
  const keep = new Set<Node>(kids);
  for (const c of [...host.childNodes]) if (!keep.has(c)) c.remove();
  kids.forEach((k, i) => { if (host.childNodes[i] !== k) host.insertBefore(k, host.childNodes[i] ?? null); });
  if (active instanceof HTMLElement && active !== document.body && host.contains(active)) {
    if (document.activeElement !== active) active.focus();
    if (range && active instanceof HTMLInputElement && range[0] !== null && range[1] !== null) active.setSelectionRange(range[0], range[1]);
  } else if (key) host.querySelector<HTMLElement>(`[data-keep="${CSS.escape(key)}"]`)?.focus();
}
