// One-shot sprite effects (CraftPix effects pack, assets/fx): dust when jumping and landing, gun smoke,
// sparks on rock. The sheets are 48 px frames drawn in pale grey; they are tinted to suit the place.
export function fx(scene, key, x, y, { scale = 2, tint = 0xd8c8b0, alpha = 0.85, depth = 30, flipX = false, originY = 1 } = {}) {
  const s = scene.add.sprite(x, y, `fx_${key}`, 0).setOrigin(0.5, originY).setScale(scale).setTint(tint).setAlpha(alpha)
    .setDepth(depth).setFlipX(flipX);
  s.play(`fx_${key}`);
  s.once('animationcomplete', () => s.destroy());
  return s;
}

export const sfx = (scene) => scene.game.audio;
