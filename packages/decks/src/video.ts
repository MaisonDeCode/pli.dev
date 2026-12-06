import type { VideoElement, VideoProvider } from "./model";
import { rgbaPng } from "./pptx/png";

/**
 * Video links: what a person may paste, what the deck keeps, and the address a player loads.
 *
 * Only these are ever played: a YouTube or Vimeo video (through that site's own embed address, which is built here from a
 * video id, never taken from the pasted text) and a video file at an `https:` address (`http:` too for a direct file, since
 * a file is not a page that can run scripts). Everything else, including `javascript:`, `data:` and `blob:` addresses,
 * addresses with a user name or password, and pages on other sites, is refused.
 */

export const VIDEO_PROVIDERS: readonly VideoProvider[] = ["youtube", "vimeo", "file"];

/** Names for the providers, for menus and messages. */
export const VIDEO_PROVIDER_LABELS: Record<VideoProvider, string> = { youtube: "YouTube", vimeo: "Vimeo", file: "Video file" };

/** File types a browser can play. The list is a guide to what a link means, not a promise that every browser plays every one. */
export const VIDEO_FILE_EXTENSIONS: readonly string[] = ["mp4", "m4v", "webm", "ogv", "mov"];

/** What the player and the picture of a video are loaded from, for a Content-Security-Policy (`frame-src`, `img-src`, `media-src`). */
export const VIDEO_HOSTS: Record<Exclude<VideoProvider, "file">, { frame: string[]; image: string[] }> = {
  youtube: { frame: ["https://www.youtube.com"], image: ["https://i.ytimg.com"] },
  vimeo: { frame: ["https://player.vimeo.com"], image: ["https://i.vimeocdn.com"] },
};

const MAX_URL = 2000;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{1,12}$/;
const VIMEO_HASH = /^[A-Za-z0-9]{6,32}$/;

export interface ParsedVideo {
  provider: VideoProvider;
  /** The address to keep: YouTube's watch address, Vimeo's page address, or the file's address. */
  url: string;
  /** The provider's id for the video. */
  id?: string;
  /** Where playback starts, in seconds, when the link said so. */
  start?: number;
}

export interface ParseVideoOptions {
  /** Which kinds of link are accepted (default all of them). */
  providers?: readonly VideoProvider[];
}

/** `1m30s`, `1h2m3s`, `90` or `90s` as seconds. */
function seconds(text: string | null | undefined): number | undefined {
  if (!text) return undefined;
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i.exec(text.trim());
  if (!m || (!m[1] && !m[2] && !m[3])) return undefined;
  const n = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return Number.isFinite(n) && n > 0 && n < 86_400 ? n : undefined;
}

function toUrl(input: string): URL | null {
  const raw = input.trim();
  if (!raw || raw.length > MAX_URL || /[\s\u0000-\u001f<>"']/.test(raw)) return null;
  // a link pasted without its scheme (`youtu.be/…`, `www.youtube.com/…`) is a web address; any other scheme is not
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[a-z0-9.-]+:\d+(\/|$)/i.test(raw);
  const withScheme = hasScheme ? raw : /^\/\//.test(raw) ? `https:${raw}` : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || !url.hostname) return null;
    return url;
  } catch {
    return null;
  }
}

function youtube(url: URL): ParsedVideo | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  let id: string | undefined;
  if (host === "youtu.be") id = url.pathname.split("/")[1];
  else if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") id = url.searchParams.get("v") ?? undefined;
    else if (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live" || parts[0] === "v") id = parts[1];
  } else return null;
  // `embed/videoseries?list=…` is a playlist, not a video
  if (!id || !YOUTUBE_ID.test(id) || id === "videoseries") return null;
  const start = seconds(url.searchParams.get("t")) ?? seconds(url.searchParams.get("start")) ?? seconds(new URLSearchParams(url.hash.replace(/^#/, "")).get("t"));
  return { provider: "youtube", url: `https://www.youtube.com/watch?v=${id}`, id, ...(start ? { start } : {}) };
}

function vimeo(url: URL): ParsedVideo | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | undefined;
  let hash: string | undefined = url.searchParams.get("h") ?? undefined;
  if (host === "player.vimeo.com") {
    if (parts[0] !== "video") return null;
    id = parts[1];
  } else {
    // vimeo.com/123, vimeo.com/123/abcdef0123 (unlisted), vimeo.com/channels/name/123, vimeo.com/groups/name/videos/123
    const at = parts.findIndex((p) => VIMEO_ID.test(p));
    if (at < 0) return null;
    if (at > 0 && !["channels", "groups", "album", "showcase", "ondemand"].includes(parts[0]!)) return null;
    id = parts[at];
    if (!hash && parts[at + 1] && VIMEO_HASH.test(parts[at + 1]!)) hash = parts[at + 1];
  }
  if (!id || !VIMEO_ID.test(id)) return null;
  if (hash && !VIMEO_HASH.test(hash)) hash = undefined;
  const start = seconds(new URLSearchParams(url.hash.replace(/^#/, "")).get("t"));
  return { provider: "vimeo", url: `https://vimeo.com/${id}${hash ? `/${hash}` : ""}`, id, ...(start ? { start } : {}) };
}

function file(url: URL): ParsedVideo | null {
  const ext = /\.([a-z0-9]{2,4})$/i.exec(url.pathname)?.[1]?.toLowerCase();
  if (!ext || !VIDEO_FILE_EXTENSIONS.includes(ext)) return null;
  const start = seconds(new URLSearchParams(url.hash.replace(/^#t=/, "t=")).get("t"));
  url.hash = "";
  return { provider: "file", url: url.href, ...(start ? { start } : {}) };
}

/**
 * Reads a video link: a YouTube link (watch, share, embed, shorts), a Vimeo link (page, player, unlisted with its key) or
 * a direct link to a video file (`.mp4`, `.webm`…). Returns the link in its plain form, or `null` when it is none of
 * those or is not safe to play.
 */
export function parseVideoUrl(input: string, options: ParseVideoOptions = {}): ParsedVideo | null {
  const url = toUrl(input);
  if (!url) return null;
  const allowed = options.providers ?? VIDEO_PROVIDERS;
  let parsed = youtube(url) ?? vimeo(url);
  // A page of YouTube or Vimeo is always reached over https, whatever the pasted address said; only a file may stay on http.
  if (!parsed && !/(^|\.)(youtube|youtube-nocookie|youtu|vimeo)\.(com|be)$/i.test(url.hostname)) parsed = file(url);
  if (!parsed || !allowed.includes(parsed.provider)) return null;
  return parsed;
}

/** Why a link was refused, in words a person can act on. */
export function videoLinkProblem(input: string, options: ParseVideoOptions = {}): string | undefined {
  const text = input.trim();
  if (!text) return "Paste a link to a video.";
  if (parseVideoUrl(text, options)) return undefined;
  const url = toUrl(text);
  if (!url) return /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^https?:/i.test(text) ? "Only web links (https://) can be used." : "That doesn't look like a web link.";
  const any = parseVideoUrl(text);
  if (any) return `${VIDEO_PROVIDER_LABELS[any.provider]} links aren't allowed here.`;
  if (/(^|\.)(youtube|youtu|vimeo)\.(com|be)$/i.test(url.hostname)) return "That link doesn't point to a single video.";
  return `Paste a YouTube or Vimeo link, or a link to a video file (${VIDEO_FILE_EXTENSIONS.slice(0, 3).map((e) => `.${e}`).join(", ")}…).`;
}

/** Whether a stored element's link is one the player may load. Run again whenever a deck is loaded or imported. */
export function isPlayableVideo(video: Pick<VideoElement, "provider" | "url">, options: ParseVideoOptions = {}): boolean {
  const parsed = parseVideoUrl(video.url, options);
  return !!parsed && parsed.provider === video.provider;
}

/** The address of a poster that may be kept: a `data:image/` picture or an `https:` address. */
export function safePosterUrl(poster: string | undefined): string | undefined {
  if (!poster) return undefined;
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(poster)) return poster;
  if (poster.length <= MAX_URL && /^https:\/\//i.test(poster)) {
    const url = toUrl(poster);
    if (url?.protocol === "https:") return url.href;
  }
  return undefined;
}

/**
 * What a player loads. A YouTube or Vimeo video: the provider's embed address, built from the video id. A file: the file's
 * address (play it in a `<video>`). `null` when the link isn't playable.
 */
export function videoPlayerUrl(video: Pick<VideoElement, "provider" | "url" | "start">, options: { autoplay?: boolean } = {}): string | null {
  const parsed = parseVideoUrl(video.url);
  if (!parsed || parsed.provider !== video.provider) return null;
  const start = video.start ?? parsed.start;
  if (parsed.provider === "youtube") {
    const q = new URLSearchParams({ rel: "0", playsinline: "1" });
    if (start) q.set("start", String(Math.floor(start)));
    if (options.autoplay) q.set("autoplay", "1");
    return `https://www.youtube.com/embed/${parsed.id}?${q}`;
  }
  if (parsed.provider === "vimeo") {
    const q = new URLSearchParams();
    const hash = /^https:\/\/vimeo\.com\/\d+\/([A-Za-z0-9]+)$/.exec(parsed.url)?.[1];
    if (hash) q.set("h", hash);
    q.set("playsinline", "1");
    if (options.autoplay) q.set("autoplay", "1");
    return `https://player.vimeo.com/video/${parsed.id}?${q}${start ? `#t=${Math.floor(start)}s` : ""}`;
  }
  return start ? `${parsed.url}#t=${Math.floor(start)}` : parsed.url;
}

/** A short name for a video, for labels and alternative text: its host or file name. */
export function videoLabel(video: Pick<VideoElement, "provider" | "url" | "alt" | "name">): string {
  if (video.alt) return video.alt;
  if (video.provider === "youtube") return "YouTube video";
  if (video.provider === "vimeo") return "Vimeo video";
  try {
    const name = decodeURIComponent(new URL(video.url).pathname.split("/").pop() ?? "");
    return name ? `Video: ${name}` : "Video";
  } catch {
    return "Video";
  }
}

// ---- Posters -------------------------------------------------------------------------------------------------------

let placeholder: string | undefined;

function base64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/** The picture a video shows when it has none of its own: a dark 16:9 frame with a play triangle (a PNG, as a `data:` URI). */
export function placeholderPoster(): string {
  if (placeholder) return placeholder;
  const w = 320;
  const h = 180;
  const px = new Uint8Array(w * h * 4);
  const [cx, cy, r] = [w / 2, h / 2, 34];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 4;
      // a soft vertical shade of charcoal
      const shade = 30 + Math.round((y / h) * 10);
      let [rr, gg, bb] = [shade, shade + 2, shade + 6];
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const inCircle = dx * dx + dy * dy <= r * r;
      // the triangle points right, centred a little to the right of the circle's centre so it looks centred
      const tx = dx + 8;
      const inTriangle = tx >= -14 && tx <= 20 && Math.abs(dy) <= (20 - tx) * 0.65;
      if (inTriangle) [rr, gg, bb] = [245, 245, 245];
      else if (inCircle) [rr, gg, bb] = [70, 74, 82];
      px.set([rr, gg, bb, 255], at);
    }
  placeholder = `data:image/png;base64,${base64(rgbaPng(w, h, px))}`;
  return placeholder;
}

/** The poster to draw: the element's own, or the placeholder. */
export function posterOf(video: Pick<VideoElement, "poster">): string {
  return safePosterUrl(video.poster) ?? placeholderPoster();
}

/**
 * Pictures of a YouTube or Vimeo video that can be had without an API key, best first. YouTube serves its still frames
 * from a fixed address; Vimeo's come from its public oEmbed answer (see `fetchVideoPoster`).
 */
export function posterCandidates(video: ParsedVideo): string[] {
  if (video.provider === "youtube" && video.id) return [`https://i.ytimg.com/vi/${video.id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`];
  return [];
}

export type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; arrayBuffer(): Promise<ArrayBuffer>; json(): Promise<unknown> }>;

export interface FetchedPoster {
  /** The picture as a `data:` URI, or undefined when it couldn't be had. */
  poster?: string;
  /** The video's title, when the provider told us. */
  title?: string;
}

const MAX_POSTER_BYTES = 2_000_000;

async function image(fetcher: FetchLike, url: string, signal: AbortSignal): Promise<string | undefined> {
  const res = await fetcher(url, { signal });
  if (!res.ok) return undefined;
  const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!/^image\/(jpeg|png|webp|gif)$/.test(type)) return undefined;
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_POSTER_BYTES) return undefined;
  return `data:${type};base64,${base64(bytes)}`;
}

/**
 * Gets a poster and a title for a video from its provider, without an API key: YouTube's still frame and oEmbed answer,
 * Vimeo's oEmbed answer. A direct file has no poster to fetch. Never throws: a failed request (offline, a blocked
 * request, a site that doesn't allow it) gives `{}`, and the video then shows the plain placeholder.
 */
export async function fetchVideoPoster(video: ParsedVideo, options: { fetch?: FetchLike; timeoutMs?: number } = {}): Promise<FetchedPoster> {
  const fetcher = options.fetch ?? (typeof fetch === "function" ? (fetch as unknown as FetchLike) : undefined);
  if (!fetcher || video.provider === "file") return {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 5000);
  const out: FetchedPoster = {};
  try {
    if (video.provider === "youtube") {
      const [title, picture] = await Promise.all([
        fetcher(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(video.url)}`, { signal: controller.signal })
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => (j && typeof (j as { title?: unknown }).title === "string" ? ((j as { title: string }).title as string) : undefined))
          .catch(() => undefined),
        (async () => {
          for (const url of posterCandidates(video)) {
            try {
              const got = await image(fetcher, url, controller.signal);
              if (got) return got;
            } catch {
              /* try the next size */
            }
          }
          return undefined;
        })(),
      ]);
      if (title) out.title = title.slice(0, 300);
      if (picture) out.poster = picture;
    } else {
      const res = await fetcher(`https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(video.url)}`, { signal: controller.signal });
      const json = res.ok ? ((await res.json()) as { title?: unknown; thumbnail_url?: unknown }) : null;
      if (json && typeof json.title === "string") out.title = json.title.slice(0, 300);
      const thumb = json && typeof json.thumbnail_url === "string" ? safePosterUrl(json.thumbnail_url) : undefined;
      if (thumb) out.poster = await image(fetcher, thumb, controller.signal).catch(() => undefined);
    }
  } catch {
    /* offline, blocked or too slow: the placeholder stands in */
  } finally {
    clearTimeout(timer);
  }
  return out;
}
