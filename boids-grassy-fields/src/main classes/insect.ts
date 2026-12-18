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
    private blinkColorComponents: ColorComponents = { r: 255, g: 255, b: 255 }; // Blink toward pure white
    private blinkStrength: number = 1; // Scales whiteness, brightness, and size with audio energy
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
        this.sprite.alpha = 0.65; // Slightly softer at rest so white high-energy flashes pop clearly
        this.sprite.x = xPos;
        this.sprite.y = yPos;
    }

    private calculateLifetime(): number {
        return Settings.INSECT_LIFETIME_MIN + Math.random() * (Settings.INSECT_LIFETIME_MAX - Settings.INSECT_LIFETIME_MIN);
    }

    private steerRandomly() {
        var direction = randomVector();
        this.velocity.add(direction);
    }

    update(blinks: Blink[], highGlow: number = 0, triggerAudioBlink: boolean = false) {
        if (this.isDying) {
            this.dyingTimeLeft--;
            this.sprite.alpha = this.dyingTimeLeft / Settings.INSECT_DYING_TIME; // Fade out effect
            if (this.dyingTimeLeft <= 0) {
                this.sprite.destroy(); // Remove the sprite from the stage
                this.isDead = true; // Mark the insect as dead for removal from the array
            }
            return; // Exit early if the insect is dying, no further updates needed
        }

        const nearestValidBlink = this.handleBlink(blinks, triggerAudioBlink, highGlow);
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

        this.lifetime--;
        if (this.lifetime <= 0) {
            this.isDying = true;
        }
    }

    private handleBlink(blinks: Blink[], triggerAudioBlink: boolean, highGlow: number): Vector | null {
        var nearestValidBlinkPosition: Vector | null = null;
        // Boost curve so mid-to-high treble energy creates a strong, visible white flare
        const energy = Math.min(1, Math.pow(Math.max(0, highGlow), 0.7));

        if (this.hasBlinkedRecently) {
            this.blinkCooldownLeft--;
            
            if (triggerAudioBlink) {
            this.blinkCooldownLeft = Settings.INSECT_BLINK_COOLDOWN;
             this.blinkStrength = 0.45 + energy * 0.55;
            }
            if (this.blinkCooldownLeft <= 0) {
                // Return to the insect's original random color when the blink finishes
                this.sprite.tint = this.originalColor;
                this.sprite.alpha = 0.65;
                this.sprite.scale.set(1);
                this.hasBlinkedRecently = false;
                this.blinkCooldownLeft = Settings.INSECT_BLINK_COOLDOWN;
            } else {
                const blinkProgress = 1 - (this.blinkCooldownLeft / Settings.INSECT_BLINK_COOLDOWN);
                // Fade from the blink's peak strength back toward the current audio shimmer
                const flashAmount = Math.max((1 - blinkProgress) * this.blinkStrength, energy * 0.85);
                const { r, g, b } = mixColors(this.originalColorComponents, this.blinkColorComponents, flashAmount);

                this.sprite.tint = (r << 16) | (g << 8) | b;
                this.sprite.alpha = 0.65 + flashAmount * 0.35;
                this.sprite.scale.set(1 + flashAmount * 0.9);
            }
        } else {
            // Continuous shimmer: more high energy blends the random color closer to white and swells size
            const idleFlash = energy * 0.85;
            const { r, g, b } = mixColors(this.originalColorComponents, this.blinkColorComponents, idleFlash);
            this.sprite.tint = (r << 16) | (g << 8) | b;
            this.sprite.alpha = 0.65 + idleFlash * 0.35;
            this.sprite.scale.set(1 + idleFlash * 0.75);

            var wantsToBlinkSelf = Math.random() <= Settings.INSECT_CHANCE_TO_BLINK;
            var wantsToBlinkFromAudio = triggerAudioBlink 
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

            if (wantsToBlinkSelf || wantsToBlinkFromNearby || wantsToBlinkFromAudio) {
                // Higher audio energy produces a stronger, whiter, larger blink (0.45 at low energy -> 1.0 at peak)
                this.blinkStrength = 0.45 + energy * 0.55;
                const { r, g, b } = mixColors(this.originalColorComponents, this.blinkColorComponents, this.blinkStrength);

                this.sprite.tint = (r << 16) | (g << 8) | b;
                this.sprite.alpha = 0.65 + this.blinkStrength * 0.35;
                this.sprite.scale.set(1 + this.blinkStrength * 0.9);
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