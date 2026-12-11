import * as PIXI from 'pixi.js';
import { randomVector, Vector, vectorDistance, vectorSub, zeroVector } from '../auxilliary files/vector';
import { Theme } from '../graphics/colorTheme';
import { getColorComponents, ColorComponents, randomEntry, mixColors } from '../auxilliary files/helperFunctions';
import { Settings } from '../settings';
import { Blink, createBlink } from '../minor types/blink';

export class Insect {
    public position: Vector;
    public sprite: PIXI.Sprite;

    private lifetime: number;
    private dyingTimeLeft: number;
    private velocity: Vector = zeroVector();
    private blinkCooldownLeft: number;
    private hasBlinkedRecently: boolean = false;
    private originalColor: PIXI.ColorSource;
    private originalColorComponents: ColorComponents;
    private blinkColorComponents: ColorComponents = getColorComponents(Theme.insectBlink);
    private isDying = false; // Flag to indicate if the insect is in the process of dying (fading out)
    private isDead = false; // Flag to indicate if the insect is dead and should be removed

    constructor(
        texture: PIXI.Texture<PIXI.TextureSource<any>>,
        x: number,
        y: number
    ) {
        const xPos = Math.round(x);
        const yPos = Math.round(y);
        this.position = new Vector(xPos, yPos);
        this.steerRandomly();

        this.blinkCooldownLeft = Settings.INSECT_BLINK_COOLDOWN;
        this.dyingTimeLeft = Settings.INSECT_DYING_TIME;
        this.lifetime = this.calculateLifetime();

        this.sprite = new PIXI.Sprite(texture);
        const insectColors: PIXI.ColorSource[] = [Theme.insect1, Theme.insect2, Theme.insect3];
        const randomColor = randomEntry(insectColors);
        this.originalColor = randomColor;
        this.originalColorComponents = getColorComponents(randomColor.toString());
        this.sprite.tint = randomColor;
        this.sprite.x = xPos;
        this.sprite.y = yPos;
    }

    private calculateLifetime(): number {
        return Settings.INSECT_LIFETIME_MIN + Math.random() * (Settings.INSECT_LIFETIME_MAX - Settings.INSECT_LIFETIME_MIN)
    }

    private steerRandomly() {
        var direction = randomVector();
        this.velocity.add(direction);
    }

    update(blinks: Blink[]) {
        if (this.isDying) {
            this.dyingTimeLeft--;
            this.sprite.alpha = this.dyingTimeLeft / Settings.INSECT_DYING_TIME; // Fade out effect
            if (this.dyingTimeLeft <= 0) {
                this.sprite.destroy(); // Remove the sprite from the stage
                this.isDead = true; // Mark the insect as dead for removal from the array
            }
            return; // Exit early if the insect is dying, no further updates needed
        }

        const nearestValidBlink = this.handleBlink(blinks);
        if (nearestValidBlink) {
            const directionToBlink = vectorSub(nearestValidBlink, this.position);
            directionToBlink.normalize();
            this.velocity.add(directionToBlink);
        }

        var wantsToMoveRandomly = Math.random() <= Settings.INSECT_CHANCE_TO_MOVE;
        if (!nearestValidBlink && wantsToMoveRandomly) {
            this.steerRandomly();
        }
        this.velocity.limit(Settings.INSECT_SPEED);
        this.position.add(this.velocity);
        this.sprite.x = this.position.x;
        this.sprite.y = this.position.y;

        this.lifetime--
        if (this.lifetime <= 0) {
            this.isDying = true;
        }
    }

    private handleBlink(blinks: Blink[]): Vector | null {
        var nearestValidBlinkPosition: Vector | null = null;
        if (this.hasBlinkedRecently) {
            this.blinkCooldownLeft--;
            if (this.blinkCooldownLeft <= 0) {
                this.sprite.tint = this.originalColor;
                this.hasBlinkedRecently = false;
                this.blinkCooldownLeft = Settings.INSECT_BLINK_COOLDOWN;
            } else {
                const blinkProgress = 1 - (this.blinkCooldownLeft / Settings.INSECT_BLINK_COOLDOWN);
                const flashAmount = 1 - blinkProgress; // Amount of blink color to mix in (1 at start, 0 at end)
                const { r, g, b } = mixColors(this.originalColorComponents, this.blinkColorComponents, flashAmount);

                this.sprite.tint = (r << 16) | (g << 8) | b;
            }
        } else {
            var wantsToBlinkSelf = Math.random() <= Settings.INSECT_CHANCE_TO_BLINK;
            var wantsToBlinkFromNearby = false;
            for (const blink of blinks) {
                const distanceToBlink = vectorDistance(this.position, blink.position);
                const withinDistance = distanceToBlink <= Settings.INSECT_BLINK_SPREAD_DISTANCE;
                const withinReactionTime = blink.lifetime <= (Settings.INSECT_BLINK_DURATION - Settings.INSECT_BLINK_REACTION_TIME);
                if (withinDistance && withinReactionTime) {
                    wantsToBlinkFromNearby = true;
                    if (!nearestValidBlinkPosition || distanceToBlink < vectorDistance(this.position, nearestValidBlinkPosition)) {
                        nearestValidBlinkPosition = blink.position;
                    }
                }
            }

            if (wantsToBlinkSelf || wantsToBlinkFromNearby) {
                // do the blink
                this.sprite.tint = Theme.insectBlink;
                this.hasBlinkedRecently = true;
                blinks.push(createBlink(this.position));
            }
        }
        return nearestValidBlinkPosition;
    }

    wantsToDuplicate(): boolean {
        return Math.random() <= Settings.INSECT_CHANCE_TO_DUPLICATE;
    }

    getIsDead(): boolean {
        return this.isDead;
    }

    setEaten() {
        this.sprite.destroy(); // Remove the sprite from the stage
        this.isDead = true;
    }
}
