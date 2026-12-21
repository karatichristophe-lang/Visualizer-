// drop-down to choose the attractor

import type { System } from "../systems";

export function createSystemSelect(systems: readonly System[], onChange: (system: System) => void): () => void {
  // drop-down, under the audio button
  const select = document.createElement("select");
  select.style.cssText =
    "position:fixed;top:56px;left:12px;z-index:10;padding:7px 10px;font:14px system-ui,sans-serif;" +
    "border:0;border-radius:6px;background:#222;color:#fff;cursor:pointer;opacity:0.85;text-transform:capitalize";
  for (const system of systems) select.add(new Option(system.name, system.name));
  document.body.appendChild(select);

  // choice: start the new attractor
  select.addEventListener("change", () => {
    select.blur();
    const system = systems.find((s) => s.name === select.value);
    if (system) onChange(system);
  });

  // remove
  return () => select.remove();
}