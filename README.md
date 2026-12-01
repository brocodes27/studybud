# elevenfolks

All standalone text and image AI features use Meta Model API with
`muse-ember-1.0`: chat, study tasks and plans, flashcards, tutoring,
notes, syllabus/image extraction, grading, agent tool calls, streaming workspace
replies, and video script/animation-code generation.

The agent dashboard uses Meta Muse Voice Transcribe for speech recognition and
ElevenLabs for hosted speech output. Spoken messages use the same saved agent conversation,
tool execution, and independent-check restrictions as typed messages. Embeddings
and other existing specialist features retain their own providers.

## Configuration

Set `MUSE_API_KEY` (or retain the existing `MODEL_API_KEY` alias) in your Supabase project's Edge Function secrets, then
redeploy the changed functions. The shared client is
`supabase/functions/_shared/meta.ts`; functions must be redeployed to receive it.
Keep `GEMINI_API_KEY` for other existing specialist services.

### Dashboard voice

The dashboard and visual lessons use ElevenLabs TTS (`eleven_turbo_v2_5`,
24 kHz WAV) and Meta Muse Voice Transcribe for STT.

For the deployed visual lessons and voice endpoint, apply the Vault migration
and run `node scripts/configure-visual-runtime.mjs` using the ignored local `.env`.
It stores `ELEVENLABS_API_KEY`, `MUSE_API_KEY`, the optional `ELEVENLABS_VOICE_ID`,
and the worker secret in service-only Vault entries without printing values.
Redeploy the functions after provider code changes; Vault credential updates
apply at the next request. The default voice is configured in the shared speech module.
Never put these provider keys in `VITE_` variables.

Narration is cached by user, provider, model, voice, format and text. Hosted
speech uses bounded requests of at most 2,000 Unicode characters, preserving
complete replies through word-aware splitting. Lessons retain measured WAV
durations for synchronized seeking. Quota or provider failures keep readable
captions and do not fall back to another speech provider. The existing lesson
speech ledger remains an application spending/rate cap, not an ElevenLabs plan limit.

Check configuration without exposing keys or making paid requests:

```sh
node scripts/check-ai-providers.mjs
```

Add `--live` for one short Muse request and one short ElevenLabs narration sample.
For local Edge Functions, pass the ignored environment file with `--env-file`.

Voice captures mono 16 kHz WAV utterances and sends them after about 900 ms of
silence (or at 25 seconds). It pauses capture while the agent works and speaks
to avoid echo. Mute discards a partial recording; ending voice cancels in-flight
requests and stops microphone capture and playback. Transcripts are saved through
the normal agent message flow, including independent-check restrictions.
Recordings go to Meta for transcription; reply text goes to ElevenLabs for speech.
Both require an internet connection. Raw recordings are not stored in the workspace.

Provider contracts: [Meta speech-to-text](https://dev.meta.ai/docs/speech-to-text),
[ElevenLabs TTS](https://elevenlabs.io/docs/api-reference/text-to-speech/convert), and
[ElevenLabs models](https://elevenlabs.io/docs/overview/models).

For local Edge Functions, put the key in an ignored environment file passed to
`supabase functions serve --env-file`. For video generation and the JEE syllabus
script, set `MODEL_API_KEY` in the server environment or the ignored root `.env` file. Never use a `VITE_` variable
for this key or include it in browser code.

The contributor tier permits Meta to train on submitted prompts and responses,
including study excerpts and images. See the
[Meta model documentation](https://dev.meta.ai/docs/models).

## Checks

- `npm run test:learning`
- `python3 -m unittest discover -s manim_engine -p 'test_meta_client.py'`

The provider tests mock network requests. Live checks require the corresponding server-side Muse and ElevenLabs keys.

## Visual lessons release

Live at [curveapp.tech](https://www.curveapp.tech). Ask a question or open a topic from the knowledge tree. Muse builds a lesson using a subject simulator or a custom interactive studio, and ElevenLabs narrates each chapter. Follow-ups create saved revisions. The player supports chapter navigation, captions and a focused lecture view. Attach a searchable PDF with the paperclip to hear the selected pages in their original wording while viewing the original page. A focus prompt selects relevant passages from the same source. See [release and restore notes](docs/visual-lesson-release.md) for the private snapshot, deployment, verification, coverage and outstanding device/load acceptance.

The main app opens directly into chat for both signed-in and signed-out visitors. Conversations live at `/c/:id`, with searchable sidebar history, Enter-to-send, draft recovery after sign-in, and an optional canvas panel. Semester setup is no longer required to enter chat; hosted generation retains the existing account-access policy.
