import { Application, Graphics, TextureStyle } from "pixi.js";
import { Starling } from "./main classes/starling";
import { Insect } from "./main classes/insect"
import { createInsectTexture, createStarlingShimmerTexture, getStarlingTextures, getGridTileTexture } from "./graphics/textureFactory";
import { ClickMode, Settings, currentClickMode } from "./settings";
import { Blink } from "./minor types/blink";
import { StarlingGroup } from "./main classes/starlingGroup";
import { Vector, vectorDistance } from "./auxilliary files/vector";
import { randomPosOutsideRectangle } from "./auxilliary files/helperFunctions";
import { TickLogger } from "./auxilliary files/tickLogger";
import { Grid } from "./main classes/grid";
import { Theme } from "./graphics/colorTheme";

// rendering layers
const BACKGROUND_LAYER = 1;
const INSECT_LAYER = 2;
const DEBUG_LAYER = 3;
const STARLING_LAYER = 4;
const CLOUD_LAYER = 5;//test clouds layer

// audio mapping imports
  import { linkLoudnessToBackground } from "./mapping/boidsMapping";

(async () => {
  // Create a new application
  const app = new Application();

  // Initialize the application
  await app.init({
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
  app.stage.sortableChildren = true; // Enable sorting of children based on zIndex

  TextureStyle.defaultOptions.scaleMode = 'nearest';

  const tl = new TickLogger(120, true); // Log every 120 ticks

  // Create textures for starling and insect
  const starlingTextures = await getStarlingTextures();
  const starlingShimmerTexture = createStarlingShimmerTexture(app.renderer);
  const insectTexture = createInsectTexture(app.renderer);
  const tileTexture = await getGridTileTexture();

  // Initialize arrays
  const starlings: Starling[] = [];
  const insects: Insect[] = [];
  const blinks: Blink[] = [];
  const starlingGroups: StarlingGroup[] = [];

  const debugGraphics = new Graphics();
  debugGraphics.zIndex = DEBUG_LAYER;
  app.stage.addChild(debugGraphics);

  const grid = new Grid(tileTexture, app.screen.width, app.screen.height, debugGraphics);
  grid.gridContainer.zIndex = BACKGROUND_LAYER;
  app.stage.addChild(grid.gridContainer);


  grid.cloudsLayer.container.zIndex = CLOUD_LAYER;//test clouds
  app.stage.addChild(grid.cloudsLayer.container);// test clouds 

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

    if (currentClickMode === ClickMode.LOGGING_TOGGLE) {
      const clickedStarling = starlings.find(
        (s) => vectorDistance(clickPos, s.position) <= 25
      );
      // Toggle logging for the clicked starling if one was clicked, otherwise create a new starling
      if (clickedStarling) {
        clickedStarling.toggleLogging();
      }
    }
    else if (currentClickMode === ClickMode.STARLING_SPAWN && starlings.length < Settings.STARLING_MAX_AMOUNT) {
      // Create new starling at the click position
      const starling = new Starling(starlingTextures, starlingShimmerTexture, event.x, event.y, app.screen.width, app.screen.height, debugGraphics, tl);
      const starlingGroup = new StarlingGroup([starling], debugGraphics);
      console.log(`Created starling at (${event.x}, ${event.y}) with velocity (${starling.velocity.x.toFixed(2)}, ${starling.velocity.y.toFixed(2)})`);
      starlings.push(starling);
      starlingGroups.push(starlingGroup);
      starling.spriteContainer.container.zIndex = STARLING_LAYER;
      app.stage.addChild(starling.spriteContainer.container);
    }
    else if (currentClickMode === ClickMode.SHOCKWAVE) {
      grid.createShockwave(clickPos);
    }
  });

  let insectTicker = 0;
  let starlingTicker = Settings.STARLING_TICK_RATE; // set to max to spawn a starling immediately

  app.ticker.add(() => {
    debugGraphics.clear();

    tl.tick();

    grid.update(); // Clear the grid at the start of each tick

    // add insects at a regular interval
    insectTicker++;
    if (insectTicker >= Settings.INSECT_TICK_RATE) {
      insectTicker = 0;
      const insect = new Insect(insectTexture, Math.random() * app.screen.width, Math.random() * app.screen.height);
      insects.push(insect);
      insect.sprite.zIndex = INSECT_LAYER;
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
        insect.update(blinks);
        grid.addInsect(insect);
      }
    }

    if (debugMode) {
      grid.drawDebug();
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
        insect.sprite.zIndex = INSECT_LAYER;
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
        starling.spriteContainer.container.zIndex = STARLING_LAYER;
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
        starling.eatInsects(grid);
      }
    }
  });
})();
