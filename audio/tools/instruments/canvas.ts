// building blocks shared by the instruments: panels, readouts and sharp canvases

// a titled panel, returns the element to fill
export function createCard(parent: HTMLElement, title: string, className = ""): HTMLElement {
  const card = document.createElement("article");
  card.className = `card ${className}`;
  card.innerHTML = `<h2>${title}</h2>`;
  parent.appendChild(card);
  return card;
}

// a canvas drawn in logical pixels (width x height), sharp on retina screens, scaled to the width of its panel
export function createCanvas(parent: HTMLElement, width: number, height: number) {
  const ratio = window.devicePixelRatio || 1;
  const canvas = document.createElement("canvas");
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  canvas.style.aspectRatio = `${width} / ${height}`;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not draw on a canvas");
  context.scale(ratio, ratio);
  parent.appendChild(canvas);
  return { canvas, context, width, height };
}

// a line of "label  value" readouts, returns a setter for each value
export function createReadouts(parent: HTMLElement, labels: string[]) {
  const row = document.createElement("div");
  row.className = "readouts";
  const values = labels.map((label) => {
    row.insertAdjacentHTML("beforeend", `<span>${label} <b></b></span>`);
    return row.lastElementChild!.querySelector("b") as HTMLElement;
  });
  parent.appendChild(row);
  return (texts: string[]) => texts.forEach((text, i) => (values[i].textContent = text));
}