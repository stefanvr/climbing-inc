// A toggle chip (scenarios/style.md, L21): a chip in a row where several chips may be on. `aria-pressed` holds the state;
// the check mark of an on chip comes from the stylesheet. Shared by the Catalog views Training and Location and by Stats (Hide repeats).
export function toggleChip(label: string, attrs: Record<string, string>, onPress: (on: boolean) => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "chip toggle";
  b.setAttribute("aria-pressed", "false");
  for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
  b.textContent = label;
  b.addEventListener("click", () => {
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(on));
    onPress(on);
  });
  return b;
}
