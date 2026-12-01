# Video reference UI study

Reference: [developedbyed — “Duolingo, Brilliant, Skillshare...I'm coming for all of you”](https://www.youtube.com/watch?v=f7LwMTOHblo&t=7s).

## Extraction and evidence

Retrieved the 1920 × 1080 video (13:52, 30000/1001 fps). Extracted and indexed **all 24,935 frames**, from 00:00.000 through 13:51.964. The complete image sequence is 960 × 540 to keep the local study manageable; the original 1080p video and selected full-resolution detail captures are also retained.

Local artifacts are under `output/reference-video/` and intentionally excluded from Git:

- `f7LwMTOHblo.mp4` — 1080p video-only source used for the visual study.
- `frames/frame-000001.jpg` through `frame-024935.jpg` — every decoded frame, in order.
- `frame-index.json` — frame index, exact rational frame rate, timestamps and image paths.
- `index.html` — frame browser with slider, previous/next buttons, arrow-key stepping and Shift + arrow for 30-frame jumps.
- `keyframes/` and `overview-1.jpg` through `overview-5.jpg` — 56 timestamp-correct captures at 15-second intervals, assembled into contact sheets.
- `detail/` — full-resolution captures at 00:07, 01:15, 01:55, 04:25, 07:15, 07:35, 08:10, 10:45, 11:00 and 12:55.
- `before-reference-redesign.tar.gz` — snapshot of the local lesson implementation before this UI pass. The original pre-implementation app backup remains separate in `.previous-app/`.

Visual analysis used the contact sheets across the whole video and inspected the home, music, sorting, geometry, physics, language and knowledge-tree states in detail. Extracting every frame does not mean every frame was independently visually reviewed.

## Observed design and implementation

| Reference state | Observation | Implemented treatment |
| --- | --- | --- |
| 00:07 home | Dark charcoal canvas; small chalk-like drawing; centered two-line serif question; restrained suggestion chips | Matching composition and proportions, original native SVG illustration, Georgia display heading |
| 00:07 composer | Rounded, thin multicolor outline; soft glow on focus; compact submit button; tutor mode underneath | Responsive single-row composer with focus treatment and narration setting |
| 01:55 music | Compact lesson toolbar; mint actions; dark piano; blue selected keys; colored tracks | Same toolbar hierarchy and dark palette, transposed interactive piano, blue key highlights and distinct sequencer track colors |
| 05:45–06:30 geometry | Fine diagram lines and subdued translucent areas on a dark canvas | Theme-aware translucent geometry colors and readable labels |
| 07:35–08:30 algorithms | Wide chart; yellow compared bars, gray unsorted bars and green sorted bars; counters beneath; code available on demand | Matching bar states, subtle gradients and comparison glow, counter strip, working Python disclosure |
| All lesson states | Narrow tutor transcript at left; wide interactive canvas at right; follow-up composer below the canvas | Approximate 25:75 desktop split, independent scrolling, active transcript and fixed follow-up composer |
| 10:45 knowledge tree | Organic branching tree, muted leaves, colored subject branches, selectable course card | Native SVG botanical tree with seven selectable branches and a working “Teach me live” action |
| 11:00–12:00 physics | Subtle axes, mint trajectory, dim comparison path and compact parameter controls | Updated scene palette and unified control surfaces |
| 12:55–13:30 vocabulary | Serif word headings, dark practice surfaces and quiet outlined matching controls | Matching typographic hierarchy and low-contrast surfaces, retaining functioning pronunciation and matching |

The presenter's webcam overlay is part of the recording, not the app. It is not reproduced. The precise fonts in the source could not be established from pixels; Georgia and the existing sans-serif stack reproduce the visible contrast without adding an unverified dependency. The tree shows available and selected subjects, not fabricated student mastery percentages.

## Active visual tokens

```yaml
background: '#15191a'
surface: '#191e20'
raised: '#202628'
canvas: '#101517'
border: '#2a3032'
text: '#e7e9e7'
muted: '#8b9293'
primary: '#61e4be'
primaryText: '#153e33'
comparison: '#f5d47c'
sorted: '#4d9e88'
unsorted: '#555c60'
```

Header: 49 px on desktop. Navigation: drawer, closed by default. Display heading: Georgia, 54 px at the tested 1440 px desktop width. Home prompt: maximum 660 px wide. Lesson title: 14 px sans serif. Lesson action: compact rounded mint button. Follow-up prompt: maximum 760 px, anchored below the canvas. At narrow widths, the scene precedes the tutor transcript and the follow-up prompt spans the viewport with side margins.

Theme values live in `src/learning/lessons/lessons.css`; engine rendering styles live in `scenes.css`. Light mode, visible focus, reduced motion, drawer dismissal, keyboard search, loading/errors, live controls and the existing backend contracts remain supported.

## Verification

- Production Vite build and isolated strict TypeScript check pass.
- The existing 16 lesson tests pass.
- `scripts/check-visual-lessons-browser.mjs` verifies all seven engines, playback, real pointer seeking and 390 px width without horizontal overflow or JavaScript exceptions.
- `scripts/check-visual-reference-browser.mjs` verifies the theme controls, drawer and Escape, knowledge-tree navigation, lesson Continue, prompt focus, Python disclosure, seeking, mobile lesson and mobile home.
- Browser screenshots are saved in `output/visual-lessons/`, including `home-desktop.png`, `home-mobile.png`, `curriculum-desktop.png`, and `reference-lesson-desktop.png`.

This pass changes the local UI. It does not deploy or alter the hosted lesson database or worker configuration.
