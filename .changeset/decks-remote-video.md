---
"@pli.dev/decks": minor
"@pli.dev/decks-react": minor
---

Add video to Pli.Decks. **Insert > Video > From a link…** adds a YouTube video (watch, share, embed, shorts and live links), a Vimeo video (including private links with a hash) or a link to a `.mp4`, `.webm`, `.ogv`, `.m4v` or `.mov` file. The video is an element with its link, a poster (YouTube's or Vimeo's thumbnail, found without a key; a plain placeholder if it can't be had), a size and a position, so it moves, resizes, copies, pastes, undoes and live-edits like any other element. Click it on the slide, or press its play button in the slideshow, and it plays where it is, in a sandboxed embedded player (YouTube, Vimeo) or a `<video>` with controls (files); it stops when the slide changes. Nothing is loaded from a provider until someone plays a video.

`PliDeck` gets a `video` prop: `false` turns it off, and `{ providers, upload, poster, renderPlayer }` limits the kinds of link, adds Upload from computer…, finds posters your way, or plays with your own player. When a page's Content-Security-Policy blocks the player, the slide says so and links to the video instead of staying empty; `VIDEO_HOSTS` and `videoCspHosts()` list the hosts to allow.

The engine gets `DeckSession.addVideo` and `updateVideo`, `parseVideoUrl`, `videoLinkProblem`, `videoPlayerUrl`, `fetchVideoPoster` and `placeholderPoster`. Only `https:` links (`http:` for a direct file) from the real YouTube and Vimeo hosts are ever played, and every link is checked when it is added, when a deck is opened and when a PowerPoint file is read.

PPTX files: online and linked videos are read as videos (the poster comes from the file), and videos are written the way PowerPoint writes an online video, with the poster, the link and the click-to-play action. A video stored inside a PowerPoint file keeps its picture, with a warning. PDF files draw the poster with a play button, as a link to the video.
