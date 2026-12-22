// attractor visualiser entry point (page: lorenz.html)

import { Application } from "pixi.js";
import { Attractor } from "./attractor";
import { systems } from "./systems";
import { TrailView } from "./trailView";
import { linkAudioToAttractor } from "./mapping/attractorMapping";
import { createAudioButton } from "../../ui/audioButton";
import { createSystemSelect } from "./ui/systemSelect";

(async () => {
  // pixi application
  const app = new Application();
  await app.init({ resizeTo: window, antialias: true, background: 0x000000 });
  document.getElementById("pixi-container")!.appendChild(app.canvas);

  // attractor and its view
  const attractor = new Attractor(systems[0]);
  const view = new TrailView(attractor);
  app.stage.addChild(view.container);

  // audio
  const mapping = linkAudioToAttractor(attractor, view);

  // controls: audio button and attractor drop-down
  createAudioButton();
  createSystemSelect(systems, (system) => attractor.setSystem(system));

  // click: restart from a new random point
  app.stage.eventMode = "static";
  app.stage.hitArea = app.screen;
  app.stage.on("pointertap", () => attractor.reset());

  // every frame
  app.ticker.add((ticker) => {
    mapping.update(ticker.deltaMS);
    attractor.update(ticker.deltaMS);
    view.update(ticker.deltaMS, app.screen.width, app.screen.height);
  });
})();