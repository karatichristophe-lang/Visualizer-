// hits: pads that flash on an onset (any, or only in the bass, mid or treble band) and fade out

const names = ["onset", "bass", "mid", "treble"];

export function createHitPads(parent: HTMLElement) {
  const row = document.createElement("div");
  row.className = "pads";
  const pads = names.map((name) => {
    row.insertAdjacentHTML("beforeend", `<div class="pad"><span>${name}</span><b>0</b></div>`);
    const pad = row.lastElementChild as HTMLElement;
    return { pad, count: pad.querySelector("b") as HTMLElement, level: 0, total: 0 };
  });
  parent.appendChild(row);

  return (events: boolean[]) =>
    pads.forEach((p, i) => {
      if (events[i]) {
        p.level = 1;
        p.count.textContent = String(++p.total);
      } else p.level *= 0.88;
      p.pad.style.setProperty("--level", p.level.toFixed(3));
    });
}