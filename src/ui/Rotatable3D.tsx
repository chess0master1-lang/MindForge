import { useRef, useState } from 'preact/hooks';

type V = [number, number, number];
/** Drag-to-rotate polycube viewer (SVG, painter's algorithm with Lambert shading). Used for post-answer exploration. */
export function Rotatable3D({ cubes, size = 200, label }: { cubes: V[]; size?: number; label?: string }) {
  const [ang, setAng] = useState({ yaw: -0.6, pitch: 0.5 });
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const c = cubes.reduce((a, p) => [a[0] + p[0] + 0.5, a[1] + p[1] + 0.5, a[2] + p[2] + 0.5], [0, 0, 0]).map((x) => x / cubes.length) as V;
  const { yaw, pitch } = ang;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // world z is "up"; rotate around z (yaw) then around the screen x-axis (pitch)
  const rot = (p: V): V => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2]; const x1 = x * cy - y * sy, y1 = x * sy + y * cy; return [x1, y1 * cp - z * sp, y1 * sp + z * cp]; };
  const ext = Math.max(2, ...cubes.flatMap((p) => p.map((v, i) => Math.abs(v + 0.5 - c[i]) + 0.9)));
  const s = (size / 2) / (ext * 1.15);
  const has = new Set(cubes.map((p) => p.join(',')));
  const faces: { pts: [number, number][]; depth: number; shade: number }[] = [];
  const dirs: [V, V[]][] = [
    [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
    [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
    [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
  ];
  const L: V = [-0.42, -0.62, 0.66];
  for (const p of cubes) for (const [n, quad] of dirs) {
    if (has.has([p[0] + n[0], p[1] + n[1], p[2] + n[2]].join(','))) continue; // hidden internal face
    const rn = rot([n[0] + c[0], n[1] + c[1], n[2] + c[2]] as V); // rotate direction (offset trick)
    if (rn[1] >= 0) continue; // back-face: viewer looks along +y in rotated space
    const vs = quad.map((q) => rot([p[0] + q[0], p[1] + q[1], p[2] + q[2]] as V));
    const depth = vs.reduce((a, v) => a + v[1], 0) / 4;
    const shade = Math.max(0.15, rn[0] * L[0] + rn[1] * L[1] + rn[2] * L[2]);
    faces.push({ pts: vs.map((v) => [size / 2 + v[0] * s, size / 2 - v[2] * s]), depth, shade });
  }
  faces.sort((a, b) => b.depth - a.depth);
  const onDown = (e: PointerEvent) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, yaw, pitch }; };
  const onMove = (e: PointerEvent) => { const d = drag.current; if (!d) return; setAng({ yaw: d.yaw + (e.clientX - d.x) / 80, pitch: Math.max(-1.4, Math.min(1.4, d.pitch + (e.clientY - d.y) / 80)) }); };
  return (
    <figure class="rot3d">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} style={{ touchAction: 'none', cursor: 'grab' }} onPointerDown={onDown as any} onPointerMove={onMove as any} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} role="img" aria-label={(label || '3D object') + ' — drag to rotate'}>
        {faces.map((f) => <polygon points={f.pts.map((q) => q.map((x) => x.toFixed(1)).join(',')).join(' ')} fill="var(--accent)" fill-opacity={Math.min(1, 0.25 + f.shade * 0.75)} stroke="var(--ink)" stroke-width="1" stroke-linejoin="round" />)}
      </svg>
      {label && <figcaption>{label}</figcaption>}
    </figure>
  );
}
