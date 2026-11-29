/** Seeded, deterministic pseudo-random number generation. */
export function hashString(str: string): number {
  let h1 = 0xdeadbeef ^ str.length, h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return h1 >>> 0;
}

export class RNG {
  private s: number;
  readonly seed: string;
  constructor(seed: string | number) {
    this.seed = String(seed);
    this.s = hashString(this.seed) || 1;
  }
  /** mulberry32 */
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** integer in [a, b] inclusive */
  int(a: number, b: number): number {
    if (b < a) [a, b] = [b, a];
    return a + Math.floor(this.next() * (b - a + 1));
  }
  float(a: number, b: number) { return a + this.next() * (b - a); }
  bool(p = 0.5) { return this.next() < p; }
  pick<T>(arr: readonly T[]): T {
    if (!arr.length) throw new Error('pick from empty array');
    return arr[Math.floor(this.next() * arr.length)];
  }
  /** pick with weights */
  weighted<T>(arr: readonly T[], w: readonly number[]): T {
    const tot = w.reduce((a, b) => a + b, 0);
    let r = this.next() * tot;
    for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; }
    return arr[arr.length - 1];
  }
  shuffle<T>(arr: readonly T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  sample<T>(arr: readonly T[], k: number): T[] { return this.shuffle(arr).slice(0, k); }
  sign() { return this.bool() ? 1 : -1; }
  /** derive an independent child RNG */
  child(tag: string | number) { return new RNG(this.seed + '/' + tag); }
}
