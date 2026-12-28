import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Euler,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp } from '@/lib/motion';
import { STATUSES, type Status } from '@/lib/status';

/** The way a task usually goes, which the stairs climb. */
const STEPS: Status[] = ['todo', 'doing', 'done'];
/** Waiting and Dropped are no step up. They have low pads of their own in front of the stairs. */
const PADS: Partial<Record<Status, number>> = { waiting: -0.8, dropped: 0.8 };

/** One task. The first one of a status lies on top of its stack, like on the board. */
export interface Block {
  id: string;
  status: Status;
}

/** "stairs" climbs from To do to Done. "row" keeps every stack on the ground, so their heights can be compared. */
export type Layout = 'stairs' | 'row';

interface SceneOptions {
  canvas: HTMLCanvasElement;
  layout: Layout;
  /** Skips the arcs and the opening, and puts blocks straight where they belong. */
  still: boolean;
  /** Turns gently from side to side until the visitor takes hold of it. */
  sway: boolean;
  /** For the stairs: a flag at the top, floating blocks in Doing, confetti for Done, and a step that lights up under a held block. */
  lively: boolean;
  onHover: (id: string | null) => void;
  /** `named` is false for the first tap on a touch screen, when its name was not showing yet. */
  onSelect: (id: string, named: boolean) => void;
  /** Given, a block can be carried to another stack. */
  onMove?: (id: string, status: Status) => void;
  /** The other stack a carried block is over, or null. */
  onCarry: (target: Status | null) => void;
  /** Called after each drawing, with where the names belong on the canvas, in pixels. */
  onDraw: (stages: Vector2[], hovered: Vector2 | null) => void;
}

const BLOCK = { width: 1, height: 0.22, depth: 1 };
const FOV = 26;
/** Pixels the pointer may travel before a press counts as turning instead of selecting. */
const SLOP = 5;
/** A finger wobbles more than a mouse does. */
const TOUCH_SLOP = 10;
/** Milliseconds a finger rests on a block to pick it up. A swipe that starts there still scrolls or turns. */
const HOLD = 250;
/** Pixels a carried block floats above a finger, so that it can be seen. */
const FINGER = 48;
/** Pixels from the top of a stack within which a block let go in the air still lands on it. */
const REACH = 70;
/** How far the sway goes to each side, in radians, and how many seconds one round takes. */
const SWAY = { turn: 0.14, seconds: 9 };
/** How much of the colour of its status the top of a step takes while a block is held over it. */
const TINT = 0.85;
/** The flag on the step of Done. It hangs at `low`, as a share of the pole, until tasks are finished. */
const FLAG = { pole: 1.7, width: 0.62, height: 0.38, low: 0.72, x: 0.6, z: -0.56 };
/** Pieces of confetti for each finished task, how many can be in the air, and how many seconds they last. */
const CONFETTI = { each: 60, most: 180, seconds: 1.5 };
/** Pixels kept free around the model for the names. Small screens show the names below it instead. */
const marginOf = (width: number) => (width < 480 ? { x: 8, y: 12 } : { x: 44, y: 26 });

const LAYOUTS = {
  stairs: {
    // Climbs away from the viewer, so no step hides the one before it.
    yaw: 0.6,
    turn: 0.55,
    direction: new Vector3(0, 0.62, 1),
    tallest: 1.1,
    plinth: (index: number) => {
      const status = STATUSES[index]!;
      const pad = PADS[status];
      const step = STEPS.indexOf(status);
      return pad === undefined
        ? { x: (step - 1) * 1.35, z: 0, width: 1.35, height: 0.2 + step * 0.6 }
        : { x: pad, z: 2.45, width: 1.3, height: 0.12 };
    },
  },
  row: {
    yaw: 0.24,
    turn: 0.6,
    direction: new Vector3(0, 0.45, 1),
    tallest: 1.3,
    plinth: (index: number) => ({ x: (index - 2) * 1.6, z: 0, width: 1.3, height: 0.08 }),
  },
};

interface Piece {
  id: string;
  status: Status;
  from: Vector3;
  to: Vector3;
  fromColor: Color;
  toColor: Color;
  /** 0 to 1 along the way. Starts below 0 to wait its turn. */
  progress: number;
  seconds: number;
  arc: number;
  spin: boolean;
  /** 0 to 1, how far it is pulled out of the stack under the pointer. */
  pulled: number;
  /** Its place in the stack, from 0 at the bottom. */
  level: number;
  /** 0 to 1, how much it takes part in the floating of its stack. */
  floating: number;
  /** Throws confetti when it lands. */
  cheers: boolean;
}

interface Confetti {
  at: Vector3;
  speed: Vector3;
  turn: Vector3;
  color: Color;
  age: number;
}

/** A pointer that is down on the canvas. */
interface Press {
  x: number;
  y: number;
  yaw: number;
  /** The block it went down on, when that can be carried. */
  id: string | null;
  moved: boolean;
  turning: boolean;
  carrying: boolean;
  target: Status | null;
  /** How far from the camera the carried block is held. */
  depth: number;
  timer?: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export function createScene({ canvas, layout, still, sway, lively, onHover, onSelect, onMove, onCarry, onDraw }: SceneOptions) {
  const { yaw, turn, direction, tallest, plinth } = LAYOUTS[layout];
  const plinths = STATUSES.map((_, index) => plinth(index));

  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  // Phones have many pixels and little power, so they draw fewer of them.
  const isSmall = window.matchMedia('(max-width: 640px)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isSmall ? 1.5 : 2));
  renderer.shadowMap.enabled = true;

  const scene = new Scene();
  const model = new Group();
  model.rotation.y = yaw;
  scene.add(model);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);

  const sky = new HemisphereLight('#ffffff', '#dfe4f3', 2.2);
  const sun = new DirectionalLight('#ffffff', 1.25);
  sun.position.set(-3.4, 10, 6.4);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(isSmall ? 1024 : 2048);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 25 });
  scene.add(sky, sun);

  const floor = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.12 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const plinthMaterial = new MeshLambertMaterial();
  const tops = plinths.map(() => (lively ? new MeshLambertMaterial() : plinthMaterial));
  const steps = plinths.map(({ x, z, width, height }, index) => {
    // The third side of a box is its top.
    const sides = Array.from({ length: 6 }, (_, side) => (side === 2 ? tops[index]! : plinthMaterial));
    const mesh = new Mesh(new BoxGeometry(width, height, 1.35), sides);
    mesh.position.set(x, height / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    model.add(mesh);
    return mesh;
  });

  const blockGeometry = new RoundedBoxGeometry(BLOCK.width, BLOCK.height, BLOCK.depth, 3, 0.045);
  const blockMaterial = new MeshLambertMaterial();
  let mesh = new InstancedMesh(blockGeometry, blockMaterial, 0);
  // The block in the hand. Drawn last and over everything, so it never sinks into a step.
  const carried = new Mesh(blockGeometry, new MeshLambertMaterial({ transparent: true, depthTest: false }));
  carried.renderOrder = 1;
  carried.visible = false;
  scene.add(carried);
  // Shows where it will land.
  const ghost = new Mesh(blockGeometry, new MeshLambertMaterial({ transparent: true, opacity: 0.55, depthWrite: false }));
  ghost.visible = false;
  model.add(ghost);

  const summit = plinths[STATUSES.indexOf('done')]!;
  const poleMaterial = new MeshLambertMaterial();
  const clothMaterial = new MeshLambertMaterial({ side: DoubleSide });
  // Moved so that its left edge is at the pole.
  const cloth = new Mesh(new PlaneGeometry(FLAG.width, FLAG.height, 12, 1).translate(FLAG.width / 2, 0, 0), clothMaterial);
  if (lively) {
    const pole = new Mesh(new CylinderGeometry(0.024, 0.024, FLAG.pole), poleMaterial);
    pole.position.set(summit.x + FLAG.x, summit.height + FLAG.pole / 2, FLAG.z);
    cloth.position.set(summit.x + FLAG.x, 0, FLAG.z);
    pole.castShadow = true;
    cloth.castShadow = true;
    model.add(pole, cloth);
  }
  const confettiMaterial = new MeshLambertMaterial();
  const confetti = new InstancedMesh(new BoxGeometry(0.11, 0.02, 0.07), confettiMaterial, CONFETTI.most);
  confetti.frustumCulled = false;
  confetti.visible = false;
  model.add(confetti);
  let inTheAir: Confetti[] = [];

  const stageColors = Object.fromEntries(STATUSES.map((status) => [status, new Color()])) as Record<Status, Color>;
  let pieces: Piece[] = [];
  let thickness = 1;
  let hovered: string | null = null;
  let targetYaw = yaw;
  /** Where the model is turned to, without the sway on top. */
  let angle = yaw;
  let swaying = sway && !still;
  let swayed = 0;
  const alive = lively && !still;
  /** Seconds the flag and the floating blocks have moved for. */
  let lived = 0;
  /** 0 to 1, the share of tasks that is done, and how far up the flag is. */
  let share = 0;
  let raised = 0;
  let visible = true;
  let frame = 0;
  let last = 0;
  let press: Press | null = null;
  /** The block that was just let go over another stack. It settles there without a hop. */
  let dropped: string | null = null;

  const makeRoom = (count: number) => {
    if (mesh.instanceMatrix.count >= count) return;
    model.remove(mesh);
    mesh.dispose();
    mesh = new InstancedMesh(blockGeometry, blockMaterial, Math.max(16, count * 2));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    model.add(mesh);
  };

  const position = new Vector3();
  const rotation = new Quaternion();
  const angles = new Euler();
  const scale = new Vector3();
  const matrix = new Matrix4();
  const color = new Color();

  const poseOf = (piece: Piece) => {
    const t = clamp(piece.progress, 0, 1);
    const along = ease(t);
    position.lerpVectors(piece.from, piece.to, along);
    position.y += piece.arc * 4 * t * (1 - t);
    // Pulled towards the viewer like a drawer, so it stays under the pointer.
    position.z += piece.pulled * 0.22;
    // The higher in the stack, the further it floats, so the blocks come apart a little and close again.
    const wave = 0.5 - 0.5 * Math.cos(lived * 1.7 - piece.level * 0.3);
    position.y += piece.floating * wave * (piece.level + 1) * BLOCK.height * thickness * 0.32;
    return along;
  };

  const tint = (target: Status | null) => {
    if (!lively) return;
    STATUSES.forEach((status, index) => {
      tops[index]!.color.copy(plinthMaterial.color).lerp(stageColors[status], status === target ? TINT : 0);
    });
  };

  const placeFlag = () => {
    if (!lively) return;
    const top = FLAG.pole * (FLAG.low + (1 - FLAG.low) * raised);
    cloth.position.y = summit.height + top - FLAG.height / 2;
    const points = cloth.geometry.attributes.position!;
    for (let index = 0; index < points.count; index += 1) {
      const x = points.getX(index);
      // Held at the pole, and freer towards the end.
      points.setZ(index, Math.sin(x * 9 - lived * 4.5) * 0.11 * (x / FLAG.width));
    }
    points.needsUpdate = true;
    cloth.geometry.computeVertexNormals();
  };

  const cheer = (at: Vector3) => {
    const bits = Array.from({ length: CONFETTI.each }, () => {
      const around = Math.random() * Math.PI * 2;
      const out = 0.5 + Math.random() * 1.3;
      return {
        at: at.clone(),
        speed: new Vector3(Math.cos(around) * out, 2 + Math.random() * 1.8, Math.sin(around) * out),
        turn: new Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
        color: stageColors[STATUSES[Math.floor(Math.random() * 4)]!],
        age: 0,
      };
    });
    inTheAir = [...inTheAir, ...bits].slice(-CONFETTI.most);
  };
  const throwConfetti = (seconds: number) => {
    inTheAir = inTheAir.filter((bit) => (bit.age += seconds) < CONFETTI.seconds);
    inTheAir.forEach(({ at, speed, turn, color: paint, age }, index) => {
      speed.y -= 6 * seconds;
      at.addScaledVector(speed, seconds);
      angles.set(turn.x * age, turn.y * age, turn.z * age);
      matrix.compose(at, rotation.setFromEuler(angles), scale.setScalar(1 - (age / CONFETTI.seconds) ** 3));
      confetti.setMatrixAt(index, matrix);
      confetti.setColorAt(index, paint);
    });
    confetti.count = inTheAir.length;
    confetti.visible = inTheAir.length > 0;
    confetti.instanceMatrix.needsUpdate = true;
    if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true;
  };

  const placePieces = () => {
    pieces.forEach((piece, index) => {
      const along = poseOf(piece);
      angles.set(0, piece.spin ? along * Math.PI * 2 : 0, 0);
      // Still waiting to drop in, or in the hand.
      const size = piece.progress < 0 || (press?.carrying && press.id === piece.id) ? 0 : 1;
      matrix.compose(position, rotation.setFromEuler(angles), scale.set(size, size * thickness, size));
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color.lerpColors(piece.fromColor, piece.toColor, along));
    });
    mesh.count = pieces.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Worked out again the next time the pointer looks for a block.
    mesh.boundingSphere = null;
  };

  const toPixels = (point: Vector3) => {
    point.project(camera);
    return new Vector2(((point.x + 1) / 2) * canvas.clientWidth, ((1 - point.y) / 2) * canvas.clientHeight);
  };
  const onCanvas = (point: Vector3) => toPixels(point.applyMatrix4(model.matrixWorld));

  const draw = (now: number) => {
    frame = 0;
    const seconds = Math.min((now - last) / 1000, 0.05);
    last = now;
    let moving = false;

    for (const piece of pieces) {
      if (piece.progress < 1) {
        piece.progress = Math.min(1, piece.progress + seconds / piece.seconds);
        moving = true;
        if (piece.progress === 1 && piece.cheers) {
          piece.cheers = false;
          cheer(piece.to);
        }
      }
      if (alive) piece.floating += ((piece.status === 'doing' && piece.progress === 1 ? 1 : 0) - piece.floating) * Math.min(1, seconds * 3);
      const goal = piece.id === hovered ? 1 : 0;
      if (piece.pulled !== goal) {
        piece.pulled += (goal - piece.pulled) * (still ? 1 : Math.min(1, seconds * 16));
        if (Math.abs(goal - piece.pulled) < 0.01) piece.pulled = goal;
        moving = true;
      }
    }
    if (angle !== targetYaw) {
      angle += (targetYaw - angle) * (still ? 1 : Math.min(1, seconds * 12));
      if (Math.abs(targetYaw - angle) < 0.0005) angle = targetYaw;
      aim();
      moving = true;
    }
    // It holds still under the pointer, and does not draw while scrolled out of sight.
    if ((swaying || alive) && visible && !hovered && !press?.carrying) {
      if (swaying) swayed += seconds;
      lived += seconds;
      moving = true;
    }
    if (raised !== share) {
      raised += (share - raised) * (still ? 1 : Math.min(1, seconds * 2.5));
      if (Math.abs(share - raised) < 0.002) raised = share;
      moving = true;
    }
    if (inTheAir.length) moving = true;
    model.rotation.y = angle + Math.sin((swayed / SWAY.seconds) * Math.PI * 2) * SWAY.turn;

    carried.rotation.y = model.rotation.y;

    placePieces();
    placeFlag();
    if (inTheAir.length || confetti.visible) throwConfetti(seconds);
    renderer.render(scene, camera);

    const pulled = pieces.find(({ id }) => id === hovered);
    let above: Vector2 | null = null;
    if (press?.carrying) {
      above = toPixels(position.copy(carried.position).setY(carried.position.y + BLOCK.height));
    } else if (pulled) {
      poseOf(pulled);
      // Above the whole stack, so the name covers none of its blocks.
      const top = Math.max(position.y, ...pieces.filter(({ status }) => status === pulled.status).map(({ to }) => to.y));
      above = onCanvas(position.set(position.x, top + (BLOCK.height * thickness) / 2, position.z - BLOCK.depth / 2));
    }
    onDraw(
      plinths.map(({ x, z }) => onCanvas(new Vector3(x, 0, z + 0.95))),
      above,
    );
    if (moving) redraw();
  };
  const redraw = () => {
    if (frame) return;
    frame = requestAnimationFrame((now) => {
      // After a rest, the first step is a normal one instead of the whole pause.
      if (now - last > 100) last = now - 16;
      draw(now);
    });
  };

  /** Moves the camera to the nearest place from which the whole model fits, the way it is turned now. */
  const aim = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    const margin = marginOf(width);
    const corners = plinths.flatMap(({ x, z, width: size, height: top }) =>
      [-1, 1].flatMap((side) => [
        new Vector3(x + (side * size) / 2, 0, z + 1.1),
        new Vector3(x + (side * size) / 2, top + tallest, z - 0.7),
        new Vector3(x + (side * size) / 2, top + tallest, z + 0.7),
      ]),
    );
    if (lively) corners.push(new Vector3(summit.x + FLAG.x + FLAG.width, summit.height + FLAG.pole, FLAG.z));
    camera.position.copy(direction);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const toCamera = camera.quaternion.clone().invert();
    const turned = corners.map((corner) => corner.applyEuler(new Euler(0, angle, 0)).applyQuaternion(toCamera));
    const slope = Math.tan((FOV * Math.PI) / 360);
    // For each edge of the view, the camera must sit behind the corner that sticks out most.
    const reach = (value: (corner: Vector3) => number, by: number) => Math.max(...turned.map((corner) => value(corner) / by + corner.z));
    const across = slope * camera.aspect * Math.max(0.5, 1 - (2 * margin.x) / width);
    const up = slope * Math.max(0.5, 1 - (2 * margin.y) / height);
    const [right, left] = [reach(({ x }) => x, across), reach(({ x }) => -x, across)];
    const [top, bottom] = [reach(({ y }) => y, up), reach(({ y }) => -y, up)];
    const distance = Math.max((right + left) / 2, (top + bottom) / 2);
    const shift = new Vector3(((right - left) / 2) * across, ((top - bottom) / 2) * up, distance);
    camera.position.copy(shift.applyQuaternion(camera.quaternion));
    camera.updateMatrixWorld();
  };
  const observer = new ResizeObserver(() => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    aim();
    redraw();
  });
  observer.observe(canvas);
  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting;
    if (visible) redraw();
  });
  watcher.observe(canvas);

  const raycaster = new Raycaster();
  const hitAt = (x: number, y: number) => {
    raycaster.setFromCamera(new Vector2((x / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2), camera);
    // The first thing hit, so a block behind the stairs is not picked through them.
    return raycaster.intersectObjects([...steps, mesh])[0];
  };
  const blockAt = ({ offsetX, offsetY }: PointerEvent) => {
    const hit = hitAt(offsetX, offsetY);
    return hit?.object === mesh ? (pieces[hit.instanceId!]?.id ?? null) : null;
  };
  const hover = (id: string | null) => {
    if (id === hovered) return;
    hovered = id;
    onHover(id);
    redraw();
  };

  /** Where a block put on this stack comes to rest. */
  const restOn = (status: Status) => {
    const { x, z, height } = plinths[STATUSES.indexOf(status)]!;
    const count = pieces.filter((piece) => piece.status === status).length;
    return new Vector3(x, height + BLOCK.height * thickness * (count + 0.5), z);
  };
  /** The stack at a place on the canvas: what is drawn there, or else the nearest top close by. */
  const stackAt = (x: number, y: number): Status | null => {
    const hit = hitAt(x, y);
    if (hit) return hit.object === mesh ? pieces[hit.instanceId!]!.status : STATUSES[steps.findIndex((step) => step === hit.object)]!;
    const at = new Vector2(x, y);
    const [near] = STATUSES.map((status) => ({ status, gap: onCanvas(restOn(status)).distanceTo(at) })).sort((a, b) => a.gap - b.gap);
    return near!.gap < REACH ? near!.status : null;
  };

  const lift = () => {
    const piece = pieces.find((other) => other.id === press?.id);
    if (!press || !piece) return;
    press.carrying = true;
    // As far from the camera as it was, so it keeps its size in the hand.
    poseOf(piece);
    carried.position.copy(position).applyMatrix4(model.matrixWorld);
    press.depth = camera.position.distanceTo(carried.position);
    carried.material.color.copy(piece.toColor);
    carried.scale.set(1.1, thickness * 1.1, 1.1);
    carried.visible = true;
    hover(piece.id);
    canvas.style.cursor = 'grabbing';
    redraw();
  };
  const carry = ({ offsetX, offsetY, pointerType }: PointerEvent) => {
    const piece = pieces.find((other) => other.id === press?.id);
    if (!press || !piece) return;
    const y = pointerType === 'touch' ? offsetY - FINGER : offsetY;
    const over = stackAt(offsetX, y);
    const target = over === piece.status ? null : over;
    // Sets the ray through the pointer again, after looking for the stack.
    raycaster.setFromCamera(new Vector2((offsetX / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2), camera);
    raycaster.ray.at(press.depth, carried.position);
    ghost.visible = target !== null;
    if (target) {
      ghost.position.copy(restOn(target));
      ghost.scale.set(1, thickness, 1);
      ghost.material.color.copy(stageColors[target]);
    }
    if (target !== press.target) {
      press.target = target;
      tint(target);
      onCarry(target);
    }
    redraw();
  };
  /** Ends the press. A carried block flies from the hand back to its place. */
  const letGo = () => {
    if (!press) return;
    clearTimeout(press.timer);
    const { carrying, id } = press;
    press = null;
    if (!carrying) return;
    carried.visible = false;
    ghost.visible = false;
    tint(null);
    onCarry(null);
    const piece = pieces.find((other) => other.id === id);
    if (piece) {
      const from = model.worldToLocal(carried.position.clone());
      Object.assign(piece, { from, fromColor: piece.toColor, progress: still ? 1 : 0, seconds: 0.3, arc: 0, spin: false, pulled: 0, floating: 0 });
    }
    placePieces();
    redraw();
  };

  const handlers = {
    pointerdown: (event: PointerEvent) => {
      // A second finger is left alone.
      if (event.button !== 0 || !event.isPrimary) return;
      letGo();
      const id = onMove ? blockAt(event) : null;
      press = { x: event.clientX, y: event.clientY, yaw: targetYaw, id, moved: false, turning: false, carrying: false, target: null, depth: 0 };
      canvas.setPointerCapture(event.pointerId);
      if (id && event.pointerType === 'touch') press.timer = window.setTimeout(lift, HOLD);
    },
    pointermove: (event: PointerEvent) => {
      if (!event.isPrimary) return;
      if (!press) {
        hover(blockAt(event));
        canvas.style.cursor = hovered ? 'pointer' : 'grab';
        return;
      }
      const isTouch = event.pointerType === 'touch';
      const slop = isTouch ? TOUCH_SLOP : SLOP;
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > slop) press.moved = true;
      if (press.carrying) {
        if (press.moved) carry(event);
        return;
      }
      if (press.id && press.moved) {
        if (!isTouch) {
          lift();
          carry(event);
          return;
        }
        // It moved before the block was picked up, so this is a swipe.
        clearTimeout(press.timer);
        press.id = null;
      }
      if (Math.abs(event.clientX - press.x) > slop) press.turning = true;
      if (press.turning) {
        // Taken hold of: from here on it stays where it is put. The sway so far is kept, so nothing jumps.
        if (swaying) {
          swaying = false;
          angle = model.rotation.y;
          press.yaw = angle;
          press.x = event.clientX;
          swayed = 0;
        }
        hover(null);
        targetYaw = clamp(press.yaw + (event.clientX - press.x) * 0.006, yaw - turn, yaw + turn);
        redraw();
      }
      canvas.style.cursor = press.turning ? 'grabbing' : hovered ? 'pointer' : 'grab';
    },
    pointerup: (event: PointerEvent) => {
      if (!event.isPrimary || !press) return;
      const { carrying, moved, turning, id: held } = press;
      if (carrying && moved) {
        carry(event);
        const { target } = press;
        if (target) dropped = held;
        letGo();
        hover(null);
        if (target) onMove?.(held!, target);
        return;
      }
      letGo();
      if (turning) return;
      // Picked up and put straight down again counts as selecting it.
      const id = carrying ? held : blockAt(event);
      const named = id === hovered;
      hover(id);
      if (id) onSelect(id, named);
    },
    pointercancel: () => {
      letGo();
      hover(null);
    },
    pointerleave: () => {
      // A finger "leaves" after each tap. Its block keeps its name until the next tap.
      if (!press && window.matchMedia('(hover: hover)').matches) hover(null);
    },
    webglcontextrestored: redraw,
  };
  for (const [name, handler] of Object.entries(handlers)) canvas.addEventListener(name, handler as EventListener);
  // While a block is held, the page must not scroll under the finger or open a menu.
  const holdPage = (event: Event) => {
    if (press?.carrying) event.preventDefault();
  };
  canvas.addEventListener('touchmove', holdPage, { passive: false });
  canvas.addEventListener('contextmenu', holdPage);

  return {
    setBlocks(blocks: Block[]) {
      const known = new Map(pieces.map((piece) => [piece.id, piece]));
      const isFirst = pieces.length === 0;
      const stacks = STATUSES.map((status) => blocks.filter((block) => block.status === status).reverse());
      const highest = Math.max(1, ...stacks.map(({ length }) => length));
      // Tall stacks are pressed thinner, so they always fit.
      thickness = Math.min(1, tallest / (highest * BLOCK.height));
      const step = BLOCK.height * thickness;
      makeRoom(blocks.length);
      const kept = blocks.filter(({ status }) => status !== 'dropped');
      share = kept.length ? kept.filter(({ status }) => status === 'done').length / kept.length : 0;

      pieces = stacks.flatMap((stack, stage) =>
        stack.map(({ id, status }, level) => {
          const { x, z, height } = plinths[stage]!;
          const to = new Vector3(x, height + step * (level + 0.5), z);
          const toColor = stageColors[status];
          const piece = known.get(id);
          if (!piece) {
            const from = to.clone().setY(to.y + 2.5);
            const wait = isFirst ? stage * 0.12 + level * 0.07 : 0;
            const progress = still ? 1 : -wait / 0.6;
            return { id, status, from, to, fromColor: toColor, toColor, seconds: 0.6, progress, arc: 0, spin: false, pulled: 0, level, floating: 0, cheers: false };
          }
          if (piece.to.equals(to)) return piece;
          const pulled = piece.pulled;
          poseOf(piece);
          const from = position.clone();
          from.z -= pulled * 0.22;
          const changes = piece.status !== status;
          const hops = changes && id !== dropped;
          return {
            ...piece,
            status,
            from,
            to,
            fromColor: piece.toColor,
            toColor,
            progress: still ? 1 : 0,
            seconds: hops || (changes && status === 'done') ? 0.75 : 0.3,
            arc: hops ? 0.7 : 0,
            spin: changes && status === 'done',
            level,
            floating: 0,
            cheers: alive && (changes ? status === 'done' : piece.cheers),
          };
        }),
      );
      dropped = null;
      if (press?.id && !pieces.some(({ id }) => id === press!.id)) letGo();
      if (hovered && !pieces.some(({ id }) => id === hovered)) hover(null);
      redraw();
    },
    /** A small jump on the spot, for a block that has nowhere to go. */
    bounce(id: string) {
      const piece = pieces.find((other) => other.id === id);
      if (!piece || still || piece.progress < 1) return;
      Object.assign(piece, { from: piece.to, fromColor: piece.toColor, progress: 0, seconds: 0.5, arc: 0.45, spin: piece.status === 'done' });
      redraw();
    },
    /** Reads the colours from the page, so they are only written down in the theme. */
    readColors() {
      const root = getComputedStyle(document.documentElement);
      for (const status of STATUSES) stageColors[status].set(root.getPropertyValue(`--color-${status}`).trim());
      plinthMaterial.color.set(getComputedStyle(canvas).color);
      poleMaterial.color.copy(stageColors.todo);
      clothMaterial.color.copy(stageColors.done);
      tint(null);
      redraw();
    },
    dispose() {
      cancelAnimationFrame(frame);
      clearTimeout(press?.timer);
      canvas.removeEventListener('touchmove', holdPage);
      canvas.removeEventListener('contextmenu', holdPage);
      observer.disconnect();
      watcher.disconnect();
      for (const [name, handler] of Object.entries(handlers)) canvas.removeEventListener(name, handler as EventListener);
      scene.traverse((object) => {
        if (object instanceof Mesh) object.geometry.dispose();
      });
      mesh.dispose();
      confetti.dispose();
      for (const material of [plinthMaterial, ...tops, poleMaterial, cloth.material, confettiMaterial, blockMaterial, floor.material, carried.material, ghost.material]) material.dispose();
      renderer.dispose();
    },
  };
}

export type StacksScene = ReturnType<typeof createScene>;
