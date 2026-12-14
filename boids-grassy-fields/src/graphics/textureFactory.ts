import { Renderer, Texture, TextureSource, Graphics, FillGradient, Assets } from "pixi.js";
import { Theme } from "./colorTheme";
import { Settings } from "../settings";

export async function getStarlingTextures(): Promise<Texture<TextureSource<any>>[]> {
    const paths = [
        '/assets/starling_new_1.png',
        '/assets/starling_new_2.png',
        '/assets/starling_new_3.png',
        '/assets/starling_new_4.png',
        '/assets/starling_new_5.png',
        '/assets/starling_new_6.png',
    ];
    const loadedMap = await Assets.load<Texture>(paths);
    const textures: Texture[] = paths.map((path) => loadedMap[path]);
    return textures;
}

export async function getGridTileTexture(): Promise<Texture<TextureSource<any>>> {
    if (Settings.INSECT_GRID_CELL_SIZE !== 32) {
        throw new Error(`Currently, there is no tile sprite with size: ${Settings.INSECT_GRID_CELL_SIZE}`);
    }
    const path = '/assets/tile_small_v2.png';
    return await Assets.load<Texture>(path);
}

export function createStarlingTexture(renderer: Renderer): Texture<TextureSource<any>> {
  // Create starling texture
  const starlingGraphics = new Graphics()
  .poly([
        { x: 0, y: 0 },
        { x: 50, y: 20 },
        { x: 0, y: 40 },
        { x: 8, y: 20 }
    ], true)
    .stroke({
        width: 2,
        color: Theme.starling3
    })
    .fill(starlingGradient);

  const starlingTexture = renderer.generateTexture(starlingGraphics);
  starlingGraphics.destroy(); // Clean up the graphics object after generating the texture
  return starlingTexture;
}   

const starlingGradient = new FillGradient({
    type: 'radial',
    center: { x: 0.5, y: 0.5 },
    innerRadius: 0,
    outerCenter: { x: 0.5, y: 0.5 },
    outerRadius: 0.4,
    colorStops: [
        { offset: 0, color: Theme.starling1 }, // Center color
        { offset: 1, color: Theme.starling2 }   // Edge color
    ],
    // Use normalized coordinate system where (0,0) is the top-left and (1,1) is the bottom-right of the shape
    textureSpace: 'local'
});

export function createStarlingShimmerTexture(renderer: Renderer): Texture<TextureSource<any>> {
    const glintGraphics = new Graphics()
    .rect(0, 0, 50, 50)
    .fill({ color: Theme.insectBlink });
    const glintTexture = renderer.generateTexture(glintGraphics);
    glintGraphics.destroy();
    return glintTexture;
}

export function createInsectTexture(renderer: Renderer): Texture<TextureSource<any>> {
    const insectGraphics = new Graphics()
    .circle(0,0,1)
    .stroke({
        width: 1,
        color: '#ffffff'
    });
    
    const insectTexture = renderer.generateTexture(insectGraphics);
    insectGraphics.destroy(); // Clean up the graphics object after generating the texture
    return insectTexture; 
}