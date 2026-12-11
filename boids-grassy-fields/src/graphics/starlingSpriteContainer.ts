import * as PIXI from 'pixi.js';
import { Vector } from '../auxilliary files/vector';
import { Theme } from './colorTheme';

export class StarlingSpriteContainer {
    public container: PIXI.Container;

    constructor(
        textures: PIXI.Texture<PIXI.TextureSource<any>>[],
        shimmerTexture: PIXI.Texture<PIXI.TextureSource<any>>,
        position: Vector,
        velocity: Vector
    ) {
        const container = new PIXI.Container();
        container.x = position.x;
        container.y = position.y;
        // container.scale.set(Settings.STARLING_SIZE_SCALE); // Scale down the sprite for better visibility
        container.rotation = Math.atan2(velocity.y, velocity.x);

        const animatedSprite = new PIXI.AnimatedSprite(textures);
        animatedSprite.animationSpeed = 0.2;
        animatedSprite.anchor.set(0.5); // Set the anchor to the center of the sprite for proper rotation
        animatedSprite.label = "mainSprite"
        animatedSprite.rotation = Math.PI / 2;
        animatedSprite.play();

        const shimmerSprite = new PIXI.Sprite(shimmerTexture);
        shimmerSprite.anchor.set(0.5);
        shimmerSprite.visible = false;
        shimmerSprite.tint = Theme.insectBlink;
        shimmerSprite.label = "shimmer"

        const maskSprite = new PIXI.Sprite(textures[0]);
        maskSprite.tint = Theme.white;
        maskSprite.anchor.set(0.5);
        shimmerSprite.mask = maskSprite;

        container.addChild(animatedSprite);
        container.addChild(maskSprite);
        container.addChild(shimmerSprite);
        this.container = container;
    }

    public setPosition(position: Vector) {
        this.container.x = position.x;
        this.container.y = position.y;
    }

    public setRotation(targetAngle: number) {
        this.container.rotation = targetAngle;
    }

    public setShimmerVisible(visible: boolean) {
        const shimmerSprite = this.container.getChildByLabel("shimmer") as PIXI.Sprite;
        shimmerSprite.visible = visible;
    }

    public setShimmerProgress(progress: number) {
        const mainSprite = this.container.getChildByLabel("mainSprite") as PIXI.Sprite;
        const shimmerSprite = this.container.getChildByLabel("shimmer") as PIXI.Sprite;
        // Sweep from head (+halfWidth) to tail (-halfWidth)
        const halfWidth = mainSprite.texture.width * 0.6;
        shimmerSprite.x = halfWidth - (progress * halfWidth * 2);
    }

    public getMainSprite(): PIXI.Sprite {
        return this.container.getChildByLabel("mainSprite") as PIXI.Sprite;
    }
}