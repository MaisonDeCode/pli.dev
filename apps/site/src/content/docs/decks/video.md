---
title: Video
description: Adding YouTube, Vimeo and video-file links to slides, how they play in the editor and the slideshow, how they are read from and written to PowerPoint, and how to control or turn them off.
---

A video is an element of a slide, like a picture or a chart. It is a link, a picture to show before it plays (the poster), a size and a position. The video itself is never stored in the deck, so a deck with ten videos is as small as one without. Because it is an ordinary element, it moves, resizes, copies, pastes, undoes and is shared in live editing like anything else.

## Adding one

In the editor, choose Insert > Video > From a link…, paste the address and press Add. These links work:

| Link | Examples |
|---|---|
| YouTube | `youtube.com/watch?v=…`, `youtu.be/…`, `youtube.com/embed/…`, `/shorts/…`, `/live/…`, and `youtube-nocookie.com` |
| Vimeo | `vimeo.com/123456`, `vimeo.com/channels/staffpicks/123456`, `player.vimeo.com/video/123456`, and private links with a hash (`vimeo.com/123456/abcdef0123`) |
| A video file | An address that ends in `.mp4`, `.m4v`, `.webm`, `.ogv` or `.mov`. It can be `https:` or `http:` |

A start time in the link (`?t=90`, `?t=1m30s`, `&start=90` or `#t=90`) is kept. The dialog also has a Start at box. A link that is not one of these is refused with a message that says why, and nothing is added. That covers other sites, YouTube channels and playlists, addresses with a user name in them, and anything that is not `http:` or `https:` (a `javascript:` address, for one).

The video appears centred on the slide in 16:9, selected. The editor asks YouTube or Vimeo for the poster and the title when you add it (no key is needed), keeps the poster inside the deck as a small picture, and uses the title as the alt text. If that fails because you are offline or the page's security policy forbids the request, the video gets a plain dark poster with a play triangle and still works. Format options has a Video section with the link, so you can change it later; right-click the video and choose Video link… for the same dialog.

With an `upload` function in the `video` prop, Insert > Video also offers Upload from computer…. The editor hands your function the file, and you return the address it will play from. That address goes through the same checks as a pasted link, so it has to end in a video extension.

## Playing

In the editor the slide shows the poster with a play button. Click the video to select it, then click again (or double-click, or click the play button) and it plays on the slide: YouTube and Vimeo in an embedded player, a file in a `<video>` with its own controls. Click anywhere else, press the × on the player or change slide and it stops. Nothing is loaded from YouTube or Vimeo until someone plays a video, so opening a deck does not call out to them.

In the slideshow, click the play button and the video plays without moving to the next slide. Moving on, in either direction, stops it. A read-only editor plays videos too.

Embedded players run in a sandboxed `iframe` that is allowed to run scripts and go full screen, and nothing else: no form submission and no navigating the page away. The address in the `iframe` is built by Pli from the video's id, never taken from the stored link as it was typed.

## Turning it off or doing it your way

`PliDeck` takes a `video` prop:

```tsx
<PliDeck session={session} video={{ providers: ["youtube", "file"], upload, poster }} />
<PliDeck session={session} video={false} />
```

| Option | |
|---|---|
| `video={false}` | No Insert > Video and no playing. A video that is already in a deck shows its poster and an "Open video" link to the original, which opens in a new tab |
| `providers` | The kinds of link allowed: any of `"youtube"`, `"vimeo"` and `"file"`. Adding or changing a link of another kind is refused, and videos of that kind already in the deck show a poster with a link |
| `upload(file)` | Turns a chosen file into the address it plays from, and adds the Upload from computer… item |
| `poster` | `false` asks nobody for a poster (a plain placeholder is used), or `(video) => Promise<{ poster?, title? }>` gets it your way, say through your own server when the page can't reach YouTube. `poster` is a `data:` address |
| `renderPlayer(props)` | Your own player. You get the `video` element, the `playerUrl` to load, `mode` (`"embed"` or `"file"`), the `poster`, a `label` and `onStop`. Return `null` to use the built-in player for that video |

`renderPlayer` is only called for links that passed the checks. If you draw `SlideView` or `PresentMode` yourself, wrap them in `VideoOptionsProvider` with the same options.

### Content-Security-Policy

If your page sets a Content-Security-Policy, allow the players and the posters:

```text
frame-src   https://www.youtube.com https://player.vimeo.com
img-src     https://i.ytimg.com https://i.vimeocdn.com data:
connect-src https://i.ytimg.com https://www.youtube.com https://vimeo.com https://i.vimeocdn.com
media-src   https:
```

The first three are for YouTube and Vimeo; `connect-src` is only for finding the poster and title when a video is added (leave it out and the poster is the plain placeholder, or use the `poster` option). `media-src` is only for video files, and should list the places your files are on.

`VIDEO_HOSTS` and `videoCspHosts(providers)` list these hosts for the kinds you allow. When a policy blocks a player, the editor says so on the slide ("This page's security policy (Content-Security-Policy) blocks videos from www.youtube.com…") and offers a Watch on YouTube link, instead of showing an empty box. A video file that can't be loaded says that it couldn't be played, with an Open the file link.

## In the engine

```ts
import { DeckSession, parseVideoUrl, videoPlayerUrl, fetchVideoPoster } from "@pli.dev/decks";

const video = session.addVideo(slideId, "https://youtu.be/dQw4w9WgXcQ?t=42");
// { type: "video", provider: "youtube", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", start: 42, … }

const parsed = parseVideoUrl("https://vimeo.com/123456");      // { provider, id, url, start? }, or null
const poster = await fetchVideoPoster(parsed!);                  // { poster?, title? }; never throws
session.updateVideo(slideId, video.id, { poster: poster.poster, alt: poster.title });
videoPlayerUrl(video, { autoplay: true });                       // the embed address to load, or null
```

| | |
|---|---|
| `addVideo(owner, link, box?, props?, options?)` | Adds a video. Throws a `PliError` (`invalid_operation`) for a link that isn't playable. 16:9 and centred unless `box` says otherwise |
| `updateVideo(owner, id, change, options?)` | Changes the link, poster, start time or any other field, as one undo step. A new link is checked and rewritten like `addVideo`'s |
| `parseVideoUrl(link, { providers? })` | Recognises a link and returns it in its plain form (YouTube becomes `https://www.youtube.com/watch?v=ID`, Vimeo `https://vimeo.com/ID`), or `null` |
| `videoLinkProblem(link, { providers? })` | A sentence that says why a link is refused, or `undefined` when it is fine |
| `videoPlayerUrl(video, { autoplay? })` | What a player loads. `null` for a stored link that fails the checks |
| `fetchVideoPoster(parsed, { fetch?, timeoutMs? })` | The poster (as a `data:` address, at most 2 MB) and title. Never throws; gives `{}` when it can't |
| `placeholderPoster()` | The plain poster used when there is none |

The link is checked when it is added or changed, when a deck is opened (`parseDeck` and `validateDeck` reject a deck whose video link or poster fails), and when a PowerPoint file is imported. If a deck that is already in memory somehow holds a link that fails, no player is built for it: the slide shows the poster and an Open link.

What a link must satisfy: `https:` (or `http:` for a direct file), no user name or password, no spaces, quotes or angle brackets, at most 2,000 characters, and a host that is exactly YouTube's, Vimeo's or the file's own (`youtube.com.example.net` is not YouTube). A poster must be a `data:image/` picture or an `https:` address.

## PowerPoint, PDF and the web page

## PowerPoint and PDF

**PPTX export** writes a video the way PowerPoint writes an online video: a picture (the poster) that has a video link to YouTube's or Vimeo's embed address, with the click-to-play action PowerPoint adds. A video file is written as a linked video, with the media extension and the same click action. Position, size, rotation, alt text, outline and shadow come along. If the video has no stored poster, the plain dark placeholder is written, since PowerPoint needs a picture. **PPTX import** reads those back, so online and linked videos from PowerPoint come in as playing videos, with the poster as it was in the file. A link to a site Pli can't play is kept as the picture with a link, with a warning. A video that is stored inside the PowerPoint file (or on the author's computer) is not imported: the still picture is kept, with a warning. See [Files](/decks/files/).

**PDF export** and thumbnails draw the poster with a play button on it, and in the PDF the picture is a link to the video.

## What is not covered

- Playlist links, and videos a provider won't let anyone embed (private ones, or ones the owner has turned embedding off for). The provider shows its own message inside the player; Pli can't tell.
- Videos stored in the deck. Keep them in your own storage and give the editor `upload`.
- Captions, chapters, loops and mute-at-start. The player's own controls do what they do.

See the [roadmap](/decks/roadmap/) for what has not yet been tried in real browsers, phones and PowerPoint.
