/**
 * Fixed-window counters kept in memory, enough for the single replica we run.
 * The number of keys is bounded; the oldest window is dropped first.
 */
export class Contador {
  private ventanas = new Map<string, { n: number; hasta: number }>();

  constructor(private maxClaves = 10_000) {}

  get claves() {
    return this.ventanas.size;
  }

  private vigente(clave: string) {
    const v = this.ventanas.get(clave);
    return v && Date.now() <= v.hasta ? v : null;
  }

  total(clave: string): number {
    return this.vigente(clave)?.n ?? 0;
  }

  /** Counting more never extends the window. */
  sumar(clave: string, ventanaMs: number): number {
    const v = this.vigente(clave);
    if (v) return ++v.n;
    this.ventanas.delete(clave);
    if (this.ventanas.size >= this.maxClaves) {
      this.ventanas.delete(this.ventanas.keys().next().value!);
    }
    this.ventanas.set(clave, { n: 1, hasta: Date.now() + ventanaMs });
    return 1;
  }

  restar(clave: string) {
    const v = this.vigente(clave);
    if (v && v.n > 0) v.n--;
  }

  borrar(clave: string) {
    this.ventanas.delete(clave);
  }
}
