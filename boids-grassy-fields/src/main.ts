import { Application, Graphics, Assets } from "pixi.js";
import { Starling } from "./main classes/starling";
import { Insect } from "./main classes/insect"
import { createInsectTexture, createStarlingShimmerTexture, getStarlingTextures } from "./graphics/textureFactory";
import { Theme } from "./graphics/colorTheme";
import { Settings } from "./settings";
import { Blink } from "./minor types/blink";
import { StarlingGroup } from "./main classes/starlingGroup";
import { Vector, vectorDistance } from "./auxilliary files/vector";
import { randomPosOutsideRectangle } from "./auxilliary files/helperFunctions";
import { TickLogger } from "./auxilliary files/tickLogger";
import { InsectGrid } from "./main classes/insectGrid";

// audio mapping imports
import { audioVisuals, linkLoudnessToBackground } from "./mapping/boidsMapping";

(async () => {
  // Create a new application
  const app = new Application();

  // Initialize the application
  await app.init({
    background: Theme.background,
    resizeTo: window,
    antialias: true, // attempt to smooth edges
  });

  // Append the application canvas to the document body
  document.getElementById("pixi-container")!.appendChild(app.canvas);

  // background color mapped to loudness
  linkLoudnessToBackground(app, Theme.background);

  // Make the stage clickable
  app.stage.eventMode = 'static';
  app.stage.hitArea = app.screen;

  const tl = new TickLogger(120, true); // Log every 120 ticks

  // Create textures for starling and insect
  const starlingTextures = await getStarlingTextures();
  const starlingShimmerTexture = createStarlingShimmerTexture(app.renderer);
  const insectTexture = createInsectTexture(app.renderer);

  // Initialize arrays
  const starlings: Starling[] = [];
  const insects: Insect[] = [];
  const blinks: Blink[] = [];
  const starlingGroups: StarlingGroup[] = [];

  const debugGraphics = new Graphics();
  app.stage.addChild(debugGraphics);

  let debugMode = false;
  // Toggle debug mode on 'd' key press
  window.addEventListener('keydown', (event) => {
    if (event.key === 'd') {
      debugMode = !debugMode;
      app.canvas.style.border = debugMode ? '3px solid red' : '3px solid transparent'; // Add or remove border based on debug mode
    }
  });

  app.stage.on('pointertap', (event) => {
    // Check if a starling was clicked
    const clickPos = new Vector(event.x, event.y);
    const clickedStarling = starlings.find(
      (s) => vectorDistance(clickPos, s.position) <= 25
    );
    // Toggle logging for the clicked starling if one was clicked, otherwise create a new starling
    if (clickedStarling) {
      clickedStarling.toggleLogging();
      return; // Exit if a starling was clicked
    }

    if (Settings.STARLING_SPAWN_ON_CLICK && starlings.length < Settings.STARLING_MAX_AMOUNT) {

      // Create new starling at the click position
      const starling = new Starling(starlingTextures, starlingShimmerTexture, event.x, event.y, app.screen.width, app.screen.height, debugGraphics, tl);
      const starlingGroup = new StarlingGroup([starling], debugGraphics);
      console.log(`Created starling at (${event.x}, ${event.y}) with velocity (${starling.velocity.x.toFixed(2)}, ${starling.velocity.y.toFixed(2)})`);
      starlings.push(starling);
      starlingGroups.push(starlingGroup);
      app.stage.addChild(starling.spriteContainer.container);
    }
  });

  let insectTicker = 0;
  let starlingTicker = Settings.STARLING_TICK_RATE; // set to max to spawn a starling immediately

  app.ticker.add(() => {
    debugGraphics.clear();

    tl.tick();

    const insectGrid = new InsectGrid();

    // add insects at a regular interval
    insectTicker++;
    if (insectTicker >= Settings.INSECT_TICK_RATE) {
      insectTicker = 0;
      const insect = new Insect(insectTexture, Math.random() * app.screen.width, Math.random() * app.screen.height);
      insects.push(insect);
      app.stage.addChild(insect.sprite);
    }

    // remove old blinks
    for (let i = blinks.length - 1; i >= 0; i--) {
      blinks[i].lifetime--;
      if (blinks[i].lifetime <= 0) {
        blinks.splice(i, 1);
      }
    }

    // update existing insects
    for (const insect of insects) {
      if (!insect.getIsDead()) {
        insect.update(blinks, audioVisuals.insectGlow, audioVisuals.triggerInsectBlink);
        insectGrid.addInsect(insect);
      }
    }
    // create new insects from duplication, and remove dead insects
    for (let i = insects.length - 1; i >= 0; i--) {
      const insect = insects[i];
      if (insect.getIsDead()) {
        insects.splice(i, 1);
      }
      else if (insect.wantsToDuplicate()) {
        const insect = new Insect(insectTexture, insects[i].position.x, insects[i].position.y);
        insects.push(insect);
        app.stage.addChild(insect.sprite);
      }
    }

    // add starlings at a regular interval
    starlingTicker++;
    if (starlingTicker >= Settings.STARLING_TICK_RATE) {
      starlingTicker = 0;

      if (Settings.STARLING_SPAWN_RANDOMLY && starlings.length < Settings.STARLING_MAX_AMOUNT) {
        const randomPos: Vector = randomPosOutsideRectangle(app.screen);
        const starling = new Starling(starlingTextures, starlingShimmerTexture, randomPos.x, randomPos.y, app.screen.width, app.screen.height, debugGraphics, tl);
        const starlingGroup = new StarlingGroup([starling], debugGraphics);
        console.log(`Created starling at (${randomPos.x}, ${randomPos.y}) with velocity (${starling.velocity.x.toFixed(2)}, ${starling.velocity.y.toFixed(2)})`);
        starlings.push(starling);
        starlingGroups.push(starlingGroup);
        app.stage.addChild(starling.spriteContainer.container);
      }
    }

    // update starling groups
    for (let i = starlingGroups.length - 1; i >= 0; i--) {
      starlingGroups[i].update(starlingGroups, i); // this might remove the group from the array
    }

    // update starlings in each group
    for (const starlingGroup of starlingGroups) {
      const groupVelocity = starlingGroup.getVelocity();
      const groupCenter = starlingGroup.getCenterOfGroup();
      const groupRadius = starlingGroup.getRadius();

      if (debugMode) {
        starlingGroup.drawDebug();
      }
      for (const starling of starlingGroup.getMembers()) {
        if (debugMode) {
          starling.drawDebug();
        }
        starling.steer(starlings, groupVelocity, groupCenter, groupRadius);
        starling.eatInsects(insectGrid);
      }
    }
  });
})();
