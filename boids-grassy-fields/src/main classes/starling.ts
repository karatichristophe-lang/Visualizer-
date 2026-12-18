import * as PIXI from 'pixi.js';
import { Vector, randomVector, zeroVector, vectorDistance, vectorSub } from '../auxilliary files/vector';
import { DebugTheme, Theme } from '../graphics/colorTheme';
import { Settings } from '../settings';
import { TickLogger } from '../auxilliary files/tickLogger';
import { Grid } from './grid';
import { Insect } from './insect';
import { StarlingSpriteContainer } from '../graphics/starlingSpriteContainer';

export class Starling {
    private static readonly CRUISE_SPEED = Settings.STARLING_CRUISE_SPEED; // Cruise speed is half of max speed
    private static readonly MAX_SPEED = Starling.CRUISE_SPEED * Settings.STARLING_MAX_SPEED_FACTOR; // Max speed is a factor of cruise speed

    private static readonly ALIGNMENT_FORCE = Settings.STARLING_ALIGN_FORCE * Starling.CRUISE_SPEED;
    private static readonly AVOID_FORCE = Settings.STARLING_AVOID_FORCE * Starling.CRUISE_SPEED;
    private static readonly BORDER_AVOID_FORCE = Settings.STARLING_BORDER_AVOID_FORCE * Starling.CRUISE_SPEED;
    private static readonly BASS_PULSE_RADIUS_SCALE = 0.55; // Perpendicular expand/contract amount
    private static readonly BASS_PULSE_SMOOTHING = 0.15;    // Lower = smoother/softer, higher = snappier

    public spriteContainer: StarlingSpriteContainer;
    private shimmerProgress: number = -1;
    private smoothPulseOffset: Vector = zeroVector(); // <-- CHANGED (2D smoothed perpendicular offset)
    public position: Vector;
    public velocity: Vector;
    private acceleration: Vector;

    private avoidForce: Vector = zeroVector();
    private alignmentForce: Vector = zeroVector();
    private borderAvoidForce: Vector = zeroVector();
    private cohesionForce: Vector = zeroVector();

    private shouldExceedCruiseSpeed: boolean = false; // Flag to determine if the starling should exceed cruise speed

    private screenWidth: number;
    private screenHeight: number;

    private debugGraphics: PIXI.Graphics; // Optional graphics object for debug drawing
    private tl: TickLogger; // TickLogger instance for logging
    private loggingEnabled: boolean = false; // Flag to enable or disable logging

    constructor(
        textures: PIXI.Texture<PIXI.TextureSource<any>>[],
        shimmerTexture: PIXI.Texture<PIXI.TextureSource<any>>,
        x: number,
        y: number,
        screenWidth: number,
        screenHeight: number,
        debugGraphics: PIXI.Graphics,
        tl: TickLogger
    ) {
        this.screenWidth = screenWidth;
        this.screenHeight = screenHeight;
        this.debugGraphics = debugGraphics;
        this.tl = tl;

        this.position = new Vector(x, y);
        this.velocity = randomVector();
        this.acceleration = zeroVector();

        // Sprite graphics      
        this.spriteContainer = new StarlingSpriteContainer(textures, shimmerTexture, this.position, this.velocity);
    }


    steer(
        starlings: Starling[],
        groupVelocity: Vector,
        groupCenter: Vector,
        groupRadius: number,
        speedMultiplier: number = 1,
        bassPulse: number = 0
    ) {
        this.avoidForce = zeroVector();
        this.alignmentForce = zeroVector();
        this.borderAvoidForce = zeroVector();
        this.cohesionForce = zeroVector();
        this.shouldExceedCruiseSpeed = false;

        const cruiseSpeed = Starling.CRUISE_SPEED * speedMultiplier;
        const maxSpeed = Starling.MAX_SPEED * speedMultiplier;

        for (const other of starlings) {
            if (other === this) continue;

            const distance = vectorDistance(this.position, other.position);

            // avoid other starlings getting too close
            if (distance < Settings.STARLING_AVOID_DISTANCE) {
                const contribution = vectorSub(this.position, other.position);
                contribution.normalize();
                contribution.scale(1 / distance); // divide by distance to make the force stronger when closer
                this.avoidForce.add(contribution);
            }
        }

        if (groupVelocity.length > 0) {
            groupVelocity.normalize();
            groupVelocity.scale(cruiseSpeed); // Scale to current cruise speed
            this.alignmentForce = vectorSub(groupVelocity, this.velocity);
        }

        this.borderAvoidForce = this.computeBorderAvoidanceForce();
        this.borderAvoidForce.limit(Starling.BORDER_AVOID_FORCE * speedMultiplier); // Limit the border avoidance force
        this.applyForce(this.borderAvoidForce);

        this.avoidForce.limit(Starling.AVOID_FORCE * speedMultiplier); // Limit the avoidance force
        this.applyForce(this.avoidForce);

        this.alignmentForce.limit(Starling.ALIGNMENT_FORCE * speedMultiplier); // Limit the alignment force
        this.applyForce(this.alignmentForce);

        this.cohesionForce = this.computeCohesionForce(groupCenter, groupRadius);
        this.cohesionForce.limit(Settings.STARLING_COHESION_FORCE);
        this.applyForce(this.cohesionForce);

        this.log(() => `Starling at (${this.position.x.toFixed(2)}, ${this.position.y.toFixed(2)}) has forces - Avoid: (${this.avoidForce.x.toFixed(2)}, ${this.avoidForce.y.toFixed(2)}), Alignment: (${this.alignmentForce.x.toFixed(2)}, ${this.alignmentForce.y.toFixed(2)}), Border Avoid: (${this.borderAvoidForce.x.toFixed(2)}, ${this.borderAvoidForce.y.toFixed(2)}), Cohesion: (${this.cohesionForce.x.toFixed(2)}, ${this.cohesionForce.y.toFixed(2)})`);

        // Gradually increase velocity if no other forces are acting and below cruise speed
        var noOtherForces = this.avoidForce.length === 0 && this.alignmentForce.length === 0 && this.borderAvoidForce.length === 0;
        if (noOtherForces && this.velocity.length < cruiseSpeed) {
            const thrust = new Vector(this.velocity.x, this.velocity.y);
            thrust.limit(Settings.STARLING_SPEED_UP_SCALAR);
            this.applyForce(thrust);
        }

        this.updatePosition(cruiseSpeed, maxSpeed, groupCenter, groupVelocity, bassPulse); // <-- CHANGED
    }

    private computeBorderAvoidanceForce(): Vector {
        const avoidForce = zeroVector();

        if (this.position.x < Settings.STARLING_BORDER_AVOID_DISTANCE) {
            avoidForce.add(new Vector(1, 0));
        }
        if (this.position.x > this.screenWidth - Settings.STARLING_BORDER_AVOID_DISTANCE) {
            avoidForce.add(new Vector(-1, 0));
        }
        if (this.position.y < Settings.STARLING_BORDER_AVOID_DISTANCE) {
            avoidForce.add(new Vector(0, 1));
        }
        if (this.position.y > this.screenHeight - Settings.STARLING_BORDER_AVOID_DISTANCE) {
            avoidForce.add(new Vector(0, -1));
        }
        return avoidForce;
    }

    private computeCohesionForce(groupCenter: Vector, groupRadius: number): Vector {
        const distanceToCenter = vectorDistance(this.position, groupCenter);
        const deadZoneRadius = groupRadius * Settings.STARLING_GROUP_DEADZONE_RADIUS_PERCENTAGE;
        const distanceToDeadZoneEdge = distanceToCenter - deadZoneRadius;
        if (distanceToDeadZoneEdge <= 0) {
            return zeroVector(); // No cohesion force if within the dead zone
        }
        this.shouldExceedCruiseSpeed = true;

        const cohesionForce = vectorSub(groupCenter, this.position);
        cohesionForce.normalize();
        cohesionForce.scale(distanceToDeadZoneEdge * Settings.STARLING_COHESION_FORCE_SCALAR);
        return cohesionForce;
    }

    public drawDebug() {
        if (!this.debugGraphics) return;
        this.debugGraphics.setStrokeStyle({ width: 2, color: DebugTheme.velocityLine });
        this.debugGraphics.moveTo(this.position.x, this.position.y);
        this.debugGraphics.lineTo(this.position.x + this.velocity.x * 50, this.position.y + this.velocity.y * 50);
        this.debugGraphics.stroke();

        this.debugGraphics.setStrokeStyle({ width: 2, color: DebugTheme.avoidLine });
        this.debugGraphics.moveTo(this.position.x, this.position.y);
        this.debugGraphics.lineTo(this.position.x + this.avoidForce.x * 1000, this.position.y + this.avoidForce.y * 1000);
        this.debugGraphics.stroke();
        this.debugGraphics.circle(this.position.x, this.position.y, Settings.STARLING_AVOID_DISTANCE / 2);
        this.debugGraphics.stroke();

        this.debugGraphics.setStrokeStyle({ width: 2, color: DebugTheme.alignmentLine });
        this.debugGraphics.moveTo(this.position.x, this.position.y);
        this.debugGraphics.lineTo(this.position.x + this.alignmentForce.x * 2000, this.position.y + this.alignmentForce.y * 2000);
        this.debugGraphics.stroke();

        this.debugGraphics.setStrokeStyle({ width: 2, color: DebugTheme.borderAvoidLine });
        this.debugGraphics.moveTo(this.position.x, this.position.y);
        this.debugGraphics.lineTo(this.position.x + this.borderAvoidForce.x * 2000, this.position.y + this.borderAvoidForce.y * 2000);
        this.debugGraphics.stroke();

        this.debugGraphics.setStrokeStyle({ width: 2, color: DebugTheme.cohesionLine });
        this.debugGraphics.moveTo(this.position.x, this.position.y);
        this.debugGraphics.lineTo(this.position.x + this.cohesionForce.x * 2000, this.position.y + this.cohesionForce.y * 2000);
        this.debugGraphics.stroke();
    }

    private applyForce(force: Vector) {
        this.acceleration.add(force);
    }

    private updatePosition(cruiseSpeed: number, maxSpeed: number, groupCenter: Vector, groupVelocity: Vector, bassPulse: number) { // <-- CHANGED
        this.velocity.add(this.acceleration);
        const speedLimit = this.shouldExceedCruiseSpeed ? maxSpeed : cruiseSpeed;
        if (!this.shouldExceedCruiseSpeed && this.velocity.length > cruiseSpeed) {
            // Smoothly bleed off sprint speed once back inside the deadzone
            this.velocity.scale(0.98);
        }
        this.velocity.limit(speedLimit);
        this.position.add(this.velocity);

        // Expand/contract flock perpendicular to its flight direction with smoothing // <-- CHANGED
        const dir = groupVelocity.length > 0.001 ? groupVelocity : this.velocity; // <-- ADDED
        let targetOffsetX = 0; // <-- ADDED
        let targetOffsetY = 0; // <-- ADDED

        if (dir.length > 0.001) { // <-- ADDED
            const perpX = -dir.y / dir.length; // <-- ADDED
            const perpY = dir.x / dir.length;  // <-- ADDED

            const dx = this.position.x - groupCenter.x; // <-- ADDED
            const dy = this.position.y - groupCenter.y; // <-- ADDED
            const lateralDist = dx * perpX + dy * perpY; // <-- ADDED

            const pulseDist = lateralDist * bassPulse * Starling.BASS_PULSE_RADIUS_SCALE; // <-- ADDED
            targetOffsetX = perpX * pulseDist; // <-- ADDED
            targetOffsetY = perpY * pulseDist; // <-- ADDED
        } // <-- ADDED

        this.smoothPulseOffset.x += (targetOffsetX - this.smoothPulseOffset.x) * Starling.BASS_PULSE_SMOOTHING; // <-- CHANGED
        this.smoothPulseOffset.y += (targetOffsetY - this.smoothPulseOffset.y) * Starling.BASS_PULSE_SMOOTHING; // <-- CHANGED
        const renderPos = new Vector( // <-- CHANGED
            this.position.x + this.smoothPulseOffset.x, // <-- CHANGED
            this.position.y + this.smoothPulseOffset.y  // <-- CHANGED
        ); // <-- CHANGED

        this.spriteContainer.setPosition(renderPos);
        const targetAngle = Math.atan2(this.velocity.y, this.velocity.x);
        this.spriteContainer.setRotation(targetAngle);

        if (this.shimmerProgress >= 0) {
            this.shimmerProgress += 0.02; // Adjust for faster/slower sweep
            this.spriteContainer.setShimmerProgress(this.shimmerProgress);

            if (this.shimmerProgress >= 1) {
                this.shimmerProgress = -1;
                this.spriteContainer.setShimmerVisible(false);
            }
        }

        this.acceleration = zeroVector(); // Reset acceleration
    }

    public eatInsects(insectGrid: Grid) {
        const { col, row } = insectGrid.getCoordinate(this.position);
        const insects: Insect[] = [];

        for (let dCol = -1; dCol <= 1; dCol++) {
            for (let dRow = -1; dRow <= 1; dRow++) {
                const key = insectGrid.getKey(col + dCol, row + dRow);
                const bucket = insectGrid.getInsectBucket(key);
                if (bucket) {
                    insects.push(...bucket);
                }
            }
        }

        for (const insect of insects) {
            const distance = vectorDistance(this.position, insect.position);
            if (distance <= Settings.STARLING_EAT_DISTANCE) {
                insect.setEaten(); // Mark the insect as eaten
                if (Settings.STARLING_EAT_ANIMATION_ENABLED) {   
                    this.shimmerProgress = 0;
                    this.spriteContainer.setShimmerVisible(true);
                }
            }
        }
    }

    public toggleLogging() {
        this.loggingEnabled = !this.loggingEnabled;
        const mainSprite = this.spriteContainer.getMainSprite();
        mainSprite.tint = this.loggingEnabled ? Theme.black : Theme.white; // Change color to indicate logging state
    }

    private log(message: () => string) {
        if (this.loggingEnabled) {
            this.tl.log(message);
        }
    }
}