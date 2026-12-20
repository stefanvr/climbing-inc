// A render that comes from another read replaces the nodes of the page. The control that has the keyboard focus must
// keep it: a node that comes back keeps the focus (Menu keeps its nodes), and a new node with the same `data-keep` takes it
// (Today builds new nodes).
export function replaceKeepingFocus(host: HTMLElement, kids: Node[]): void {
  const active = document.activeElement;
  const key = active instanceof HTMLElement ? active.dataset.keep : undefined;
  host.replaceChildren(...kids);
  if (active instanceof HTMLElement && active !== document.body && host.contains(active)) active.focus();
  else if (key) host.querySelector<HTMLElement>(`[data-keep="${CSS.escape(key)}"]`)?.focus();
}
