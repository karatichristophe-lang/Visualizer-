import { Vector, vectorDistance, zeroVector } from "../auxilliary files/vector";
import { Starling } from "./starling";
import { Settings } from "../settings";
import { Graphics } from "pixi.js";
import { DebugTheme } from "../graphics/colorTheme";

export class StarlingGroup {
    private members: Starling[];
    private centerOfGroup: Vector;
    private groupRadius: number;
    private groupVelocity: Vector = zeroVector();
    private debugGraphics: Graphics;

    constructor(starlings: Starling[], debugGraphics: Graphics) {
        if (starlings.length === 0) {
            throw new Error("StarlingGroup must have at least one member.");
        }

        this.members = starlings;
        this.centerOfGroup = this.calculateCenterOfGroup();
        this.groupRadius = this.calculateGroupRadius();
        this.groupVelocity = this.calculateGroupVelocity();
        this.debugGraphics = debugGraphics;
    }

    public update(starlingGroups: StarlingGroup[], ownIndex: number): void {
        if (this.members.length === 0) {
            starlingGroups.splice(ownIndex, 1);
        }

        this.centerOfGroup = this.calculateCenterOfGroup();
        this.groupRadius = this.calculateGroupRadius();
        this.groupVelocity = this.calculateGroupVelocity();

        for (const other of starlingGroups) {
            if (other === this) continue;
            const distance = vectorDistance(this.centerOfGroup, other.centerOfGroup);
            const isBelowMergingSize = (this.getSize() + other.getSize()) <= Settings.STARLING_GROUP_MAX_SIZE;
            if (distance < (this.groupRadius + other.groupRadius) && isBelowMergingSize) {
                other.merge(this);
                starlingGroups.splice(ownIndex, 1);
                return; // Exit after merging to avoid further processing
            }
        }
    }

    public drawDebug() {
        const vel_x_norm = this.groupVelocity.x / (this.groupVelocity.length || 1);
        const vel_y_norm = this.groupVelocity.y / (this.groupVelocity.length || 1);
        this.debugGraphics.setStrokeStyle({ width: 2, color: DebugTheme.starlingGroup });
        this.debugGraphics.moveTo(this.centerOfGroup.x, this.centerOfGroup.y);
        this.debugGraphics.lineTo(this.centerOfGroup.x + vel_x_norm * this.groupRadius, this.centerOfGroup.y + vel_y_norm * this.groupRadius);
        this.debugGraphics.circle(this.centerOfGroup.x, this.centerOfGroup.y, this.groupRadius);
        this.debugGraphics.stroke();

        this.debugGraphics.setStrokeStyle({ width: 2, color: DebugTheme.cohesionLine });
        this.debugGraphics.moveTo(this.centerOfGroup.x, this.centerOfGroup.y);
        this.debugGraphics.circle(this.centerOfGroup.x, this.centerOfGroup.y, this.groupRadius * Settings.STARLING_GROUP_DEADZONE_RADIUS_PERCENTAGE);
        this.debugGraphics.stroke();
    }

    private calculateCenterOfGroup(): Vector {
        let sum = zeroVector();
        for (const starling of this.members) {
            sum.add(starling.position);
        }
        sum.scale(1 / this.members.length);
        return sum;
    }

    private calculateGroupRadius(): number {
        let maxDistance = 0;
        for (const starling of this.members) {
            const distance = vectorDistance(this.centerOfGroup, starling.position);
            if (distance > maxDistance) {
                maxDistance = distance;
            }
        }

        return maxDistance + Settings.STARLING_GROUP_MERGE_DISTANCE;
    }

    private calculateGroupVelocity(): Vector {
        if (this.isSingleStarlingGroup()) {
            return zeroVector(); // No group velocity for a single starling group
        }

        let sum = zeroVector();
        for (const starling of this.members) {
            sum.add(starling.velocity);
        }
        sum.scale(1 / this.members.length);
        return sum;
    }

    public merge(otherGroup: StarlingGroup): void {
        this.members = this.members.concat(otherGroup.members);
    }

    public getMembers(): Starling[] {
        return this.members;
    }

    public getCenterOfGroup(): Vector {
        return this.centerOfGroup;
    }

    public getVelocity(): Vector {
        return this.groupVelocity;
    }

    public getRadius(): number {
        return this.groupRadius;
    }

    public getSize(): number {
        return this.members.length;
    }

    public isSingleStarlingGroup(): boolean {
        return this.getSize() === 1;
    }
}
