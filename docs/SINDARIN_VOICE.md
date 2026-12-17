# Sindarin voice lines

## Status

Final and owner-accepted ("Sindarin - Good"). 31 files cover all 22 texts. They are bound in the pack by
`tools/install_sindarin_voice.py` (`--check` verifies: 31 voice files, 11 pools) and played by script; bindings, hooks and
cooldowns: [`SINDARIN_VOICE_EVENTS.md`](SINDARIN_VOICE_EVENTS.md). Language provenance (what is attested Sindarin and what is
modern): [`SINDARIN_VOICE_PHRASES.md`](SINDARIN_VOICE_PHRASES.md).

The owner heard the voices in game once: they were too quiet, so the levels were raised (post-processing step 6). **The raised
levels and the in-game checks SV1-SV9 are not yet confirmed** (list in the events doc).

Files are in `tools/audio/sindarin_voice/final/`:
- `.wav` = the exact audio the owner approved (24 kHz mono PCM16); `.ogg` = its Vorbis encode for the pack.
- `lines.json` records per file: generator text, language, guide, seed, parameters, source take, edit, duration, SHA-256.
- Texts with 2-3 files are random variants of one sound event.

## Final set

| Sindarin | English | Pool(s) | Files | Delivery |
| --- | --- | --- | --- | --- |
| Mae govannen. | Well met. | opening_neutral | mae_govannen | gentle |
| Suilad. | Greetings. | opening_neutral | suilad (splice) | gentle |
| Tolo. | Come. | opening_neutral | tolo | gentle |
| Mae govannen, mellon. | Well met, friend. | opening_warm | mae_govannen_mellon | gentle |
| Suilad, mellon. | Greetings, friend. | opening_warm | suilad_mellon_1, _2 | gentle |
| Tolo, mellon. | Come, friend. | opening_warm | tolo_mellon | gentle |
| Ma! | Good! | trade_positive, completion | ma_1, ma_2 | gentle |
| Mae. | Excellent. | trade_positive, completion | mae_1, mae_2 | gentle |
| Lasto. | Listen. | explain | lasto_1, lasto_2 | gentle |
| Lasto beth lammen. | Listen to the word of my tongue. | explain | lasto_beth_lammen | gentle |
| Tolo a lasto. | Come and listen. | explain | tolo_a_lasto | gentle |
| Caro mae. | Do well. | task_taken | caro_mae (hand cut) | gentle |
| Dandolo. | Come back. | task_taken | dandolo_1, _2 | gentle |
| Mae garnen. | Well done. | completion | mae_garnen | gentle |
| Avon. | I will not. | refuse_speak | avon_1, avon_2 | firm |
| Avam. | We will not. | refuse_speak | avam | firm |
| Daro! | Halt! | combat_start | daro | shout |
| Baw! | Don't! | combat_start | baw | shout |
| Avo garo! | Don't do it! | combat_start | avo_garo | shout |
| Cuio mae. | Live well. | healing | cuio_mae_1, _2, _3 | gentle |
| Annon allen. | I thank you. | thanks | annon_allen_1, _2 | gentle |
| Annon allen, mellon. | I thank you, friend. | thanks_warm | annon_allen_mellon | gentle |

## Voice and settings

- One actor for every line (owner: one shared actor for all elves): the gentle reference `actor_reference.wav`. Use the file;
  regenerating it from its description does not reproduce the voice.
- Engine: Chatterbox multilingual `t3_mtl23ls_v2`, snapshot `5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18`, local, default PerTh
  watermark kept. `language_id="es"`: the input is a **Spanish respelling** of the Sindarin, not alternate Sindarin. Italian/IPA
  input to MOSS was rejected (unwanted words, wrong "govannen").
- Chatterbox takes a voice reference, not a style prompt: delivery comes from the reference and the parameters.
- Base settings: exaggeration 0.4, cfg_weight 0.3, temperature 0.65, repetition_penalty 2.0, min_p 0.05, top_p 1.0.

| Delivery | Guide | Changed settings | Used for |
| --- | --- | --- | --- |
| gentle | `actor_reference.wav` | none | all calm lines |
| firm | `actor_reference.wav` | exaggeration 0.7 | avon_1, avam |
| firm | `guides/command_ref_2.wav` | none | avon_2 |
| shout | `guides/shout_vg_1.wav` | exaggeration 1.0, cfg 0.5 | daro, baw |
| shout | `guides/shout_vg_2.wav` | exaggeration 1.0, cfg 0.5 | avo_garo |

- `command_ref_2.wav` is a MOSS-TTS clone of the actor with a firm-command direction (accepted for refusals).
- **Warden combat lines must be shouts** (owner). The gentle reference, MOSS-cloned "commanding"/"shouting" guides and
  exaggeration up to 0.8 all stayed too calm (a clone told to shout measured 152 Hz median pitch, the gentle guide 98 Hz). The
  accepted guides are MOSS-VoiceGenerator voices written from the actor's description plus "shouting" (318-338 Hz; the Sindarin
  takes carried it, 320-360 Hz). They are **not clones of the actor**; the owner accepted that.
- Generic lessons (tail-burst cut, runaways, voice design, API traps): workspace `docs/speech-pronunciation.md`.

## Post-processing (`tools/sindarin_voice_post.py`)

Chatterbox often ends a line with 0.3-0.7 s of silence and a separate noise or babble burst up to -0.5 dBFS, which plain
edge-silence trimming keeps. Steps, all owner-accepted:

1. Speech = any 10 ms frame within 40 dB of the loudest frame.
2. Cut at the first pause of at least 0.22 s after speech starts.
3. Drop trailing segments (after an 80 ms pause) that never come within 20 dB of the peak: quiet mumble.
4. 10 ms fade-in, 50 ms fade-out.
5. Level to -26 dBFS RMS, capped at -3 dBFS peak.
6. `louden` (owner: after in-game listening the thanks was "much more silent than the sound of fighting", voices in general
   quiet): -20 dBFS RMS, warden combat shouts -18, 5 ms limiter at -1 dBFS; peaky lines (lasto_1, lasto_2) end about 1 dB short.
   Game volumes stay: menu lines 0.7, healing 0.8, combat and thanks 1.0. Against a villager (idle -27, yes/no/haggle
   -24..-25, zombie -23 RMS, volume 1.0): menu lines about 2 dB above, thanks about 5 dB, shouts about 5 dB above a zombie's
   groan. Vanilla levels: `.claude/skills/bedrock-mobs/references/sounds.md`.

Limits:
- A real 0.4 s pause before the last word is cut with the tail (the last word is lost): use another seed.
- A quiet breath only about 17 dB below the words survives the cut: caro_mae needed a hand cut.
- `tighten_pauses` (shorten internal pauses) was tried twice; the owner preferred a retake both times.
- Short single words are the riskiest takes; some seeds drop sounds or add words. Judge every take by ear (a transcription
  tool is no acceptance test).

## Spanish respelling rules that held up

Owner-heard. These are this mod's data: each Sindarin text and its generator text are in `lines.json`.

- **Stress**: Spanish stresses the penult when a word ends in a vowel, -n or -s, else the last syllable. Mark the rest: `Ávam`,
  `Súilad`, `Dándolo`. Extra accents are harmless (`Tólo`, `Dáro`, `mélon`).
- **L**: write single `l` (`mélon`); Spanish `ll` is a Y sound. Keep doubled `nn`/`mm` (`govánnen`, `lámmen`).
- **V** comes out as b (no Spanish /v/): accepted.
- **`beth`** stays: the input `bez` was heard as "bez".
- **AE**: `Mai` works inside `Mai govánnen` and `Mai gárnen`. Standalone and after a verb write `Máe` (`Máe.`, `Caro máe.`,
  `Cúyo máe.`); `mai` there was heard as "mai".
- **UI/AU**: `Cúyo` (a real Spanish word) for Cuio; `Súilad` and `Súylad` sounded the same inside "Suilad, mellon"; `¡Bau!`.
- **Commas and marks**: no comma in `Mai govánnen mélon.` (the comma gave a long pause); exclamation marks for short calls and
  shouts: `¡Ma!`, `¡Dáro!`, `¡Ávo gáro!`.
- **Final D is weak in Spanish.** Standalone Suilad failed in every form tried (`Súilad.`, `Súylad.`, `¡Súilad!`, `Súilat.`,
  Italian `Sùilad.`, cfg 0.5 / temperature 0.5, `Súilade.` + trim). The final file is a splice: "Suila" from the suilad_mellon_1
  take plus the D release of a `Súilade.` take, cut 20 ms after the release (`release_onset`, `splice`; details in `lines.json`).
- Avon sometimes ends in M: seed choice.

## Generating more lines

1. Write `temp/<feature>/JOBS.json`: one entry per line (id, sindarin, english, pool, text = Spanish respelling, language `es`,
   guide `gentle`, `command2`, `shout_vg_1` or `shout_vg_2`, preset `gentle`, `firm` or `shout` or explicit params, seeds, a
   listen hint). Schema and example: the docstring of `tools/sindarin_voice.py`. Seeds: 6 for single words, 4 for phrases.
2. From the workspace root:
   `E:/AI/audio/venvs/chatterbox/Scripts/python.exe -B mods/lothlorien/tools/sindarin_voice.py temp/<feature>/JOBS.json temp/<feature>/`
   It writes raw and cut takes, `results.json` and `listen.html`. Check the GPU is free first (`nvidia-smi`): a running game or
   local LLM server stalls even a one-take job. Normally the model loads in about 20 s, a take takes about 3 s.
3. Check `results.json` durations: drop runaways (4-11 s of babble); flag takes where the cut dropped a lot (a lost last word).
4. Publish `listen.html` (from `tools/audio/sindarin_voice/audition_template.html`) as an artifact with the db capability; the
   owner marks each take keep / maybe / reject with a note. Read the `verdicts` collection with ArtifactData.
5. Export each keeper: the levelled cut WAV (byte-identical to the page audio) to `final/<file>.wav` plus a Vorbis
   `final/<file>.ogg`, and a `lines.json` entry with the existing fields (file, sindarin, english, pools, generator_text,
   language, guide, seed, params, source, edit, seconds, sha256, attestation). `sindarin_voice_post` rebuilds every plain-cut
   final exactly from its raw take, so raw takes are not kept.
6. Add the text to `SINDARIN_VOICE_PHRASES.md` with its T/E/N label and the file to its pool (`install_sindarin_voice.py`
   binds it; document it in `SINDARIN_VOICE_EVENTS.md`). Delete the scratch when the owner accepts.

## Preserved source files (`tools/audio/sindarin_voice/`)

- `actor_reference.wav`: the gentle reference. `reference_provenance.json`: how it was made (MOSS-TTS clone of the original actor
  with a gentle, melodic direction). `original_actor_reference.wav`, `original_actor_provenance.json`: the original
  MOSS-VoiceGenerator actor.
- `accepted_audition.wav`, `voice_setup.json`: the approved first audition ("Mae govannen, mellon. Lasto beth lammen.") with its
  settings and hashes.
- `guides/command_ref_2`, `guides/shout_vg_1`, `guides/shout_vg_2` (`.wav` + `.json` with prompt, seed, parameters).
- `final/`: the 31 approved lines and `lines.json`.

## Owner decisions

- One shared actor for all elves; Spanish Chatterbox (Italian/IPA MOSS input rejected, see above).
- Each interaction line is one complete utterance; unrelated lines are not combined into a paragraph, and lines are not built
  from separately generated words. The one exception is the Suilad splice (owner-accepted).
- The speech-end cut and mumble rule are accepted; firm refusals via exaggeration 0.7 or the command_ref_2 guide.
- Warden combat lines are shouts with the VoiceGenerator guides, though not clones of the actor.
- The warden thanks lines were added later (`Ánnon álen.`, `Ánnon álen mélon.`, gentle, 6 seeds each; the owner kept
  annon_allen_1, _2 and the third take of the "mellon" line, exported as annon_allen_mellon). The set is final otherwise.
