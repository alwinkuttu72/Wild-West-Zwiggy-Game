# ChatGPT prompts for the remaining courier art

For every prompt, **attach `Assets 01/Cowboy Walk and Run Cycle Sprite Sheet.png`** as the style and
proportion reference. That stocky courier is the one the game will use.

Shooting works like Mini Militia: the game draws the gun arm as a separate sprite and rotates it
toward the mouse. So the body sheets must have **no near (front) arm**, the arm closest to the viewer.
The far arm stays.

Rules that apply to every prompt (already included in each one):
- solid flat **magenta #FF00FF background**: never white, checkerboard or gradient (white backdrops
  leave white patches and edges in the game)
- one horizontal row, frames evenly spaced, same size, feet on the same baseline
- facing right, no text, numbers, labels, shadows, glow or ground

---

## 1. Idle, without the gun arm (8 frames)
```
Using the attached sprite sheet as the exact reference for character design, proportions, pixel size and colours, create an 8-frame IDLE animation of the same cowboy courier, facing right. Subtle breathing loop: chest and shoulders rise and fall 1-2 pixels, scarf ends sway gently, hat and feet stay still. Remove the arm closest to the viewer completely: show only a small rounded shoulder on the jacket, no hand, no sleeve below the shoulder. The far arm and the satchel stay. Same height and head size as the walk frames in the reference. One horizontal row, evenly spaced, all feet on the same baseline. Pixel art, crisp hard pixels, no anti-aliasing. Solid flat magenta (#FF00FF) background. No text, no numbers, no shadow, no ground.
```

## 2. Walk + run, without the gun arm (edit of the existing sheet)
```
Edit the attached sprite sheet. Keep every frame exactly the same (pose, size, position, colours, scarf, satchel), but remove the arm closest to the viewer in all 16 frames: leave only a small rounded shoulder on the jacket, no sleeve, no hand. Fill what the arm used to cover with the jacket, shirt or satchel behind it so the body looks complete. Keep the hat brims fully inside each frame (do not crop them). Replace the background with solid flat magenta (#FF00FF). No text, no numbers, no shadows.
```

## 3. Jump, without the gun arm (6 frames)
```
Using the attached sprite sheet as the exact reference for design, proportions, pixel size and colours, create a 6-frame JUMP animation of the same cowboy courier facing right, without the arm closest to the viewer (only a small rounded shoulder): 1 crouch before take-off, 2 take-off push, 3 rising with knees tucked, 4 peak, 5 falling with legs reaching down, 6 landing crouch. Scarf and satchel react to the motion. One horizontal row, evenly spaced, same character size in every frame, frames aligned so the feet of frames 1 and 6 sit on the same baseline. Pixel art, crisp hard pixels, no anti-aliasing. Solid flat magenta (#FF00FF) background. No text, no numbers, no shadow, no ground.
```

## 4. Gun arm, reload, muzzle flash, bullet (one sheet)
```
Using the attached sprite sheet as the exact reference for the cowboy courier's jacket sleeve, glove, pixel size and colours, create a weapon sheet with 4 rows on a solid flat magenta (#FF00FF) background:
Row 1: the courier's arm alone (brown jacket sleeve + fingerless glove) holding a western revolver, arm fully straight and pointing exactly horizontally to the right, shoulder end on the left, rounded where it joins the body. Draw it at the same scale as the character in the reference.
Row 2: 6 frames of the same arm reloading: arm bends down, revolver cylinder swings open, bullets pushed in, cylinder snaps shut, arm returns straight.
Row 3: 3 frames of a small muzzle flash (bright yellow-orange-white burst) pointing right, small to large to fading.
Row 4: one small bullet tracer: a short bright yellow streak, 3-4 pixels tall, pointing right.
Pixel art, crisp hard pixels, no anti-aliasing. Evenly spaced, no text, no numbers, no shadows.
```

## 5. Rider, without the gun arm (1 frame)
```
Using the attached sprite sheet as the reference for design, proportions, pixel size and colours, draw the same cowboy courier sitting in a horse saddle, side view facing right, as a single sprite WITHOUT the horse: legs bent around where the horse's body would be, one hand forward as if holding the reins, the arm closest to the viewer removed (only a small rounded shoulder). Pixel art, crisp hard pixels, no anti-aliasing. Solid flat magenta (#FF00FF) background. No text, no shadow.
```

## 6. Hurt + death (for health in Stage 6)
```
Using the attached sprite sheet as the exact reference for design, proportions, pixel size and colours, create two rows of the same cowboy courier facing right, WITH both arms:
Row 1: HURT, 3 frames: recoil backwards, wince, recover.
Row 2: DEATH, 6 frames: stagger back, knees buckle, fall backwards, hit the ground, hat tumbles off, lying still on his back.
Same character size as the reference, all frames on one shared ground baseline, evenly spaced. Pixel art, crisp hard pixels, no anti-aliasing. Solid flat magenta (#FF00FF) background. No text, no numbers, no shadows.
```

---

Priority order: **4, 1, 2** first (enough for shooting), then 3, 5, 6.
Put the results in `Assets 01` and tell Claude the file names.
