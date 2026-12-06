import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Dialog } from "@pli.dev/react";
import {
  VIDEO_FILE_EXTENSIONS,
  VIDEO_HOSTS,
  VIDEO_PROVIDER_LABELS,
  VIDEO_PROVIDERS,
  fetchVideoPoster,
  isPlayableVideo,
  parseVideoUrl,
  videoLabel,
  videoLinkProblem,
  videoPlayerUrl,
  type FetchedPoster,
  type ParsedVideo,
  type VideoElement,
  type VideoProvider,
} from "@pli.dev/decks";

/** What a player (yours or the built-in one) is given. */
export interface VideoPlayerProps {
  /** The video as stored in the deck. */
  video: VideoElement;
  /** The address to load, built from the video's id: the provider's embed address, or the file's address. Never `null` here. */
  playerUrl: string;
  /** `"embed"`: put `playerUrl` in a sandboxed iframe. `"file"`: play `playerUrl` in a `<video>` with controls. */
  mode: "embed" | "file";
  /** The picture the video shows before it plays. */
  poster: string;
  /** A name for the video, for screen readers. */
  label: string;
  /** Call when the player is done (the person closed it) so that the slide shows the poster again. */
  onStop: () => void;
}

/** How apps control video in `PliDeck`: the `video` prop. */
export interface PliDeckVideoOptions {
  /** Which kinds of link can be added and played. Default `["youtube", "vimeo", "file"]`. A video of a kind left out shows its poster with a link. */
  providers?: readonly VideoProvider[];
  /**
   * Your own player, in place of the built-in one (to play through your own proxy, an analytics layer, a licensed player…).
   * Return `null` to fall back to the built-in one for that video. Only called for links that passed the checks.
   */
  renderPlayer?: (props: VideoPlayerProps) => ReactNode;
  /**
   * Turns a video file chosen from the computer into the address it plays from (your storage; it should end in `.mp4` or
   * `.webm`). With it, Insert > Video offers "Upload from computer…". Videos are never embedded in the deck itself.
   */
  upload?: (file: File) => Promise<string> | string;
  /**
   * Gets the poster and title of a YouTube or Vimeo video when it is added. By default the browser asks the provider (no key
   * needed). `false` asks nobody (a plain placeholder is the poster); a function does it your way, such as through your own server
   * when the page's Content-Security-Policy forbids those requests.
   */
  poster?: false | ((video: ParsedVideo) => Promise<FetchedPoster> | FetchedPoster);
}

export interface ResolvedVideoOptions {
  enabled: boolean;
  providers: readonly VideoProvider[];
  renderPlayer?: PliDeckVideoOptions["renderPlayer"];
  upload?: PliDeckVideoOptions["upload"];
  poster?: PliDeckVideoOptions["poster"];
}

const DEFAULTS: ResolvedVideoOptions = { enabled: true, providers: VIDEO_PROVIDERS };

export function resolveVideoOptions(video: false | PliDeckVideoOptions | undefined): ResolvedVideoOptions {
  if (video === false) return { enabled: false, providers: [] };
  if (!video) return DEFAULTS;
  return { enabled: true, providers: video.providers ?? VIDEO_PROVIDERS, renderPlayer: video.renderPlayer, upload: video.upload, poster: video.poster };
}

const VideoOptionsContext = createContext<ResolvedVideoOptions>(DEFAULTS);

/** Gives `PliDeck`'s video options to the slides under it. `PliDeck` does this itself; use it when you draw `SlideView` or `PresentMode` on their own. */
export function VideoOptionsProvider({ video, children }: { video?: false | PliDeckVideoOptions; children?: ReactNode }) {
  const value = useMemo(() => resolveVideoOptions(video), [video]);
  return <VideoOptionsContext.Provider value={value}>{children}</VideoOptionsContext.Provider>;
}

export const useVideoOptions = (): ResolvedVideoOptions => useContext(VideoOptionsContext);

/** The sandbox of the iframe a video plays in: the provider's own scripts, nothing that can navigate the page. */
export const EMBED_SANDBOX = "allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox";

/** What the player can say went wrong. */
type Trouble = { kind: "blocked"; host: string } | { kind: "failed" };

const hostOf = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

/**
 * Plays a video over its slide: a YouTube or Vimeo embed in a sandboxed iframe (from the provider's own address only), or
 * a file in a `<video>` with controls. It says so when the page's Content-Security-Policy or the network stops it.
 */
export function VideoPlayer({ el, poster, onStop }: { el: VideoElement; poster: string; onStop: () => void }) {
  const options = useVideoOptions();
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const url = options.enabled && isPlayableVideo(el, { providers: options.providers }) ? videoPlayerUrl(el, { autoplay: true }) : null;
  const mode: "embed" | "file" = el.provider === "file" ? "file" : "embed";
  const label = videoLabel(el);
  const origin = url ? new URL(url).origin : "";

  // A Content-Security-Policy that doesn't allow the player says so in an event; that is the one way a page can tell.
  useEffect(() => {
    if (!url || typeof document === "undefined") return;
    const onViolation = (e: Event) => {
      const v = e as SecurityPolicyViolationEvent;
      if (!/^(frame-src|child-src|media-src|default-src)/.test(v.effectiveDirective || v.violatedDirective || "")) return;
      if (v.blockedURI && (url.startsWith(v.blockedURI) || v.blockedURI.startsWith(origin) || hostOf(v.blockedURI) === hostOf(url))) setTrouble({ kind: "blocked", host: hostOf(url) });
    };
    document.addEventListener("securitypolicyviolation", onViolation);
    return () => document.removeEventListener("securitypolicyviolation", onViolation);
  }, [url, origin]);
  useEffect(() => setTrouble(null), [url]);

  if (!url) return <VideoTrouble el={el} trouble={{ kind: "failed" }} onStop={onStop} disabled />;
  if (options.renderPlayer) {
    const custom = options.renderPlayer({ video: el, playerUrl: url, mode, poster, label, onStop });
    if (custom !== null && custom !== undefined) return <div className="pli-deck-video-live" data-player="custom">{custom}</div>;
  }
  return (
    <div className="pli-deck-video-live" data-provider={el.provider} data-playing="">
      {mode === "embed" ? (
        <iframe
          className="pli-deck-video-frame"
          src={url}
          title={label}
          sandbox={EMBED_SANDBOX}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          loading="eager"
        />
      ) : (
        <video className="pli-deck-video-file" src={url} poster={poster} controls autoPlay playsInline preload="metadata" aria-label={label} onError={() => setTrouble({ kind: "failed" })} />
      )}
      {trouble && <VideoTrouble el={el} trouble={trouble} onStop={onStop} />}
      <button type="button" className="pli-deck-video-stop" aria-label="Stop video" title="Stop video" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onStop(); }}>×</button>
    </div>
  );
}

/** Says why a video isn't playing, and where it can be watched instead. */
function VideoTrouble({ el, trouble, onStop, disabled }: { el: VideoElement; trouble: Trouble; onStop: () => void; disabled?: boolean }) {
  const name = VIDEO_PROVIDER_LABELS[el.provider];
  const open = parseVideoUrl(el.url)?.url;
  let message: string;
  if (disabled) message = "Videos can't be played here.";
  else if (trouble.kind === "blocked") message = `This page's security policy (Content-Security-Policy) blocks videos from ${trouble.host}. Whoever runs this site needs to allow it under frame-src (and media-src for video files).`;
  else message = el.provider === "file" ? "This video file couldn't be played. The link may be wrong, the file may be a type this browser can't play, or the site may not allow it." : `This ${name} video couldn't be played. It may be private, removed, or not allowed to be shown on other sites, or you may be offline.`;
  return (
    <div className="pli-deck-video-trouble" role="alert" onPointerDown={(e) => e.stopPropagation()}>
      <p>{message}</p>
      <p>
        {open && <a href={open} target="_blank" rel="noopener noreferrer">{el.provider === "file" ? "Open the file" : `Watch on ${name}`}</a>}
        {!disabled && <button type="button" className="pli-button" onClick={onStop}>Close</button>}
      </p>
    </div>
  );
}

/** The play badge drawn over a poster: a round dark button with a white triangle. */
export function PlayBadge() {
  return (
    <span className="pli-deck-video-badge" aria-hidden="true">
      <svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false">
        <circle cx="32" cy="32" r="30" fill="#000" fillOpacity="0.62" />
        <path d="M26 20 L46 32 L26 44 Z" fill="#fff" />
      </svg>
    </span>
  );
}

// ---- The dialog -----------------------------------------------------------------------------------------------------

export interface VideoDialogResult {
  url: string;
  poster?: string;
  title?: string;
  start?: number;
}

/**
 * Asks for the link of a video. A YouTube or Vimeo link is looked up for its picture and title (unless the options say not
 * to); a file link needs nothing. `initial` edits the video that is there.
 */
export function VideoDialog({ initial, options, onApply, onClose }: { initial?: VideoElement; options: ResolvedVideoOptions; onApply: (result: VideoDialogResult) => void; onClose: () => void }) {
  const [text, setText] = useState(initial?.url ?? "");
  const [start, setStart] = useState(initial?.start ? String(initial.start) : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const kinds = options.providers.map((p) => VIDEO_PROVIDER_LABELS[p]);
  const hint = `Works with ${kinds.length ? kinds.join(", ").replace(/, ([^,]*)$/, " and $1") : "no links"}${options.providers.includes("file") ? ` (${VIDEO_FILE_EXTENSIONS.slice(0, 3).map((e) => `.${e}`).join(", ")}…)` : ""} links.`;

  const apply = async () => {
    const problem = videoLinkProblem(text, { providers: options.providers });
    if (problem) return setError(problem);
    const parsed = parseVideoUrl(text, { providers: options.providers })!;
    const seconds = start.trim() === "" ? undefined : Number(start.trim());
    if (seconds !== undefined && (!Number.isFinite(seconds) || seconds < 0)) return setError("Start time is a number of seconds, such as 90.");
    setError("");
    const same = initial && initial.url === parsed.url;
    let got: FetchedPoster = {};
    if (!same && options.poster !== false) {
      setBusy(true);
      try {
        got = options.poster ? await options.poster(parsed) : await fetchVideoPoster(parsed);
      } catch {
        got = {};
      }
      if (!alive.current) return;
      setBusy(false);
    }
    onApply({ url: parsed.url, ...(got.poster ? { poster: got.poster } : {}), ...(got.title ? { title: got.title } : {}), ...(seconds ? { start: seconds } : parsed.start && !same ? { start: parsed.start } : {}) });
    onClose();
  };

  return (
    <Dialog
      open
      title={initial ? "Video link" : "Insert video"}
      onClose={onClose}
      onSubmit={() => void apply()}
      actions={
        <>
          <span className="pli-spacer-flex" />
          <button type="button" className="pli-button" onClick={onClose}>Cancel</button>
          <button type="submit" className="pli-button pli-button-primary" disabled={!text.trim() || busy}>{busy ? "Checking…" : initial ? "Apply" : "Insert"}</button>
        </>
      }
    >
      <div className="pli-deck-video-dialog">
        <label className="pli-field-row">
          <span>Video link</span>
          <input type="text" aria-label="Video link" value={text} autoFocus placeholder="https://www.youtube.com/watch?v=…" aria-invalid={error ? true : undefined} aria-describedby="pli-deck-video-hint" onChange={(e) => { setText(e.target.value); setError(""); }} />
        </label>
        <label className="pli-field-row">
          <span>Start at (seconds)</span>
          <input type="text" inputMode="numeric" aria-label="Start at (seconds)" value={start} placeholder="0" onChange={(e) => { setStart(e.target.value); setError(""); }} />
        </label>
        <p id="pli-deck-video-hint" className="pli-deck-muted">{hint}</p>
        {error && <p role="alert" className="pli-deck-video-error">{error}</p>}
      </div>
    </Dialog>
  );
}

/** A frame of a video file the person chose, as a JPEG `data:` URI (for the poster of an uploaded video). Never throws. */
export async function posterFromFile(file: File): Promise<string | undefined> {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function" || /jsdom/i.test(navigator.userAgent)) return undefined;
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), 6000);
      video.onloadeddata = () => {
        clearTimeout(timer);
        video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
      };
      video.onseeked = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => reject(new Error("unreadable"));
    });
    const canvas = document.createElement("canvas");
    const k = Math.min(1, 1280 / (video.videoWidth || 1280));
    canvas.width = Math.max(1, Math.round((video.videoWidth || 1280) * k));
    canvas.height = Math.max(1, Math.round((video.videoHeight || 720) * k));
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const uri = canvas.toDataURL("image/jpeg", 0.8);
    return uri.startsWith("data:image/jpeg") ? uri : undefined;
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The addresses a page's Content-Security-Policy needs to allow for the given kinds of video (for messages and docs). */
export function videoCspHosts(providers: readonly VideoProvider[] = VIDEO_PROVIDERS): { frame: string[]; image: string[] } {
  const out = { frame: [] as string[], image: [] as string[] };
  for (const p of providers) {
    if (p === "file") continue;
    out.frame.push(...VIDEO_HOSTS[p].frame);
    out.image.push(...VIDEO_HOSTS[p].image);
  }
  return out;
}
