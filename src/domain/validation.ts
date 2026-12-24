/** Mini-validador sem dependências (evita zod no MVP): só o suficiente para o contrato do runner. */
export interface Schema<T> {
  safeParse(raw: unknown): { success: true; data: T } | { success: false };
}

function ok<T>(data: T) {
  return { success: true as const, data };
}
function fail() {
  return { success: false as const };
}

export const z = {
  literal<T extends string | number | boolean>(expected: T): Schema<T> {
    return { safeParse: raw => (raw === expected ? ok(expected) : fail()) };
  },
  string() {
    const checks: Array<(v: string) => boolean> = [];
    const schema: Schema<string> & { min(n: number): typeof schema; max(n: number): typeof schema } = {
      safeParse: raw => (typeof raw === 'string' && checks.every(fn => fn(raw)) ? ok(raw) : fail()),
      min: (n: number) => { checks.push(v => v.length >= n); return schema; },
      max: (n: number) => { checks.push(v => v.length <= n); return schema; },
    };
    return schema;
  },
  number() {
    const checks: Array<(v: number) => boolean> = [];
    const schema: Schema<number> & { int(): typeof schema; min(n: number): typeof schema; max(n: number): typeof schema } = {
      safeParse: raw => (typeof raw === 'number' && Number.isFinite(raw) && checks.every(fn => fn(raw)) ? ok(raw) : fail()),
      int: () => { checks.push(Number.isInteger); return schema; },
      min: (n: number) => { checks.push(v => v >= n); return schema; },
      max: (n: number) => { checks.push(v => v <= n); return schema; },
    };
    return schema;
  },
  boolean(): Schema<boolean> {
    return { safeParse: raw => (typeof raw === 'boolean' ? ok(raw) : fail()) };
  },
  enum<T extends string>(values: readonly T[]): Schema<T> {
    return { safeParse: raw => (typeof raw === 'string' && (values as readonly string[]).includes(raw) ? ok(raw as T) : fail()) };
  },
  array<T>(item: Schema<T>) {
    const checks: Array<(v: T[]) => boolean> = [];
    const schema: Schema<T[]> & { max(n: number): typeof schema } = {
      safeParse: raw => {
        if (!Array.isArray(raw) || !checks.every(fn => fn(raw))) return fail();
        const out: T[] = [];
        for (const entry of raw) {
          const parsed = item.safeParse(entry);
          if (!parsed.success) return fail();
          out.push(parsed.data);
        }
        return ok(out);
      },
      max: (n: number) => { checks.push(v => v.length <= n); return schema; },
    };
    return schema;
  },
  object<S extends Record<string, Schema<unknown>>>(shape: S) {
    type Out = { [K in keyof S]: S[K] extends Schema<infer T> ? T : never };
    return {
      safeParse(raw: unknown) {
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return fail();
        const record = raw as Record<string, unknown>;
        const out: Record<string, unknown> = {};
        for (const key of Object.keys(shape)) {
          const parsed = shape[key].safeParse(record[key]);
          if (!parsed.success) return fail();
          out[key] = parsed.data;
        }
        return ok(out as Out);
      },
    };
  },
};

export type infer<S> = S extends Schema<infer T> ? T : never;
