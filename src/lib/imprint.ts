export const categories = ["habit", "expense", "todo"] as const;
export type Category = (typeof categories)[number];
export type Counts = Record<Category, number>;

export const imprintColors = {
  habit: ["#f07b69", "#a5332f", "#54231f"],
  expense: ["#adcbd9", "#527e96", "#284453"],
  todo: ["#eae1cd", "#a09480", "#544d40"],
} as const;

type Pose = { x: number; y: number; z: number; length: number; width: number; angle: number };
type Plate = { category: Category; weight: number; ridge: Pose; stack: Pose };
type Vertex = [number, number, number];

const limit = 1500;
export const frame = { width: 620, height: 470 };

function slot(index: number) {
  // Subdivide each ridge without moving plates that already occupy a slot.
  let result = 0;
  let bit = 0.5;
  for (let value = index; value > 0; value = Math.floor(value / 2)) {
    result += (value % 2) * bit;
    bit /= 2;
  }
  return result;
}

export function makeImprint(day: string, counts: Counts) {
  const total = categories.reduce((sum, category) => sum + counts[category], 0);
  const groupSize = Math.max(1, Math.ceil(total / limit));
  const seed = [...day].reduce((value, digit) => (value * 31 + digit.charCodeAt(0)) >>> 0, 0);
  const phase = (seed % 997) / 997;
  const plates: Plate[] = [];
  categories.forEach((category, categoryIndex) => {
    const count = Math.ceil(counts[category] / groupSize);
    for (let index = 0; index < count; index++) {
      const ring = ((index % 4) * 3 + categoryIndex + seed % 3) % 12;
      const radius = 27 + ring * 13;
      const rank = Math.floor(index / 4);
      const span = 5.12 + ring * 0.049;
      const theta = (0.055 + slot(rank) * 0.89 - 0.5) * span + 0.1 * Math.sin(ring * 0.38 + phase * Math.PI);
      const weight = Math.min(groupSize, counts[category] - index * groupSize);
      const proportion = weight / groupSize;
      const ridgeCount = Math.floor((count - 1 - index % 4) / 4) + 1;
      const stackLayers = Math.min(12, count);
      const layer = index % stackLayers;
      const cell = Math.floor(index / stackLayers);
      const stackColumns = Math.min(7, Math.ceil(Math.sqrt(Math.ceil(count / stackLayers))));
      const stackRows = Math.ceil(count / stackLayers / stackColumns);
      const cellSize = Math.min(31, 112 / Math.max(stackColumns, stackRows));
      const stride = 154;
      plates.push({
        category, weight,
        ridge: {
          x: Math.sin(theta) * radius + Math.pow(radius / 170, 2) * (phase - 0.5) * 30,
          y: -Math.cos(theta) * radius * 1.17 + 12,
          z: 33 * (1 - (radius / 183) ** 2) + 8 * Math.cos(theta),
          angle: Math.atan2(1.17 * Math.sin(theta), Math.cos(theta)),
          length: Math.min(34, radius * span * 0.67 / Math.max(2, ridgeCount)) * proportion,
          width: 8.3,
        },
        stack: {
          x: (categoryIndex - 1) * stride + (cell % stackColumns - (stackColumns - 1) / 2) * cellSize,
          y: (Math.floor(cell / stackColumns) - (stackRows - 1) / 2) * cellSize - layer * 4.4 + 26,
          z: layer * 6,
          angle: -0.19,
          length: cellSize * 0.88 * proportion,
          width: cellSize * 0.76,
        },
      });
    }
  });
  return { plates, groupSize };
}

export function imprintFaces(plates: Plate[], progress = 0, arrival = 1, tiltX = 0, tiltY = 0) {
  const cameraX = (0.12 + progress * 0.20) + tiltX;
  const cameraY = -0.20 + tiltY;
  const sinX = Math.sin(cameraX), cosX = Math.cos(cameraX);
  const sinY = Math.sin(cameraY), cosY = Math.cos(cameraY);
  const mix = (a: number, b: number) => a + (b-a)*progress;
  const project = (x: number, y: number, z: number): Vertex => {
    const xx = x*cosY + z*sinY;
    const zz = -x*sinY + z*cosY;
    const yy = y*cosX - zz*sinX;
    const depth = y*sinX + zz*cosX;
    const perspective = 660 / (660 - depth);
    return [frame.width/2 + xx*perspective, frame.height/2 + yy*perspective, depth];
  };
  return plates.flatMap(({ ridge, stack, category }, index) => {
    const dx = (1-arrival) * Math.sin(index*2.4)*67;
    const dy = (1-arrival) * Math.cos(index*1.6)*52;
    const x = mix(ridge.x, stack.x) + dx;
    const y = mix(ridge.y, stack.y) + dy;
    const z = mix(ridge.z, stack.z) + (1-arrival)*45;
    const angle = mix(ridge.angle, stack.angle);
    const length = mix(ridge.length, stack.length)/2;
    const width = mix(ridge.width, stack.width)/2;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const point = (u: number, v: number, height: number) => project(x+u*cos-v*sin, y+u*sin+v*cos, z+height);
    const a = point(-length,-width,3.6), b = point(length,-width,3.6);
    const c = point(length,width,3.6), d = point(-length,width,3.6);
    const groundA = point(-length,-width,0), groundB = point(length,-width,0);
    const groundC = point(length,width,0), groundD = point(-length,width,0);
    const [top, edge, shadow] = imprintColors[category];
    return [
      { points:[a,b,c,d], color:top },
      { points:[a,groundA,groundB,b], color:shadow },
      { points:[b,groundB,groundC,c], color:edge },
      { points:[c,groundC,groundD,d], color:shadow },
      { points:[d,groundD,groundA,a], color:edge },
    ].filter(({points:[p,q,r]}) => (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]) > 0)
      .map(face => ({...face, depth: face.points.reduce((sum, vertex) => sum+vertex[2], 0)/4}));
  }).sort((a,b) => a.depth-b.depth);
}

export function imprintImage(plates: Plate[]) {
  const paths = imprintFaces(plates).map(({points,color}) =>
    `<polygon fill="${color}" points="${points.map(([x,y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.width} ${frame.height}">${paths.join("")}</svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
