import { INTERIOR } from '../config/game.js';
import { Courier } from '../entities/Courier.js';
import { Prompt } from '../ui/Prompt.js';
import { GoalMarker } from '../ui/GoalMarker.js';

// Inside the Zwiggy & Co. warehouse. A separate room: the outside world is asleep while you're here.
// The level's package waits on the work table (E to pick it up). The mezzanine/stairs come later.
export class WarehouseInterior extends Phaser.Scene {
  constructor() { super('WarehouseInterior'); }

  create() {
    const room = this.add.image(0, 0, 'warehouse_interior').setOrigin(0, 0).setDepth(0);
    const W = room.width;

    // floor + walls
    this.floor = this.add.rectangle(W / 2, INTERIOR.floorY + 20, W, 40);
    this.physics.add.existing(this.floor, true);
    this.physics.world.setBounds(INTERIOR.walkMinX, 0, INTERIOR.walkMaxX - INTERIOR.walkMinX, INTERIOR.floorY + 40);

    this.courier = new Courier(this, INTERIOR.door.x + 36, INTERIOR.floorY, { armed: false }).setDepth(3);   // no shooting indoors
    this.courier.shadow.setDepth(2);
    this.physics.add.collider(this.courier, this.floor);

    const cam = this.cameras.main;
    cam.setBackgroundColor(INTERIOR.bgColor);
    cam.setZoom(INTERIOR.zoom);
    // room is shorter than the zoomed view: centre it vertically
    const viewH = this.scale.height / INTERIOR.zoom;
    const padY = Math.max(0, (viewH - room.height) / 2);
    cam.setBounds(0, -padY, W, Math.max(room.height, viewH));
    cam.startFollow(this.courier, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    cam.fadeIn(250, 0, 0, 0);

    // the camera zooms 2x in here: prompt and arrow at half size look the same as outside
    this.prompt = new Prompt(this);
    this.prompt.text.setScale(0.5);
    this.marker = new GoalMarker(this, 19, 0.5);
    this.leaving = false;

    // the package, if this level still needs it collected
    const level = this.game.level;
    this.courier.setCarrying(!!level?.carrying);
    const p = INTERIOR.package;
    if (level && !level.pickedUp) {
      this.parcel = this.add.image(p.x, p.y, 'prop_parcel').setOrigin(0.5, 1).setDepth(2);
    }
  }

  update() {
    const c = this.courier;
    const p = INTERIOR.package;
    if (this.parcel && !this.leaving) {
      if (Math.abs(c.x - p.x) < 40) {
        this.marker.hide();
        this.prompt.show(p.x, p.y - 22, 'E', 'Pick up package');
        if (Phaser.Input.Keyboard.JustDown(c.keys.interact)) {
          this.parcel.destroy();
          this.parcel = null;
          this.marker.hide();
          this.game.level.pickup();
          c.setCarrying(true);
          this.game.audio?.play('pickup');
          this.game.audio?.say('v_pickup');
        }
        return;
      }
      this.marker.show(p.x, p.y - 34);
    } else if (this.game.level?.pickedUp) {
      // package in hand: the arrow points back out of the door
      this.marker.show(INTERIOR.door.x, INTERIOR.floorY - 96);
    }
    const atDoor = Math.abs(c.x - INTERIOR.door.x) < INTERIOR.door.halfWidth + 12;
    if (atDoor && !this.leaving) {
      this.prompt.show(INTERIOR.door.x, INTERIOR.floorY - 84, 'W', 'Exit');
      if (Phaser.Input.Keyboard.JustDown(c.keys.use)) this.exit();
    } else {
      this.prompt.hide();
    }
  }

  exit() {
    this.leaving = true;
    this.courier.frozen = true;
    this.prompt.hide();
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.stop();
      this.scene.wake('World', { from: 'WarehouseInterior' });
    });
  }
}
