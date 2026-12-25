// The face of Klod, who is only a screen. It is drawn on the display of the model.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { ease } from '../game/math.js';

const [WIDTH, HEIGHT] = [792, 572];

export function createKlodFace(model) {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
  const c = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.flipY = false; // As the model was unwrapped.
  model.getObjectByName('klodFace').material = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  let mood = 'calm';
  let talking = false;
  let onSyllable;
  let open = 0;
  let wanted = 0;
  let syllableIn = 0;
  let blinkIn = 2;
  let shown;
  const now = { ...data.characters.klod.moods.calm };

  function draw(lids) {
    const { colors, eyes, mouth } = data.characters.klod;
    const state = [now.eyes, now.smile, now.tilt, now.lookX, now.lookY, open, lids].map((value) => value.toFixed(3)).join() + colors.back + colors.face;
    if (state === shown) return;
    shown = state;
    c.fillStyle = colors.back;
    c.fillRect(0, 0, WIDTH, HEIGHT);
    c.fillStyle = c.strokeStyle = colors.face;
    c.lineCap = c.lineJoin = 'round';
    const tall = Math.max(eyes.line, eyes.height * now.eyes * (1 - lids));
    for (const side of [-1, 1]) {
      c.save();
      c.translate(WIDTH / 2 + side * eyes.apart + now.lookX * eyes.look, eyes.y + now.lookY * eyes.look);
      c.rotate(side * now.tilt);
      c.beginPath();
      if (now.smile > 0.5 && tall < eyes.width) {
        // Nearly closed eyes smile too.
        c.lineWidth = eyes.line;
        c.moveTo(-eyes.width / 2, eyes.arch / 2);
        c.quadraticCurveTo(0, -eyes.arch, eyes.width / 2, eyes.arch / 2);
        c.stroke();
        c.restore();
        continue;
      }
      c.roundRect(-eyes.width / 2, -tall / 2, eyes.width, tall, Math.min(eyes.width, tall) / 2);
      c.fill();
      c.restore();
    }
    const [x, y] = [WIDTH / 2 + now.lookX * eyes.look * 0.5, mouth.y];
    const bend = now.smile * mouth.bend;
    c.lineWidth = mouth.line;
    c.beginPath();
    c.moveTo(x - mouth.width / 2, y - bend / 2);
    c.quadraticCurveTo(x, y + bend, x + mouth.width / 2, y - bend / 2);
    if (open > 0.02) c.quadraticCurveTo(x, y + bend + open * mouth.open, x - mouth.width / 2, y - bend / 2);
    c.stroke();
    if (open > 0.02) c.fill();
    map.needsUpdate = true;
  }

  return {
    setMood: (name) => (mood = name),
    // `heard` is called with the strength of every syllable.
    setTalking(on, heard) {
      talking = on;
      onSyllable = heard;
      if (!on) wanted = 0;
    },
    update(dt) {
      const { moods, moodRate, blinkEvery, blinkSeconds, talkRate } = data.characters.klod;
      for (const [part, value] of Object.entries(moods[mood])) now[part] = ease(now[part], value, moodRate, dt);
      syllableIn -= dt;
      if (talking && syllableIn <= 0) {
        syllableIn = data.characters.motion.syllableSeconds * (0.7 + Math.random() * 0.7);
        wanted = wanted > 0.3 ? Math.random() * 0.25 : 0.45 + Math.random() * 0.55;
        onSyllable?.(0.35 + Math.random() * 0.65);
      }
      open = ease(open, wanted, talkRate, dt);
      blinkIn -= dt;
      if (blinkIn < -blinkSeconds) blinkIn = blinkEvery * (0.6 + Math.random() * 0.8);
      draw(blinkIn < 0 ? Math.sin((-blinkIn / blinkSeconds) * Math.PI) : 0);
    },
  };
}
