export const Settings = {
    INSECT_TICK_RATE: 150, // Time between spawning new insects
    INSECT_LIFETIME_MIN: 1000, // minimum lifetime of an insect in ticks
    INSECT_LIFETIME_MAX: 3000, // maximum lifetime of an insect in ticks
    INSECT_SPEED: 0.05, // movespeed of an insect
    INSECT_CHANCE_TO_MOVE: 0.005, // chance for an insect to move randomly each tick
    INSECT_CHANCE_TO_DUPLICATE: 0.0005, // chance for an insect to spawn a new insect each tick
    INSECT_CHANCE_TO_BLINK: 0.0005, // chance for an insect to blink each tick
    INSECT_BLINK_COOLDOWN: 300, // cooldown period after an insect blinks before it can blink again, in ticks
    INSECT_BLINK_SPREAD_DISTANCE: 25, // distance within which other insects can see a blink and react to it
    INSECT_BLINK_DURATION: 30, // time in ticks where other insects can see a blink and react to it
    INSECT_BLINK_REACTION_TIME: 20, // time in ticks it takes for another insect to be able to react to a blink after it has been created
    INSECT_DYING_TIME: 300, // time in ticks for an insect to fade out and be removed after its lifetime ends

    INSECT_GRID_CELL_SIZE: 32, // size of each cell in the insect grid for spatial partitioning

    STARLING_SPAWN_RANDOMLY: true, // Whether to spawn starlings randomly over time
    STARLING_TICK_RATE: 1000, // Time between spawning new starlings
    STARLING_MAX_AMOUNT: 25, // Maximum number of starlings allowed on the screen
    STARLING_SIZE_SCALE: 0.4, // Scale of the starling sprite
    STARLING_CRUISE_SPEED: 1.5, // Cruise speed of the starling
    STARLING_MAX_SPEED_FACTOR: 1.1, // Factor to multiply the cruise speed by to get the maximum speed
    STARLING_SPEED_UP_SCALAR: 0.005, // Amount to increase the velocity by when below maximum speed
    STARLING_AVOID_DISTANCE: 30, // Minimum distance to maintain from other starlings
    STARLING_AVOID_FORCE: 0.03, // Maximum force applied to avoid other starlings
    STARLING_ALIGN_DISTANCE: 90, // Distance within which to align with other starlings
    STARLING_ALIGN_FORCE: 0.01, // Maximum force applied to align with other starlings
    STARLING_BORDER_AVOID_DISTANCE: 10, // Distance from the border to start avoiding
    STARLING_BORDER_AVOID_FORCE: 0.02, // Force applied to avoid the border
    STARLING_COHESION_FORCE: 0.08, // Force applied to move towards the center of the group
    STARLING_COHESION_FORCE_SCALAR: 0.001, // Scalar to multiply the distance to the center of the group when calculating the cohesion force
    STARLING_EAT_DISTANCE: 8, // Distance within which a starling can eat an insect
    STARLING_EAT_ANIMATION_ENABLED: false, // Whether to show an animation when a starling eats an insect

    STARLING_GROUP_MERGE_DISTANCE: 50, // Distance within which two starling groups will merge
    STARLING_GROUP_DEADZONE_RADIUS_PERCENTAGE: 0.4, // Percentage of the group's radius that defines the deadzone for cohesion
    STARLING_GROUP_MAX_SIZE: 10, // Maximum number of starlings in a group before it stops merging with other groups

    SHOCKWAVE_COOLDOWN: 100, // Time in ticks before another shockwave can be created
    SHOCKWAVE_DURATION: 300, // Time in ticks for a shockwave to fade out and be removed
    SHOCKWAVE_WIDTH: 15, // Width of the shockwave stroke
    SHOCKWAVE_SPEED: 2.5, // Speed at which the shockwave expands
    SHOCKWAVE_TILE_ANIMATION_DURATION: 60, // Duration in ticks for the tile animation when a shockwave passes through
};

export enum ClickMode {
    LOGGING_TOGGLE,
    STARLING_SPAWN,
    SHOCKWAVE
}
export let currentClickMode: ClickMode = ClickMode.SHOCKWAVE; // Change this to switch click behavior