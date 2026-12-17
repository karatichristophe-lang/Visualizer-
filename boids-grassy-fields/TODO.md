# Need to have

## Starling:
- [x] Create v1 starling shape
- [x] Make starlings fly around in groups
- [x] create starling on click 
- [x] make starlings avoid walls
### v2
- [x] Speed up starlings
    - [x] Fix starlings preferring straight vertical or horisontal lines
- [x] Gradually adjust velocity back to max if it is less than max
- [x] Create starlings randomly from outside the edge of the window
- [x] Create groups of starlings
- [x] Debug for groups
- [x] Add logger
- [x] Group cohesive force
- [x] Change alignment force to use group velocity
- [x] Limit group size
- [] Steer too big groups away from each other
- [] Make group velocity less independent of cohesion and avoid forces
- [] Eat insects
    - [x] put insects in a grid, so that the starlings only have to check a portion of the window when looking for insects
    - [x] starlings passing over insects eats them
    - [x] small animation when eating an insect
    - [] limit amount of insects that can be eaten by one starling
    - [x] display starlings above insects
    - [] logic for locating insect near a position
    - [] steer locally towards nearby insect
    - [] spawn new starlings when group is large enough and starling is well-fed
- [] Steer groups towards large amounts of insects


## Insect

- [x] Spawn insects as single black dots at random on the screen
- [x] Find design for insects
- [x] Move insects slightly once in a while
- [x] Create more insects near existing insects
- [x] Kill insect after some time
- [x] Make insects blink
- [x] Make groups of insects blink in unison
- [x] Make insects fade out before dying
- [x] Make insects move towards other blinking insects

## Shockwave

- [x] create grid
- [x] show grid in debug
- [x] add sprite for each tile
- [x] add better sprite for each tile 
- [x] On click, create v1 shockwave which is just a sprite rippling out
- [] On click create v2 shockwave which lifts the grid tiles in a rippling effect

## Other
- [x] Add debug mode
    - [x] bug: debug mode border shoves everything
- [x] Create settings file
    - [] show adjustable settings in debug
- [x] Create color palette
- [x] click on starling to enable logging
    - [x] change color of logged starling


# Nice to have
- [] Allow to select different color palettes
- [] Grid for starlings, so they only have to check a certain portion of the window, when looking out for other starlings
- [] Animation when starlings need to turn sharply