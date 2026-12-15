import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Local +Z points towards the head. Both pairs hinge at the sides of the thorax.
type Point = [number, number];
const morphs = [
  { base: '#ffb331', middle: '#ff8424', tip: '#db4819', ink: '#271923' },
  { base: '#91ebff', middle: '#2cbdef', tip: '#3542bb', ink: '#121935' },
  { base: '#ffd3a4', middle: '#ff819d', tip: '#a64197', ink: '#351c39' },
];
const cream = '#fff6da';

function wingOutline(fore: boolean) {
  const shape = new THREE.Shape();
  if (fore) {
    shape.moveTo(0, 0.13);
    shape.bezierCurveTo(0.23, 0.52, 0.69, 0.82, 0.95, 0.82);
    shape.bezierCurveTo(1.07, 0.82, 1.00, 0.63, 0.99, 0.55);
    shape.quadraticCurveTo(1.01, 0.46, 0.96, 0.39);
    shape.quadraticCurveTo(0.97, 0.31, 0.91, 0.25);
    shape.quadraticCurveTo(0.91, 0.16, 0.84, 0.11);
    shape.quadraticCurveTo(0.83, 0.02, 0.73, -0.02);
    shape.bezierCurveTo(0.57, -0.08, 0.15, 0.03, 0, 0.02);
  } else {
    shape.moveTo(0, 0.04);
    shape.bezierCurveTo(0.34, 0.08, 0.71, 0.16, 0.80, -0.04);
    shape.quadraticCurveTo(0.86, -0.14, 0.78, -0.23);
    shape.quadraticCurveTo(0.80, -0.32, 0.71, -0.38);
    shape.quadraticCurveTo(0.69, -0.49, 0.58, -0.51);
    shape.quadraticCurveTo(0.52, -0.62, 0.42, -0.60);
    shape.quadraticCurveTo(0.34, -0.69, 0.25, -0.63);
    shape.bezierCurveTo(0.07, -0.64, 0.06, -0.23, 0, -0.05);
  }
  return shape.getPoints(5);
}

// Use the same outline for the curved shell and its scale pattern. The upper
// and lower surfaces converge at the scalloped rim, including in side views.
function wingShell(outline: THREE.Vector2[], fore: boolean, uvBottom: number) {
  const center = new THREE.Vector2(0.42, fore ? 0.28 : -0.24);
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const count = outline.length;
  function vertex(x: number, z: number, thickness: number) {
    const bow = 0.09 * Math.sin(Math.PI * x) + 0.10 * x * z;
    const camber = 0.05 * Math.sin(Math.PI * (z - uvBottom));
    positions.push(x, bow + camber + thickness, z);
    uv.push((x + 0.04) / 1.12, z - uvBottom);
  }
  const radii = [0.32, 0.64, 0.88, 0.97, 1];
  let rimStart = 0;
  for (const side of [1, -1]) {
    let inner = positions.length / 3;
    vertex(center.x, center.y, side * 0.014);
    for (const [ring, radius] of radii.entries()) {
      // Both surfaces share the last ring.
      const reuseRim = side < 0 && radius === 1;
      const outer = reuseRim ? rimStart : positions.length / 3;
      if (!reuseRim) {
        if (radius === 1) rimStart = outer;
        for (const point of outline) {
          vertex(THREE.MathUtils.lerp(center.x, point.x, radius),
            THREE.MathUtils.lerp(center.y, point.y, radius),
            side * 0.014 * Math.sqrt(1 - radius * radius));
        }
      }
      for (let i = 0; i < count; i++) {
        const next = (i + 1) % count;
        const a = side > 0 ? i : next;
        const b = side > 0 ? next : i;
        if (ring === 0) indices.push(inner, outer + a, outer + b);
        else indices.push(inner + a, outer + a, outer + b, inner + a, outer + b, inner + b);
      }
      inner = outer;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function wingMaterial(outline: THREE.Vector2[], fore: boolean, uvBottom: number, colors: typeof morphs[number]) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 344;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.MeshStandardMaterial({ color: colors.middle });
  const sx = canvas.width / 1.12;
  ctx.setTransform(sx, 0, 0, -canvas.height, 0.04 * sx, (1 + uvBottom) * canvas.height);
  const gradient = ctx.createRadialGradient(0.08, 0.04, 0.02, 0.08, 0.04, fore ? 1.08 : 0.78);
  gradient.addColorStop(0, colors.ink);
  gradient.addColorStop(0.21, colors.base);
  gradient.addColorStop(0.61, colors.middle);
  gradient.addColorStop(1, colors.tip);
  ctx.fillStyle = gradient;
  ctx.fillRect(-0.04, uvBottom, 1.12, 1);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = colors.ink;

  const spot = (x: number, z: number, radius: number, color = cream, aspect = 1, angle = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, z, radius, radius * aspect, angle, 0, Math.PI * 2);
    ctx.fill();
  };
  const vein = (start: Point, control: Point, end: Point, width = 0.014) => {
    ctx.beginPath();
    ctx.moveTo(...start);
    ctx.quadraticCurveTo(...control, ...end);
    ctx.lineWidth = width;
    ctx.stroke();
  };
  if (fore) {
    // Discal cell, branching veins and a dark apical field with two rows of marks.
    vein([0, 0.08], [0.29, 0.38], [0.55, 0.44], 0.024);
    vein([0, 0.08], [0.26, 0.16], [0.47, 0.26], 0.023);
    vein([0.47, 0.26], [0.57, 0.32], [0.55, 0.44]);
    vein([0.55, 0.44], [0.66, 0.58], [0.78, 0.75]);
    vein([0.55, 0.44], [0.74, 0.5], [0.99, 0.55]);
    vein([0.542, 0.35], [0.73, 0.32], [0.96, 0.39]);
    vein([0.47, 0.26], [0.69, 0.21], [0.91, 0.25]);
    vein([0.24, 0.155], [0.47, 0.11], [0.84, 0.11]);
    vein([0, 0.08], [0.38, 0.03], [0.73, -0.02]);
    ctx.fillStyle = colors.ink;
    ctx.beginPath();
    ctx.moveTo(0.46, 0.78);
    ctx.bezierCurveTo(0.72, 0.61, 0.61, 0.42, 0.99, 0.25);
    ctx.lineTo(1.08, 0.85);
    ctx.fill();
    spot(0.72, 0.63, 0.052, cream, 0.48, 0.59);
    spot(0.80, 0.55, 0.051, cream, 0.58, 0.41);
    spot(0.83, 0.46, 0.037, cream, 0.67, 0.2);
    spot(0.89, 0.67, 0.023);
  } else {
    vein([0, 0], [0.20, -0.03], [0.4, -0.11], 0.023);
    vein([0, 0], [0.16, -0.21], [0.32, -0.25], 0.020);
    vein([0.32, -0.25], [0.43, -0.23], [0.40, -0.11]);
    vein([0.4, -0.11], [0.59, -0.08], [0.82, -0.08]);
    vein([0.41, -0.16], [0.59, -0.19], [0.78, -0.23]);
    vein([0.39, -0.21], [0.55, -0.28], [0.71, -0.38]);
    vein([0.32, -0.25], [0.48, -0.38], [0.58, -0.51]);
    vein([0.2, -0.196], [0.34, -0.42], [0.42, -0.60]);
    vein([0.05, -0.08], [0.22, -0.41], [0.25, -0.63]);
    for (const [x, z, radius] of [[0.625, -0.185, 0.047], [0.545, -0.315, 0.087], [0.39, -0.425, 0.059], [0.24, -0.485, 0.037]]) {
      spot(x, z, radius, colors.ink);
      spot(x, z, radius * 0.74, colors.base);
      spot(x, z, radius * 0.52, colors.ink);
      spot(x - 0.009, z + 0.011, radius * 0.24);
    }
  }

  ctx.beginPath();
  for (const point of outline) ctx.lineTo(point.x, point.y);
  ctx.closePath();
  ctx.lineWidth = 0.115;
  ctx.stroke();
  const marks = fore
    ? [[0.81, 0.76], [0.90, 0.78], [0.978, 0.75], [0.97, 0.64], [0.96, 0.54],
        [0.945, 0.435], [0.91, 0.33], [0.857, 0.197], [0.785, 0.055]]
    : [[0.78, -0.12], [0.75, -0.275], [0.66, -0.405], [0.525, -0.513],
        [0.36, -0.584], [0.22, -0.57], [0.148, -0.455]];
  for (const [x, z] of marks) spot(x, z, 0.017);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  // Preserve the pattern as the wings turn away from the sun and on the two night maps.
  return new THREE.MeshStandardMaterial({
    map: texture, roughness: 0.69, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.21,
  });
}

function buildWing(fore: boolean) {
  const outline = wingOutline(fore);
  const bottom = fore ? -0.12 : -0.78;
  const geometry = wingShell(outline, fore, bottom);
  const materials = morphs.map(colors => wingMaterial(outline, fore, bottom, colors));
  return (variant: number, side: number) => {
    const wing = new THREE.Mesh(geometry, materials[variant]);
    wing.name = fore ? 'Forewing' : 'Hindwing';
    wing.scale.x = side;
    wing.position.set(0.032 * side, fore ? 0.035 : -0.009, 0);
    return wing;
  };
}

function buildBody() {
  const parts: THREE.BufferGeometry[] = [];
  const brown = '#382129';
  const black = '#171524';
  function paint(geometry: THREE.BufferGeometry, hex: string) {
    const color = new THREE.Color(hex);
    const count = geometry.attributes.position.count;
    const buffer = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(buffer, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(buffer, 3));
    parts.push(geometry);
  }
  function oval(x: number, y: number, z: number, width: number, height: number, length: number, color: string) {
    paint(new THREE.SphereGeometry(1, 9, 6).scale(width, height, length).translate(x, y, z), color);
  }
  oval(0, 0, 0.055, 0.083, 0.082, 0.158, brown);
  oval(0, 0.018, 0.227, 0.069, 0.065, 0.069, black);
  for (let i = 0; i < 7; i++) {
    const width = 0.061 - 0.0045 * i;
    oval(0, -0.009 * i, -0.105 - i * 0.057, width, width, 0.062, i % 2 ? '#55312a' : brown);
  }
  for (const side of [-1, 1]) {
    oval(side * 0.053, 0.03, 0.25, 0.032, 0.039, 0.039, '#0c101b');
    oval(side * 0.064, 0.057, 0.268, 0.010, 0.010, 0.010, cream);
    const antenna = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0.027 * side, 0.057, 0.266),
      new THREE.Vector3(0.060 * side, 0.16, 0.45),
      new THREE.Vector3(0.18 * side, 0.17, 0.55),
    );
    paint(new THREE.TubeGeometry(antenna, 9, 0.008, 5), black);
    oval(0.18 * side, 0.17, 0.55, 0.018, 0.018, 0.026, brown);
    for (let i = 0; i < 3; i++) {
      const z = 0.145 - 0.083 * i;
      const leg = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.036, -0.04, z),
        new THREE.Vector3(side * 0.09, -0.10, z + 0.035),
        new THREE.Vector3(side * 0.064, -0.157, z - 0.045 - 0.07 * i),
      ]);
      paint(new THREE.TubeGeometry(leg, 5, 0.007, 4), black);
      oval(side * 0.056, 0.059, z, 0.013, 0.011, 0.014, cream);
    }
  }
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 });
  return new THREE.Mesh(geometry, material);
}

export function buildButterflies(parent: THREE.Group) {
  // Resources are shared within one map and released by disposeObjectTree on exit.
  const body = buildBody();
  const forewing = buildWing(true);
  const hindwing = buildWing(false);
  const flights = Array.from({ length: 8 }, (_, i) => {
    const group = new THREE.Group();
    group.name = 'Butterfly';
    group.rotation.order = 'YXZ';
    group.scale.setScalar(0.335 + (i % 4) * 0.014);
    group.add(body.clone());
    const variant = i % morphs.length;
    const wings = [-1, 1].map(side => {
      const fore = forewing(variant, side);
      const hind = hindwing(variant, side);
      group.add(fore, hind);
      return { side, fore, hind };
    });
    parent.add(group);
    const centerX = (i % 2 ? 1 : -1) * (3.8 + i * 1.35);
    const centerZ = (i % 3 - 1) * 5.8;
    const radius = 2 + (i % 3) * 0.72;
    const speed = 0.58 + (i % 4) * 0.115;
    const phase = i * 0.82;

    return (time: number) => {
      const turn = speed * time + phase;
      const angle = turn + 0.19 * Math.sin(2 * turn);
      const rise = 2.4 * turn + phase;
      const beat = time * (29 + i % 5) + phase + 0.85 * Math.sin(3 * turn);
      const stroke = 0.65 + 0.13 * Math.sin(4 * turn);
      group.position.set(
        centerX + radius * Math.cos(angle),
        1.28 + 0.34 * Math.sin(rise) + 0.026 * Math.sin(beat - 1),
        centerZ + radius * Math.sin(angle),
      );
      group.rotation.set(-0.18 - 0.18 * Math.cos(rise), -angle, 0.15 + 0.13 * Math.cos(2 * turn));
      for (const { side, fore, hind } of wings) {
        fore.rotation.z = side * (0.50 + stroke * Math.sin(beat));
        hind.rotation.z = side * (0.39 + stroke * Math.sin(beat - 0.13));
      }
    };
  });
  return (time: number) => {
    for (const fly of flights) fly(time);
  };
}
