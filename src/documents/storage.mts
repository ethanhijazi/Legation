import { limit } from "./download.mts";
export interface Objects {
  read(path: string): Promise<Buffer | null>;
  create(path: string, body: Buffer, type: string): Promise<void>;
}
export async function privateStorage(): Promise<Objects> {
  const ref = process.env.SUPABASE_DEV_PROJECT_REF;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const base = "https://" + ref + ".supabase.co";
  if (
    !key ||
    !ref ||
    !/^[a-z0-9]{20}$/.test(ref) ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") !== base ||
    process.env.LEGATION_APP_ENV !== "development"
  )
    throw Error("Expected development Supabase settings");
  const headers: Record<string, string> = { apikey: key };
  if (key.startsWith("ey")) headers.Authorization = "Bearer " + key;
  const request = (path: string, init: RequestInit = {}) =>
    fetch(base + "/storage/v1/" + path, {
      ...init,
      headers: { ...headers, ...init.headers },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
  const bucket = await request("bucket/legation-raw");
  if (!bucket.ok || (await bucket.json()).public !== false)
    throw Error("Private bucket unavailable");
  const prefix = "object/legation-raw/";
  return {
    async read(path) {
      const r = await request(prefix + path);
      if (!r.ok) {
        const issue = await r.json().catch(() => null);
        if (
          [400, 404].includes(r.status) &&
          (issue?.error === "NoSuchKey" ||
            issue?.message === "Object not found" ||
            issue?.message === "The resource was not found")
        )
          return null;
        throw Error("Storage read failed " + r.status);
      }
      if (!r.body) throw Error("Empty storage response");
      const reader = r.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > limit) {
          await reader.cancel();
          throw Error("Oversized storage response");
        }
        chunks.push(value);
      }
      return Buffer.concat(chunks);
    },
    async create(path, body, type) {
      const r = await request(prefix + path, {
        method: "POST",
        headers: { "x-upsert": "false", "Content-Type": type },
        body: new Uint8Array(body),
      });
      if (!r.ok) {
        const issue = await r.json().catch(() => null);
        if (
          issue?.error !== "Duplicate" &&
          issue?.error !== "ResourceAlreadyExists" &&
          issue?.message !== "The resource already exists"
        )
          throw Error("Storage upload rejected " + r.status);
      }
    },
  };
}
