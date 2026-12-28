# Photo fit — PRD
Parent: user request (2026-12-28): "Can I add this capability to OneWall for creating the trays?" and "I want you to add it not only to trays, but also to the Gridfinity bins I have as an option, basically to see where to add it across the whole OneWall app." · Fulfils: that request

"This capability" is what was done by hand for two trays: take one photo of tools lying on a cutting mat, turn it into real millimetres, outline each tool, and lay out dividers so that every tool gets its own compartment.

## Problem / goal
Setting up compartments today means measuring every tool with a ruler and typing sizes. One phone photo holds the same information. The user takes a photo, marks the tools, and gets a tray, a Gridfinity bin or a box whose compartments fit those tools.

## Where it applies across OneWall
| Tab | Decision | Why |
|---|---|---|
| Trays | In this feature | Direct use: compartments per tool |
| Gridfinity (bin) | In this feature | Asked for by name; needs dividers at free positions, today only equal ones exist |
| Boxes | In this feature | Same need, and the box must also close over the tools |
| OneWall (vase bin) | Later, listed as follow-up | A vase print has one wall and cannot hold dividers; only an outer size could be suggested |
| Container (jar) | Later, listed as follow-up | Round and undivided; only a diameter and height could be suggested |
| Bayonet, Gridfinity baseplate | Not useful | They do not hold tools |

## Scope
A "From photo" dialog shared by the three tabs; photo calibration; manual outlining; height correction; automatic rectangular layout; applying it to the open tab.

## Non-goals
Automatic tool recognition. L-shaped or tool-shaped pockets. Splitting the tools over several trays automatically. Editing free dividers by dragging in the Gridfinity and Boxes tabs (the Trays editor keeps working on the result). Releasing or deploying the site.

## Requirements
| ID | Requirement | Priority |
|---|---|---|
| PHOTO-REQ-1 | The user loads a photo in the Trays, Gridfinity and Boxes tabs. The photo never leaves the browser. A file that cannot be read gives a message saying what to do. | Must |
| PHOTO-REQ-2 | The user calibrates the photo with any flat rectangle of known size lying in the plane of the tools (grid squares of a cutting mat, an A4 sheet), so tilted photos measure correctly. An impossible rectangle is refused with a reason. | Must |
| PHOTO-REQ-3 | The user outlines each tool with points on the photo, can correct or delete points and tools, name a tool, give its height above the mat, and choose which tools take part. | Must |
| PHOTO-REQ-4 | Measurements are corrected for the height of a tool above the mat, which otherwise makes it look too large. A tool is either round / irregular (default) or flat-topped, because the two look different from the side. The user sees and can override the camera height used. | Must |
| PHOTO-REQ-5 | Tools are laid out automatically, one rectangular compartment each, with a finger clearance the user sets; a tool may be turned. | Must |
| PHOTO-REQ-6 | The user chooses to keep the current size (width, depth and height all stay) or to resize to fit the tools. If the tools do not fit, the model is left unchanged and the message says so and names a size that would work, or says that none was found within the tab's size limits. | Must |
| PHOTO-REQ-7 | Trays: the result is an ordinary Trays layout that the existing 2D editor can go on editing. | Must |
| PHOTO-REQ-8 | Gridfinity bins: dividers stand where the layout puts them, the footprint is a whole number of half units, and the feet and stacking lip stay as they are now. A solid "lite" bin cannot hold dividers, so applying a layout turns it into a normal bin and says so. | Must |
| PHOTO-REQ-9 | Boxes: dividers stand where the layout puts them, in the body or in the inner tub, and the box can close over every tool. | Must |
| PHOTO-REQ-10 | The outlined tools (not the photo) and the applied layouts are kept when a session is saved and loaded. Sessions saved by earlier versions still load. | Must |
| PHOTO-REQ-11 | The user is told when a tool stands higher than the compartment is deep, and can have the height set to the tallest tool. | Should |
| PHOTO-REQ-12 | With no photo layout applied, every model comes out exactly as before. In the Gridfinity and Boxes tabs the user can go back to equal dividers at any time. | Must |
| PHOTO-REQ-13 | When a later change (size, wall, height, lid, dividers) leaves a tool without a compartment it fits in, the user is told which tool. | Should |

## Success metrics (measured after release — not ACs)
Share of tray, bin and box exports that used a photo layout.

## Constraints & assumptions
- Everything runs in the browser with no server and no new runtime dependency, like the rest of the app.
- Typical phone photos carry no usable lens data after sharing. Assumption: main camera, focal length 0.72 × the long side of the photo. Hence the override in REQ-4.
- The existing layout model has T-joints and rectangular cells only. This feature stays within it.
- Interface text follows the app: controls in English, status and error messages in English and Hebrew.

## Open questions
None blocking.
