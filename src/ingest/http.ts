/** robots.txt'ye uyan, istek hızı sınırlı istemci. Engellenirse (403/429) zorlamaz, durur. */
export const USER_AGENT = "MangastikBot/0.1 (+https://mangastik.com)";
const BOT = "mangastikbot";

type Rule = { allow: boolean; path: string };

export function parseRobots(txt: string): { rules: Rule[]; delayMs: number } {
  const groups: { agents: string[]; rules: Rule[]; delay: number }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let inAgents = false;
  for (const raw of txt.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, "").match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const [k, v] = [m[1].toLowerCase(), m[2]];
    if (k === "user-agent") {
      if (!cur || !inAgents) groups.push((cur = { agents: [], rules: [], delay: 0 }));
      cur.agents.push(v.toLowerCase());
      inAgents = true;
    } else {
      inAgents = false;
      if (!cur) continue;
      if ((k === "allow" || k === "disallow") && v) cur.rules.push({ allow: k === "allow", path: v });
      if (k === "crawl-delay") cur.delay = Number(v) * 1000 || 0;
    }
  }
  const own = groups.filter((g) => g.agents.some((a) => a !== "*" && BOT.includes(a)));
  const use = own.length ? own : groups.filter((g) => g.agents.includes("*"));
  return { rules: use.flatMap((g) => g.rules), delayMs: Math.max(0, ...use.map((g) => g.delay)) };
}

export function robotsAllows(rules: Rule[], pathAndQuery: string): boolean {
  let best: Rule | null = null;
  for (const r of rules) {
    const end = r.path.endsWith("$");
    const src = (end ? r.path.slice(0, -1) : r.path).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    if (!new RegExp(`^${src}${end ? "$" : ""}`).test(pathAndQuery)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

export class BlockedError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class PoliteClient {
  private last = 0;
  private robots?: Promise<{ rules: Rule[]; delayMs: number }>;
  /**
   * allowPaths: site sahibinin yazılı izniyle robots.txt'nin yasakladığı yollardan yalnızca bunlara istek atılabilir
   * (ör. D&R ISBN araması). Diğer tüm robots.txt kuralları geçerli kalır.
   */
  constructor(private origin: string, private intervalMs: number, private allowPaths?: RegExp) {}

  private async raw(url: string) {
    const wait = this.last + this.intervalMs - Date.now();
    if (wait > 0) await sleep(wait);
    this.last = Date.now();
    return fetch(url, { headers: { "User-Agent": USER_AGENT, "Accept-Language": "tr" }, signal: AbortSignal.timeout(45_000) });
  }

  private async loadRobots() {
    const res = await this.raw(`${this.origin}/robots.txt`);
    if (res.ok) {
      const parsed = parseRobots(await res.text());
      this.intervalMs = Math.max(this.intervalMs, parsed.delayMs);
      return parsed;
    }
    if (res.status === 404 || res.status === 410) return { rules: [], delayMs: 0 };
    throw new BlockedError(`robots.txt okunamadı (${res.status}), tarama yapılmadı`);
  }

  get = (url: string) => this.request(url, async (r) => {
    const charset = r.headers.get("content-type")?.match(/charset=([\w-]+)/i)?.[1] ?? "utf-8";
    return new TextDecoder(charset).decode(await r.arrayBuffer());
  });

  getBuffer = (url: string, maxBytes: number) => this.request(url, async (r) => {
    if (!r.headers.get("content-type")?.startsWith("image/")) throw new BlockedError(`Görsel değil: ${url}`);
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > maxBytes) throw new BlockedError(`Dosya çok büyük: ${url}`);
    return b;
  });

  private async request<T>(url: string, read: (r: Response) => Promise<T>): Promise<T> {
    const u = new URL(url);
    if (u.origin !== this.origin) throw new Error(`Beklenmeyen adres: ${url}`);
    const { rules } = await (this.robots ??= this.loadRobots());
    if (!robotsAllows(rules, u.pathname + u.search) && !this.allowPaths?.test(u.pathname + u.search)) throw new BlockedError(`robots.txt izin vermiyor: ${url}`);
    for (let attempt = 0; ; attempt++) {
      let error: string;
      try {
        const res = await this.raw(url);
        if (res.status === 403 || res.status === 429) throw new BlockedError(`Mağaza isteği reddetti (${res.status}): ${url}`);
        if (res.ok) {
          if (new URL(res.url).origin !== this.origin) throw new BlockedError(`Başka siteye yönlendirildi: ${res.url}`);
          return await read(res);
        }
        error = `HTTP ${res.status}`;
        if (res.status < 500) throw new BlockedError(`${error}: ${url}`);
      } catch (e) {
        if (e instanceof BlockedError) throw e;
        error = e instanceof Error ? e.message : String(e);
      }
      if (attempt >= 2) throw new Error(`${error}: ${url}`);
      await sleep(10_000 * (attempt + 1));
    }
  }
}
