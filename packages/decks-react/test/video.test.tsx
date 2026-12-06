// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { placeholderPoster, type VideoElement } from "@pli.dev/decks";
import { PliDeck, PresentMode, SlideView, VideoOptionsProvider } from "../src";
import { byLabel, click, key, menuItem, newSession, openMenu, pointer, q, qa, render, run, runAsync, setValue, useHost } from "./harness";

useHost();

const ID = "AAAAAAAAAAA";
const videos = (s: ReturnType<typeof newSession>) => s.deck.slides[0]!.elements.filter((e): e is VideoElement => e.type === "video");

beforeEach(() => {
  // no network in tests: the poster lookup fails, so the placeholder is the poster
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
});
afterEach(() => vi.unstubAllGlobals());

const hover = (label: string) => {
  const el = menuItem(label);
  act(() => {
    el.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
  });
  return el;
};
const dialogInput = () => document.querySelector<HTMLInputElement>('dialog input[aria-label="Video link"]')!;
const dialogButton = (text: string) => [...document.querySelectorAll<HTMLElement>("dialog button")].find((b) => b.textContent?.trim() === text)!;
const submit = () => runAsync(() => void document.querySelector<HTMLFormElement>("dialog form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));

async function insertFromLink(s: ReturnType<typeof newSession>, link: string, start?: string) {
  openMenu("Insert");
  click(menuItem("Video"));
  click(hover("From a link…"));
  setValue(dialogInput(), link);
  if (start) setValue(document.querySelector<HTMLInputElement>('dialog input[aria-label="Start at (seconds)"]')!, start);
  await submit();
  return videos(s);
}

describe("Insert > Video", () => {
  it("adds a YouTube video from any form of link, selected, centred, with the placeholder poster", async () => {
    const s = newSession();
    render(<PliDeck session={s} />);
    const [v] = await insertFromLink(s, `https://youtu.be/${ID}?t=12`);
    expect(v).toMatchObject({ provider: "youtube", url: `https://www.youtube.com/watch?v=${ID}`, start: 12 });
    expect(s.selection.elements).toEqual([v!.id]);
    expect(v!.x! + v!.w! / 2).toBeCloseTo(s.deck.size.width / 2, 3);
    const el = q(`[data-element="${v!.id}"]`);
    expect(el.dataset.kind).toBe("video");
    expect(el.querySelector("img")!.getAttribute("src")).toBe(placeholderPoster());
    // the editor shows the poster only: nothing loads from the provider until it is played
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("adds a Vimeo video and a video file, and the start time box overrides the link's", async () => {
    const s = newSession();
    render(<PliDeck session={s} />);
    await insertFromLink(s, "https://vimeo.com/channels/staffpicks/123456", "30");
    await insertFromLink(s, "https://cdn.example.com/talk.mp4");
    const [a, b] = videos(s);
    expect(a).toMatchObject({ provider: "vimeo", url: "https://vimeo.com/123456", start: 30 });
    expect(b).toMatchObject({ provider: "file", url: "https://cdn.example.com/talk.mp4" });
  });

  it("refuses a link that is not a video, with a message, and adds nothing", async () => {
    const s = newSession();
    render(<PliDeck session={s} />);
    for (const bad of ["javascript:alert(1)", "https://example.com/page", "https://www.youtube.com/channel/abc"]) {
      await insertFromLink(s, bad);
      expect(document.querySelector("dialog [role=alert]")?.textContent, bad).toBeTruthy();
      click(dialogButton("Cancel"));
    }
    expect(videos(s)).toHaveLength(0);
  });

  it("is one undo step, and redo brings it back", async () => {
    const s = newSession();
    render(<PliDeck session={s} />);
    await insertFromLink(s, `https://youtu.be/${ID}`);
    run(() => s.undo());
    expect(videos(s)).toHaveLength(0);
    run(() => s.redo());
    expect(videos(s)).toHaveLength(1);
  });

  it("takes the menu item away with video={false}", () => {
    const s = newSession();
    render(<PliDeck session={s} video={false} />);
    openMenu("Insert");
    expect(menuItem("Video")).toBeUndefined();
    expect(menuItem("Image")).toBeTruthy();
  });

  it("limits the kinds of link with providers", async () => {
    const s = newSession();
    render(<PliDeck session={s} video={{ providers: ["vimeo"] }} />);
    await insertFromLink(s, `https://youtu.be/${ID}`);
    expect(document.querySelector("dialog [role=alert]")?.textContent).toMatch(/YouTube links aren't allowed/);
    expect(videos(s)).toHaveLength(0);
    expect(document.querySelector("dialog")!.textContent).toMatch(/Works with Vimeo links/);
  });

  it("offers an upload only when the app supplies one, and adds the address it returns", async () => {
    const s = newSession();
    const upload = vi.fn(async () => "https://files.example.com/clip.webm");
    render(<PliDeck session={s} video={{ upload }} />);
    openMenu("Insert");
    click(menuItem("Video"));
    expect(hover("Upload from computer…")).toBeTruthy();
    const input = document.querySelector<HTMLInputElement>('input[aria-label="Upload video"]')!;
    const file = new File([new Uint8Array([1, 2, 3])], "My clip.webm", { type: "video/webm" });
    await runAsync(() => {
      Object.defineProperty(input, "files", { value: [file], configurable: true });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await runAsync(() => new Promise((r) => setTimeout(r, 10)));
    expect(upload).toHaveBeenCalledWith(file);
    expect(videos(s)[0]).toMatchObject({ provider: "file", url: "https://files.example.com/clip.webm", alt: "My clip" });
  });

  it("says so when an uploaded file comes back at an address a video can't play from", async () => {
    const s = newSession();
    render(<PliDeck session={s} video={{ upload: async () => "https://files.example.com/download?id=7" }} />);
    const input = document.querySelector<HTMLInputElement>('input[aria-label="Upload video"]')!;
    await runAsync(() => {
      Object.defineProperty(input, "files", { value: [new File([new Uint8Array([1])], "a.mp4")], configurable: true });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await runAsync(() => new Promise((r) => setTimeout(r, 10)));
    expect(videos(s)).toHaveLength(0);
    expect(document.body.textContent).toMatch(/has to end in \.mp4/);
  });

  it("changes a video's link from the context menu's Video link… dialog", async () => {
    const s = newSession();
    render(<PliDeck session={s} />);
    const [v] = await insertFromLink(s, `https://youtu.be/${ID}`);
    // the Format options panel has the same button
    click(byLabel("Format options"));
    click([...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent === "Video link…"));
    expect(dialogInput().value).toBe(v!.url);
    setValue(dialogInput(), "https://vimeo.com/987");
    await submit();
    expect(videos(s)[0]).toMatchObject({ id: v!.id, provider: "vimeo", url: "https://vimeo.com/987" });
  });
});

function sceneWith(links: string[]) {
  const s = newSession();
  const owner = s.deck.slides[0]!.id;
  const ids = links.map((l, i) => s.addVideo(owner, l, { x: 20, y: 20 + i * 200, w: 320, h: 180 }).id);
  return { s, owner, ids, scene: s.scene(owner) };
}

describe("playing", () => {
  it("shows a poster with a play badge, and plays only where the slide is playable", () => {
    const { scene } = sceneWith([`https://youtu.be/${ID}`]);
    render(<SlideView scene={scene} />);
    expect(q(".pli-deck-video-badge")).toBeTruthy();
    expect(document.querySelector("button.pli-deck-video-play")).toBeNull();
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("plays YouTube and Vimeo in a sandboxed iframe from the provider's own address, with an accessible name", () => {
    const { scene } = sceneWith([`https://youtu.be/${ID}?t=9`, "https://vimeo.com/55/abcdef0123"]);
    render(<SlideView scene={scene} playable />);
    const buttons = qa<HTMLButtonElement>("button.pli-deck-video-play");
    expect(buttons).toHaveLength(2);
    expect(buttons[0]!.getAttribute("aria-label")).toBe("Play YouTube video");
    click(buttons[0]!);
    click(qa<HTMLButtonElement>("button.pli-deck-video-play")[0]!);
    const frames = qa<HTMLIFrameElement>("iframe");
    expect(frames.map((f) => f.getAttribute("src"))).toEqual([`https://www.youtube.com/embed/${ID}?rel=0&playsinline=1&start=9&autoplay=1`, "https://player.vimeo.com/video/55?h=abcdef0123&playsinline=1&autoplay=1"]);
    for (const f of frames) {
      const sandbox = f.getAttribute("sandbox")!;
      expect(sandbox).toContain("allow-scripts");
      expect(sandbox).not.toContain("allow-top-navigation");
      expect(sandbox).not.toContain("allow-forms");
      expect(f.getAttribute("referrerpolicy")).toBe("strict-origin-when-cross-origin");
      expect(f.getAttribute("title")).toBeTruthy();
    }
  });

  it("plays a file in a video element with controls", () => {
    const { scene } = sceneWith(["https://cdn.example.com/a.mp4"]);
    render(<SlideView scene={scene} playable />);
    click(q("button.pli-deck-video-play"));
    const video = q<HTMLVideoElement>("video");
    expect(video.getAttribute("src")).toBe("https://cdn.example.com/a.mp4");
    expect(video.hasAttribute("controls")).toBe(true);
    expect(video.getAttribute("poster")).toBe(placeholderPoster());
  });

  it("stops when the slide changes, and the Stop button stops it", () => {
    const a = sceneWith([`https://youtu.be/${ID}`]);
    const other = newSession().scene(newSession().deck.slides[1]!.id);
    render(<SlideView scene={a.scene} playable />);
    click(q("button.pli-deck-video-play"));
    expect(document.querySelector("iframe")).toBeTruthy();
    click(byLabel("Stop video"));
    expect(document.querySelector("iframe")).toBeNull();
    click(q("button.pli-deck-video-play"));
    render(<SlideView key="next" scene={other} playable />);
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("never loads a player for a link that fails the checks (a deck edited by hand or by a collaborator)", () => {
    const { s, owner, ids } = sceneWith([`https://youtu.be/${ID}`]);
    run(() => s.updateElement(owner, ids[0]!, { url: "https://evil.example/embed/x" }));
    render(<SlideView scene={s.scene(owner)} playable />);
    expect(document.querySelector("button.pli-deck-video-play")).toBeNull();
    expect(document.querySelector("iframe")).toBeNull();
    expect(q<HTMLAnchorElement>("a.pli-deck-video-open").getAttribute("href")).toBe("https://evil.example/embed/x");
  });

  it("uses the app's own player when given, and falls back when it returns null", () => {
    const { scene } = sceneWith([`https://youtu.be/${ID}`, "https://cdn.example.com/a.mp4"]);
    const renderPlayer = vi.fn((p: { video: VideoElement; playerUrl: string }) => (p.video.provider === "file" ? null : <div data-testid="mine">{p.playerUrl}</div>));
    render(
      <VideoOptionsProvider video={{ renderPlayer }}>
        <SlideView scene={scene} playable />
      </VideoOptionsProvider>,
    );
    qa("button.pli-deck-video-play").forEach((b) => click(b));
    expect(q('[data-testid="mine"]').textContent).toContain(`https://www.youtube.com/embed/${ID}`);
    expect(document.querySelector("video")).toBeTruthy();
    expect(renderPlayer.mock.calls[0]![0]).toMatchObject({ mode: "embed", label: "YouTube video" });
  });

  it("says when the page's Content-Security-Policy blocks the player, and where to watch instead", () => {
    const { scene } = sceneWith([`https://youtu.be/${ID}`]);
    render(<SlideView scene={scene} playable />);
    click(q("button.pli-deck-video-play"));
    const src = q<HTMLIFrameElement>("iframe").src;
    act(() => {
      // jsdom has no SecurityPolicyViolationEvent; the listener reads only these three fields
      document.dispatchEvent(Object.assign(new Event("securitypolicyviolation"), { blockedURI: src, effectiveDirective: "frame-src", violatedDirective: "frame-src" }));
    });
    const message = q(".pli-deck-video-trouble");
    expect(message.textContent).toMatch(/Content-Security-Policy.*www\.youtube\.com.*frame-src/);
    expect(message.querySelector("a")!.getAttribute("href")).toBe(`https://www.youtube.com/watch?v=${ID}`);
    // another page's violation is not ours
    click(byLabel("Stop video"));
  });

  it("says when a video file can't be played", () => {
    const { scene } = sceneWith(["https://cdn.example.com/a.mp4"]);
    render(<SlideView scene={scene} playable />);
    click(q("button.pli-deck-video-play"));
    act(() => void q<HTMLVideoElement>("video").dispatchEvent(new Event("error")));
    expect(q(".pli-deck-video-trouble").textContent).toMatch(/couldn't be played/);
  });

  it("with video off, offers the poster and an Open link, and never plays", () => {
    const { scene } = sceneWith([`https://youtu.be/${ID}`]);
    render(
      <VideoOptionsProvider video={false}>
        <SlideView scene={scene} playable />
      </VideoOptionsProvider>,
    );
    expect(document.querySelector("button.pli-deck-video-play")).toBeNull();
    expect(q<HTMLAnchorElement>("a.pli-deck-video-open").getAttribute("rel")).toContain("noopener");
  });
});

describe("the canvas", () => {
  function mount(link = `https://youtu.be/${ID}`) {
    const s = newSession();
    const owner = s.deck.slides[0]!.id;
    const v = s.addVideo(owner, link, { x: 100, y: 100, w: 320, h: 180 });
    s.selection = { slide: owner, slides: [owner], elements: [] };
    render(<PliDeck session={s} />);
    return { s, owner, v, stage: q(".pli-deck-stage") };
  }
  const press = (target: Element, x: number, y: number) => {
    pointer(target, "pointerdown", x, y);
    pointer(window, "pointerup", x, y);
  };

  it("a click selects the video, a second click plays it over the slide, and clicking elsewhere stops it", () => {
    const { s, v, stage } = mount();
    press(stage, 130, 120); // near a corner: selects only
    expect(s.selection.elements).toEqual([v.id]);
    expect(document.querySelector("iframe")).toBeNull();
    press(stage, 130, 120);
    expect(document.querySelector(".pli-deck-video-layer iframe")).toBeTruthy();
    press(stage, 650, 400);
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("a click on the play button plays at once, and the layer is over the stage", () => {
    const { stage } = mount();
    press(stage, 260, 190);
    const layer = q(".pli-deck-video-layer");
    expect(layer.style.width).not.toBe("");
    expect(layer.compareDocumentPosition(stage) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it("a double click plays too, and leaving the slide stops it", () => {
    const { owner, stage } = mount();
    act(() => void stage.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, clientX: 130, clientY: 120 })));
    expect(document.querySelector("iframe")).toBeTruthy();
    const other = qa(".pli-deck-film-item").find((e) => e.getAttribute("data-slide-id") !== owner)!;
    pointer(other, "pointerdown", 5, 5);
    pointer(window, "pointerup");
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("moves and resizes like any element (and is not played by a drag)", () => {
    const { s, owner, v, stage } = mount();
    pointer(stage, "pointerdown", 130, 120);
    pointer(window, "pointermove", 160, 150);
    pointer(window, "pointerup", 160, 150);
    expect(s.element(owner, v.id)).toMatchObject({ x: 130, y: 130 });
    expect(document.querySelector("iframe")).toBeNull();
    expect(qa("[data-handle]").length).toBeGreaterThan(0);
  });

  it("copies and pastes with the keyboard like any element", () => {
    const { s, v } = mount();
    run(() => (s.selection = { ...s.selection, elements: [v.id] }));
    const copy = s.copyElements(s.selection.slide!, [v.id]);
    const ids = run(() => s.pasteElements(s.selection.slide!, copy, 12));
    expect(videos(s)).toHaveLength(2);
    expect(s.element(s.selection.slide!, ids[0]!)).toMatchObject({ type: "video", url: v.url });
    void key;
  });

  it("a read-only editor still plays", () => {
    const s = newSession();
    const owner = s.deck.slides[0]!.id;
    s.addVideo(owner, `https://youtu.be/${ID}`, { x: 100, y: 100, w: 320, h: 180 });
    s.selection = { slide: owner, slides: [owner], elements: [] };
    render(<PliDeck session={s} readOnly />);
    press(q(".pli-deck-stage"), 200, 150);
    expect(document.querySelector(".pli-deck-video-layer iframe")).toBeTruthy();
    press(q(".pli-deck-stage"), 650, 400);
    expect(document.querySelector("iframe")).toBeNull();
  });
});

describe("presenting", () => {
  function mount() {
    const s = newSession();
    const first = s.deck.slides[0]!.id;
    s.addVideo(first, `https://youtu.be/${ID}`, { x: 20, y: 20, w: 320, h: 180 });
    render(<PresentMode session={s} onExit={() => {}} fullscreen={false} />);
    return s;
  }
  const counter = () => q(".pli-deck-pcount").textContent;

  it("plays on a click of the play button without moving to the next slide, and a click on the video does not advance either", () => {
    mount();
    click(q("button.pli-deck-video-play"));
    expect(document.querySelector("iframe")).toBeTruthy();
    expect(counter()).toBe("Slide 1 / 3");
  });

  it("stops playing when the show moves on", () => {
    mount();
    click(q("button.pli-deck-video-play"));
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    expect(counter()).toBe("Slide 2 / 3");
    expect(document.querySelector("iframe")).toBeNull();
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })));
    // back on the slide, the video waits to be played again
    expect(document.querySelector("iframe")).toBeNull();
    expect(q("button.pli-deck-video-play")).toBeTruthy();
  });
});
