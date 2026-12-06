import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  DeckSession,
  createDeck,
  deckReducer,
  fetchVideoPoster,
  fromPptx,
  isPlayableVideo,
  parseDeck,
  parseVideoUrl,
  placeholderPoster,
  resolveSlide,
  serializeDeck,
  toPdf,
  toPptx,
  validateDeck,
  videoLinkProblem,
  videoPlayerUrl,
  type Deck,
  type FetchLike,
  type VideoElement,
} from "../src";
import { PNG_1X1, simpleDeck, xfrm } from "./fixtures/build-pptx";

const ID = "AAAAAAAAAAA"; // a made-up 11 character YouTube id
const ID2 = "BBBBBBBBBBB";

describe("video links", () => {
  it("reads YouTube links of every form", () => {
    const forms = [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&list=PLxxxx&index=2`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}?si=abc`,
      `https://www.youtube.com/embed/${ID}?feature=oembed`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/live/${ID}`,
      `youtu.be/${ID}`,
      `www.youtube.com/watch?v=${ID}`,
      `  https://www.youtube.com/watch?v=${ID}  `,
      `http://www.youtube.com/watch?v=${ID}`,
    ];
    for (const f of forms) expect(parseVideoUrl(f), f).toMatchObject({ provider: "youtube", id: ID, url: `https://www.youtube.com/watch?v=${ID}` });
  });

  it("reads the start time of a YouTube link", () => {
    expect(parseVideoUrl(`https://youtu.be/${ID}?t=90`)?.start).toBe(90);
    expect(parseVideoUrl(`https://www.youtube.com/watch?v=${ID}&t=1m30s`)?.start).toBe(90);
    expect(parseVideoUrl(`https://www.youtube.com/embed/${ID}?start=12`)?.start).toBe(12);
    expect(parseVideoUrl(`https://www.youtube.com/watch?v=${ID}&t=abc`)?.start).toBeUndefined();
  });

  it("reads Vimeo links: page, channel, player and unlisted with its key", () => {
    expect(parseVideoUrl("https://vimeo.com/123456789")).toMatchObject({ provider: "vimeo", id: "123456789", url: "https://vimeo.com/123456789" });
    expect(parseVideoUrl("https://www.vimeo.com/channels/staffpicks/123456789")).toMatchObject({ provider: "vimeo", id: "123456789" });
    expect(parseVideoUrl("https://vimeo.com/groups/name/videos/123456789")).toMatchObject({ provider: "vimeo", id: "123456789" });
    expect(parseVideoUrl("https://player.vimeo.com/video/123456789?h=abcdef0123")).toMatchObject({ provider: "vimeo", id: "123456789", url: "https://vimeo.com/123456789/abcdef0123" });
    expect(parseVideoUrl("https://vimeo.com/123456789/abcdef0123")).toMatchObject({ url: "https://vimeo.com/123456789/abcdef0123" });
    expect(parseVideoUrl("https://vimeo.com/about")).toBeNull();
  });

  it("reads a direct link to a video file", () => {
    expect(parseVideoUrl("https://example.com/media/clip.mp4")).toMatchObject({ provider: "file", url: "https://example.com/media/clip.mp4" });
    expect(parseVideoUrl("https://cdn.example.com/a/b.WEBM?token=1")).toMatchObject({ provider: "file" });
    expect(parseVideoUrl("http://example.com/clip.mp4")).toMatchObject({ provider: "file", url: "http://example.com/clip.mp4" });
    expect(parseVideoUrl("https://example.com/clip.mp4#t=5")).toMatchObject({ url: "https://example.com/clip.mp4", start: 5 });
  });

  it("refuses links that are not safe or not videos", () => {
    const bad = [
      "",
      "   ",
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)//.mp4",
      "data:video/mp4;base64,AAAA",
      "blob:https://example.com/1234.mp4",
      "file:///Users/x/clip.mp4",
      "ftp://example.com/clip.mp4",
      "https://user:pass@example.com/clip.mp4",
      "https://example.com/page.html",
      "https://example.com/watch?v=" + ID,
      "https://evil.example/youtube.com/watch?v=" + ID,
      "https://youtube.com.evil.example/watch?v=" + ID,
      "https://notyoutube.com/watch?v=" + ID,
      "https://www.youtube.com/watch?v=short",
      "https://www.youtube.com/embed/videoseries?list=PLxxxx",
      `https://www.youtube.com/watch?v=${ID}"onload="x`,
      `https://www.youtube.com/watch?v=${ID}<script>`,
      "https://example.com/" + "a".repeat(2100) + ".mp4",
    ];
    for (const b of bad) expect(parseVideoUrl(b), b).toBeNull();
  });

  it("can be limited to some kinds of link", () => {
    expect(parseVideoUrl(`https://youtu.be/${ID}`, { providers: ["vimeo", "file"] })).toBeNull();
    expect(parseVideoUrl("https://example.com/a.mp4", { providers: ["youtube"] })).toBeNull();
    expect(parseVideoUrl("https://vimeo.com/1234", { providers: ["vimeo"] })).not.toBeNull();
  });

  it("says why a link was refused", () => {
    expect(videoLinkProblem("")).toMatch(/paste/i);
    expect(videoLinkProblem("javascript:alert(1)")).toMatch(/https/);
    expect(videoLinkProblem("https://example.com/page")).toMatch(/YouTube or Vimeo/);
    expect(videoLinkProblem("https://www.youtube.com/channel/xyz")).toMatch(/single video/);
    expect(videoLinkProblem(`https://youtu.be/${ID}`, { providers: ["file"] })).toMatch(/YouTube links aren't allowed/);
    expect(videoLinkProblem(`https://youtu.be/${ID}`)).toBeUndefined();
  });

  it("builds the player address from the id, never from the pasted text", () => {
    const yt = videoPlayerUrl({ provider: "youtube", url: `https://www.youtube.com/watch?v=${ID}`, start: 30 }, { autoplay: true });
    expect(yt).toBe(`https://www.youtube.com/embed/${ID}?rel=0&playsinline=1&start=30&autoplay=1`);
    expect(videoPlayerUrl({ provider: "vimeo", url: "https://vimeo.com/123/abcdef0123" })).toBe("https://player.vimeo.com/video/123?h=abcdef0123&playsinline=1");
    expect(videoPlayerUrl({ provider: "file", url: "https://example.com/a.mp4" })).toBe("https://example.com/a.mp4");
    // a stored link that is not valid (a deck edited by hand, a collaborator's op) has no player
    expect(videoPlayerUrl({ provider: "youtube", url: "https://evil.example/embed/x" })).toBeNull();
    expect(videoPlayerUrl({ provider: "file", url: "javascript:alert(1)" })).toBeNull();
    expect(videoPlayerUrl({ provider: "vimeo", url: `https://www.youtube.com/watch?v=${ID}` })).toBeNull();
    expect(isPlayableVideo({ provider: "file", url: "javascript:alert(1)" })).toBe(false);
  });
});

describe("video posters", () => {
  const png = new Uint8Array(PNG_1X1);
  const answer = (body: unknown, type = "image/jpeg", ok = true): ReturnType<FetchLike> =>
    Promise.resolve({ ok, status: ok ? 200 : 404, headers: { get: (n: string) => (n.toLowerCase() === "content-type" ? type : null) }, arrayBuffer: async () => png.buffer.slice(0) as ArrayBuffer, json: async () => body });

  it("has a placeholder that is a real PNG", () => {
    const uri = placeholderPoster();
    expect(uri.startsWith("data:image/png;base64,")).toBe(true);
    const bytes = Uint8Array.from(atob(uri.split(",")[1]!), (c) => c.charCodeAt(0));
    expect([...bytes.slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
    expect(new DataView(bytes.buffer).getUint32(16)).toBe(320);
  });

  it("gets a YouTube still and title without a key, trying the big picture first", async () => {
    const asked: string[] = [];
    const got = await fetchVideoPoster(parseVideoUrl(`https://youtu.be/${ID}`)!, {
      fetch: (url) => {
        asked.push(url);
        if (url.includes("oembed")) return answer({ title: "A talk" }, "application/json");
        return url.includes("maxres") ? answer(null, "text/html", false) : answer(null);
      },
    });
    expect(got.title).toBe("A talk");
    expect(got.poster?.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(asked.some((u) => u.includes("maxresdefault"))).toBe(true);
    expect(asked.some((u) => u.includes("mqdefault"))).toBe(true);
  });

  it("gets a Vimeo still from oEmbed", async () => {
    const got = await fetchVideoPoster(parseVideoUrl("https://vimeo.com/123")!, {
      fetch: (url) => (url.includes("oembed") ? answer({ title: "Clip", thumbnail_url: "https://i.vimeocdn.com/video/1_1280.jpg" }, "application/json") : answer(null)),
    });
    expect(got.title).toBe("Clip");
    expect(got.poster).toBeTruthy();
  });

  it("answers nothing, and never throws, when offline, blocked, or for a file", async () => {
    const offline: FetchLike = () => Promise.reject(new TypeError("Failed to fetch"));
    expect(await fetchVideoPoster(parseVideoUrl(`https://youtu.be/${ID}`)!, { fetch: offline })).toEqual({});
    expect(await fetchVideoPoster(parseVideoUrl("https://vimeo.com/123")!, { fetch: offline })).toEqual({});
    expect(await fetchVideoPoster(parseVideoUrl("https://example.com/a.mp4")!, { fetch: () => answer(null) })).toEqual({});
    const html = await fetchVideoPoster(parseVideoUrl(`https://youtu.be/${ID}`)!, { fetch: () => answer(null, "text/html") });
    expect(html.poster).toBeUndefined();
  });
});

function deckWithVideo(): { deck: Deck; session: DeckSession; owner: string; el: VideoElement } {
  const session = new DeckSession(createDeck({ title: "Videos" }));
  const owner = session.deck.slides[0]!.id;
  const el = session.addVideo(owner, `https://youtu.be/${ID}?t=20`);
  return { deck: session.deck, session, owner, el };
}

describe("video elements", () => {
  it("adds a centred 16:9 video from a link", () => {
    const { session, owner, el } = deckWithVideo();
    expect(el).toMatchObject({ type: "video", provider: "youtube", url: `https://www.youtube.com/watch?v=${ID}`, start: 20 });
    expect(el.w! / el.h!).toBeCloseTo(16 / 9, 3);
    const { width, height } = session.deck.size;
    expect(el.x! + el.w! / 2).toBeCloseTo(width / 2, 3);
    expect(el.y! + el.h! / 2).toBeCloseTo(height / 2, 3);
    expect(session.deck.slides[0]!.elements.at(-1)).toMatchObject({ id: el.id });
    expect(owner).toBe(session.deck.slides[0]!.id);
  });

  it("refuses a link that isn't a video", () => {
    const { session, owner } = deckWithVideo();
    expect(() => session.addVideo(owner, "javascript:alert(1)")).toThrow(/not a link to a YouTube or Vimeo video/);
    expect(() => session.addVideo(owner, "https://example.com/page")).toThrow();
    expect(() => session.addVideo(owner, `https://youtu.be/${ID}`, {}, {}, { providers: ["vimeo"] })).toThrow();
  });

  it("keeps a poster only when it is a picture address", () => {
    const { session, owner } = deckWithVideo();
    const good = session.addVideo(owner, "https://vimeo.com/42", {}, { poster: "data:image/png;base64,AAAA" });
    expect(good.poster).toBe("data:image/png;base64,AAAA");
    const bad = session.addVideo(owner, "https://vimeo.com/43", {}, { poster: "javascript:alert(1)" });
    expect(bad.poster).toBeUndefined();
  });

  it("undoes, redoes, moves, resizes, copies and pastes like any element", () => {
    const { session, owner, el } = deckWithVideo();
    const count = () => session.deck.slides[0]!.elements.length;
    const before = count();
    session.moveBy(owner, [el.id], 10, 20);
    session.setFrames(owner, { [el.id]: { w: 320, h: 180 } });
    const moved = session.element(owner, el.id) as VideoElement;
    expect(moved).toMatchObject({ w: 320, h: 180 });
    session.undo();
    session.undo();
    expect(session.element(owner, el.id)).toMatchObject({ x: el.x, w: el.w });
    session.redo();
    session.redo();
    expect(session.element(owner, el.id)).toMatchObject({ w: 320 });

    const clip = session.copyElements(owner, [el.id]);
    const pasted = session.pasteElements(owner, clip);
    expect(count()).toBe(before + 1);
    const copy = session.element(owner, pasted[0]!) as VideoElement;
    expect(copy).toMatchObject({ type: "video", url: el.url, provider: "youtube" });
    expect(copy.id).not.toBe(el.id);
    session.undo();
    expect(count()).toBe(before);
    session.undo(); // frames
    session.undo(); // moveBy
    session.undo(); // add
    expect(count()).toBe(before - 1);
  });

  it("changes the link of a video with the same checks", () => {
    const { session, owner, el } = deckWithVideo();
    session.updateVideo(owner, el.id, { url: "https://vimeo.com/99" });
    expect(session.element(owner, el.id)).toMatchObject({ provider: "vimeo", url: "https://vimeo.com/99" });
    expect(() => session.updateVideo(owner, el.id, { url: "javascript:x" })).toThrow();
    session.updateVideo(owner, el.id, { poster: "data:image/png;base64,AAAA", start: 5 });
    expect(session.element(owner, el.id)).toMatchObject({ poster: "data:image/png;base64,AAAA", start: 5 });
  });

  it("is drawn from the scene as a video with a poster", () => {
    const { session, owner, el } = deckWithVideo();
    const scene = session.scene(owner);
    const r = scene.elements.find((e) => e.id === el.id)!;
    expect(r.kind).toBe("video");
    expect(r.video?.url).toBe(el.url);
    expect(r.src).toBe(placeholderPoster());
    session.updateVideo(owner, el.id, { poster: "https://i.ytimg.com/vi/x/mq.jpg" });
    expect(resolveSlide(session.deck, session.deck.slides[0]!).elements.find((e) => e.id === el.id)!.src).toBe("https://i.ytimg.com/vi/x/mq.jpg");
  });

  it("reaches a collaborator as plain ops and a deck that still validates", () => {
    const { session, deck } = deckWithVideo();
    expect(() => validateDeck(deck)).not.toThrow();
    const again = parseDeck(serializeDeck(session.deck));
    expect(again.slides[0]!.elements.some((e) => e.type === "video")).toBe(true);
    // the reducer takes a video element like any other
    const slide = deck.slides[0]!;
    const el = slide.elements.at(-1)!;
    const next = deckReducer.apply(deck, { type: "set_elements", owner: slide.id, elements: [el] });
    expect(next.state.slides[0]!.elements).toHaveLength(1);
  });

  it("refuses a loaded deck with a bad link or poster", () => {
    const { session } = deckWithVideo();
    const text = serializeDeck(session.deck);
    for (const [from, to] of [
      [`https://www.youtube.com/watch?v=${ID}`, "javascript:alert(1)"],
      [`https://www.youtube.com/watch?v=${ID}`, "https://evil.example/embed/x"],
      ['"provider":"youtube"', '"provider":"flash"'],
    ] as const) expect(() => parseDeck(text.replace(from, to)), to).toThrow();
    const poster = text.replace('"url"', '"poster":"javascript:alert(1)","url"');
    expect(() => parseDeck(poster)).toThrow(/poster/);
  });
});

// ---- PowerPoint -----------------------------------------------------------------------------------------------------

const EMU = 12700;
/** An online video as PowerPoint writes it: a picture with `a:videoFile` linked to an embed address, and its poster. */
const onlineVideo = (id: number, rid: string, poster: string, extra = "") =>
  `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Clip ${id}" title="Sample title ${id}"><a:hlinkClick r:id="" action="ppaction://media"/></p:cNvPr><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr><a:videoFile r:link="${rid}"${extra}/></p:nvPr></p:nvPicPr><p:blipFill><a:blip r:embed="${poster}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(100 * EMU, 50 * EMU, 400 * EMU, 225 * EMU)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;

const mediaCall = (spid: number) =>
  `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst><p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="5" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="6" dur="1" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:seq><p:video><p:cMediaNode vol="80000"><p:cTn id="7" fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cMediaNode></p:video><p:seq concurrent="1" nextAc="seek"><p:cTn id="8" restart="whenNotActive" fill="hold" evtFilter="cancelBubble" nodeType="interactiveSeq"><p:stCondLst><p:cond evt="onClick" delay="0"><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cond></p:stCondLst><p:endSync evt="end" delay="0"><p:rtn val="all"/></p:endSync><p:childTnLst><p:par><p:cTn id="9" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="10" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="11" presetID="2" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:cmd type="call" cmd="togglePause"><p:cBhvr><p:cTn id="12" dur="1" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn><p:nextCondLst><p:cond evt="onClick" delay="0"><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;

const REL = (id: string, type: string, target: string, external = false) => ({ id, type, target, ...(external ? { external: true } : {}) });
const VIDEO_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/video";

function fileWith(shapes: string[], rels: ReturnType<typeof REL>[], tail = ""): Uint8Array {
  return simpleDeck([shapes.join("")], { slideRels: [rels], parts: { "ppt/media/poster.png": PNG_1X1 }, slideTail: tail });
}

describe("PowerPoint import of online and linked video", () => {
  const rels = [REL("rId5", "image", "../media/poster.png"), REL("rId6", VIDEO_REL, `https://www.youtube.com/embed/${ID}?feature=oembed&list=PLxxxx`, true), REL("rId7", VIDEO_REL, "https://player.vimeo.com/video/777?h=abcdef0123", true)];

  it("reads a YouTube and a Vimeo video as playing video elements with their posters", () => {
    const { deck, warnings } = fromPptx(fileWith([onlineVideo(2, "rId6", "rId5"), onlineVideo(3, "rId7", "rId5")], rels, mediaCall(2)));
    // PowerPoint's play and pause commands for the video are the video, not lost animations
    expect(warnings).toEqual([]);
    const [a, b] = deck.slides[0]!.elements as VideoElement[];
    expect(a).toMatchObject({ type: "video", provider: "youtube", url: `https://www.youtube.com/watch?v=${ID}`, x: 100, y: 50, w: 400, h: 225, name: "Clip 2", alt: "Sample title 2" });
    expect(a!.poster?.startsWith("data:image/png;base64,")).toBe(true);
    expect(b).toMatchObject({ provider: "vimeo", url: "https://vimeo.com/777/abcdef0123" });
    expect(() => validateDeck(deck)).not.toThrow();
    // the click-to-play timing does not turn into an animation
    expect(deck.slides[0]!.animations ?? []).toEqual([]);
  });

  it("reads a video file linked on the web, from a p14:media link too", () => {
    const ext = `<p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:link="rId8"/></p:ext></p:extLst>`;
    const shape = onlineVideo(2, "rId6", "rId5").replace("</a:videoFile>", "").replace(/<a:videoFile r:link="rId6"\/>/, `<a:videoFile r:link="rId6" contentType="video/mp4"/>${ext}`);
    const r = [REL("rId5", "image", "../media/poster.png"), REL("rId6", VIDEO_REL, "https://example.com/files/clip.mp4", true), REL("rId8", "http://schemas.microsoft.com/office/2007/relationships/media", "https://example.com/files/clip.mp4", true)];
    const { deck } = fromPptx(fileWith([shape], r));
    expect(deck.slides[0]!.elements[0]).toMatchObject({ type: "video", provider: "file", url: "https://example.com/files/clip.mp4" });
  });

  it("keeps the still picture, with a link and a warning, for a video from a site it can't play", () => {
    const r = [REL("rId5", "image", "../media/poster.png"), REL("rId6", VIDEO_REL, "https://video.example.org/embed/abc", true)];
    const { deck, warnings } = fromPptx(fileWith([onlineVideo(2, "rId6", "rId5")], r));
    expect(deck.slides[0]!.elements[0]).toMatchObject({ type: "image", link: "https://video.example.org/embed/abc" });
    expect(warnings.join("\n")).toMatch(/video from video\.example\.org can't be played/);
  });

  it("never turns an unsafe address into a video", () => {
    for (const target of ["javascript:alert(1)", "file:///C:/clip.mp4", "https://www.youtube.com.evil.example/embed/" + ID]) {
      const r = [REL("rId5", "image", "../media/poster.png"), REL("rId6", VIDEO_REL, target, true)];
      const { deck } = fromPptx(fileWith([onlineVideo(2, "rId6", "rId5")], r));
      const el = deck.slides[0]!.elements[0]!;
      expect(el.type, target).toBe("image");
      expect((el as { link?: string }).link?.startsWith("javascript:") ?? false).toBe(false);
    }
  });

  it("keeps the picture of a video stored in the file, and says it wasn't imported", () => {
    const r = [REL("rId5", "image", "../media/poster.png"), REL("rId6", VIDEO_REL, "../media/movie.mp4")];
    const { deck, warnings } = fromPptx(simpleDeck([onlineVideo(2, "rId6", "rId5")], { slideRels: [r], parts: { "ppt/media/poster.png": PNG_1X1, "ppt/media/movie.mp4": new Uint8Array([0, 0, 0, 24]) } }));
    expect(deck.slides[0]!.elements[0]!.type).toBe("image");
    expect(warnings.join("\n")).toMatch(/video stored in the file/);
  });
});

describe("PowerPoint export of video", () => {
  function exported(): { files: Record<string, string>; deck: Deck } {
    const s = new DeckSession(createDeck({ title: "Out" }));
    const owner = s.deck.slides[0]!.id;
    s.addVideo(owner, `https://youtu.be/${ID}?t=7`, {}, { poster: `data:image/png;base64,${btoa(String.fromCharCode(...PNG_1X1))}`, alt: "A clip" });
    s.addVideo(owner, "https://vimeo.com/55/abcdef0123", { x: 10, y: 10, w: 160, h: 90 });
    s.addVideo(owner, "https://example.com/a/clip.webm", { x: 10, y: 120, w: 160, h: 90 });
    const bytes = toPptx(s.deck);
    const raw = unzipSync(bytes);
    const files: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) if (/\.(xml|rels)$/.test(k)) files[k] = strFromU8(v);
    return { files, deck: s.deck };
  }

  it("writes online videos the way PowerPoint reads them: a poster picture, an external video link and a click to play", () => {
    const { files } = exported();
    const slide = Object.entries(files).find(([k]) => /ppt\/slides\/slide1\.xml$/.test(k))![1];
    const rels = files["ppt/slides/_rels/slide1.xml.rels"]!;
    expect(slide.match(/<a:videoFile /g)).toHaveLength(3);
    expect(slide).toContain('action="ppaction://media"');
    expect(rels).toContain(`Target="https://www.youtube.com/embed/${ID}?feature=oembed&amp;start=7" TargetMode="External"`);
    expect(rels).toContain('Target="https://player.vimeo.com/video/55?h=abcdef0123" TargetMode="External"');
    expect(rels).toContain('Target="https://example.com/a/clip.webm" TargetMode="External"');
    expect(rels).toMatch(/relationships\/video"/);
    expect(slide).toContain('contentType="video/webm"');
    expect(slide).toContain("<p14:media ");
    expect(slide.match(/presetClass="mediacall"/g)!.length).toBeGreaterThanOrEqual(3);
    expect(slide.match(/<p:video>/g)).toHaveLength(3);
    // each video has a poster picture embedded: the one it had, and the placeholder for the others
    expect((rels.match(/relationships\/image"/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it("reads back what it wrote", () => {
    const { deck } = exported();
    const back = fromPptx(toPptx(deck));
    expect(back.warnings.filter((w) => /video/.test(w))).toEqual([]);
    const videos = back.deck.slides[0]!.elements.filter((e): e is VideoElement => e.type === "video");
    expect(videos.map((v) => v.provider)).toEqual(["youtube", "vimeo", "file"]);
    expect(videos[0]).toMatchObject({ url: `https://www.youtube.com/watch?v=${ID}`, start: 7, alt: "A clip" });
    expect(videos[1]).toMatchObject({ url: "https://vimeo.com/55/abcdef0123" });
    expect(videos[2]).toMatchObject({ url: "https://example.com/a/clip.webm" });
    expect(videos.every((v) => v.poster?.startsWith("data:image/"))).toBe(true);
  });
});

describe("PDF export of video", () => {
  it("draws the poster with a play button and links to the video instead of breaking", () => {
    const { deck } = deckWithVideo();
    const result = toPdf(deck, { compress: false });
    const text = new TextDecoder("latin1").decode(result.bytes);
    expect(text).toContain(`https://www.youtube.com/watch?v=${ID}`);
    expect(text).toMatch(/\/Subtype \/Link/);
    expect(result.warnings.filter((w) => /video|picture/i.test(w))).toEqual([]);
  });
});
