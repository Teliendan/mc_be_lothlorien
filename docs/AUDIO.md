# Lothlorien audio: soundscape, animal calls, songbirds

Final design, accepted by the owner (music and soundscape ticked in `TODO.md`). Sindarin elf voices: `SINDARIN_VOICE.md`.
Shared knowledge: `.claude/skills/bedrock-modding/references/19-ambient-audio.md` (biome sounds, music, script sounds),
`.claude/skills/bedrock-mobs/references/animal-call-design.md` (species references, how to judge a call), `docs/local-audio.md`
(MOSS workflow, levels), `docs/ambient-music-tools.md`, machine guide `~/.claude/audiogen-stack.md`.

## Soundscape: music, shrine, memorial, forest

Owner taste from the listening rounds:
- Music levels are even (normalized to -21 LUFS, game volume 0.5).
- Generated wind gusts evoked cold autumn wind: dropped.
- The shrine's two gong-like tones are liked; the long pulsing tone is only usable.
- Pauses were shortened everywhere (shrine 10-25 s, memorial 12-30 s, village rest 10-30 s).
- Vanilla forest music stays in Lothlorien outside villages. Inside a village the village music replaces it (never two scores at
  once) and does not duck near the shrine or memorial.

| Layer | Wiring (`lothlorien_rp/biomes/lothlorien.client_biome.json`, `sounds/sound_definitions.json`) | Takes |
| --- | --- | --- |
| Forest | client biome `ambient_sounds.addition` = `ambient.tel_lothlorien.forest.additions`, `chance` 0.0111 (the engine's fixed value before format 1.21.120, so as frequent as before), non-3D, volume 1.0. A silent entry of weight 168 (against 55 for the 24 rustles, so about 3 picks in 4 are silence) thins it out | Vanilla Dappled Forest poplar leaf rustles `sounds/block/poplar_leaves/ambient1-24` with vanilla weights (its wind1-3 left out). No shipped files. A generated loop, rustles and gusts were dropped |
| Underwater | same component: `underwater_loop` `ambient.underwater.loop`, `underwater_addition` `ambient.underwater.additions` at 0.01, as in every vanilla biome | Vanilla, bound in vanilla's own `sounds.json`. Below format 1.21.120 water inherits the dry-land sounds and the hum is missing (owner heard splashes, no hum); the format was raised, **not yet heard in game** |
| Root shrine | invisible `tel_lothlorien:shrine_sound` under the root ceiling, `minecraft:ambient_sound_interval` 10 + 0-15 s, distance 3-24 | tones s321, s322 (cut to 8 s), s323 (cut to 10 s), 22 s s322 (cut to 17.5 s), bell s322 |
| Leaf memorial | invisible `tel_lothlorien:memorial_sound` on the pillar cap, 12 + 0-18 s, distance 3-24 | tones s321, s322; harp s321, s322 |
| Village | `scripts/village_music.js` with `village_music_rules.js`: `playMusic` a piece, then a looped silent rest track (`music.tel_lothlorien.village_rest`, 10-30 s); leaving fades after `LEAVE_TICKS` 200 (10 s) outside | six pieces: 1 harp_flute s411 (cut at 86 s), 2 harp_solo s402, 3 harp_flute s431, 4 s432, 5 s433, 6 harp_solo s451; 2-6 end with an 8 s fade-out |

Only newly generated shrines and memorials carry the sound entities (new world). The memorial carries its entity through a
look-alike seed log (`PLACES.md`).

### Rules and traps

- **Do not poll per Mallorn leaf block** for ambience: vanilla biome music is the listening model (pieces, pauses, silence), Pale
  Garden moss and heart sounds the model for local ambience. The manifest pins Script API 2.12.0; this design uses only
  `playMusic` and per-player sounds.
- **Endings**: the generator stops mid-phrase, so pieces 2, 4, 5, 6 got the same 8 s fade piece 3 already had (owner, after a tester
  heard abrupt endings). A cut at a quiet gap plus 6 s fade was auditioned and not preferred; a reverb tail was declined.
- **Village area and timing stay as they are** (owner): music stops about 10 s after leaving plus a 5 s fade, outlying benches may
  start it. A shorter tail and a deck-density start check were offered and declined.
- Not shipped: harp_solo s401 (first half perfect, then changes), harp_flute s436 (a bit sharp).
- Loudness: structure sounds with loud passages at -16 dBFS RMS, peak -1 dBFS; music at -21 LUFS. Game volume in
  `sound_definitions.json` (music 0.5) and `sounds.json` (structure sounds 0.5).

### Tools

- Masters in `tools/audio/soundscape/` (music masters are git-ignored for size; generator commands with prompts and seeds in
  `provenance/*.sh`). Edits and encoding in `tools/prepare_soundscape.py`; the cuts are fixed in `TAKES`, so a re-run reproduces
  the shipped files.
- `--check` compares shipped files and piece lengths (masters missing in a clone are skipped, lengths come from the shipped Ogg).
  It skips the 12 s re-encode while a digest of all inputs equals the last passing run (`temp/audio-check/soundscape.json`);
  `--no-cache` forces it. Suite `audio` runs it.
- A full run rewrites every Ogg (new serial numbers): restore the takes you did not change with `git checkout`, then confirm with
  `--check --no-cache`.

### Open listening checks

Poplar rustle volume and frequency; shrine and memorial reach and repetition; the invisible entities' ambient sounds play at all;
the village piece replaces vanilla forest music, the rest track keeps it out between pieces, vanilla music returns after leaving;
no restart when briefly crossing the village edge; reload and multiplayer; underwater sounds in the new biome format.

Deferred ideas: forest edge/interior/heart variation, day/night sets, extra chimes and garden sounds, adaptive music, soft Mallorn
leaf rustle (watch overlap and cost), sparse squirrel chatter (rabbit placeholders remain), dedicated fawn and cygnet voices. The
unicorn's horse sounds stay low priority.

## Deer and swan calls

Owner accepted seeds **122 and 123 for both deer and swan** and allowed using both: they are **random variants** (equal weight).
Earlier samples and unselected seed 121 are retired. Screening by numbers informed the brief, the owner's ears decided (including
the narrower Deer 122 take; narrow spectral concentration alone is no reason to reject). No species accuracy is claimed.

Native entity timers play them (no script). Neutral category, mono 48 kHz Vorbis. Declared timer values, not measured intervals:

| Animal | Entity `ambient_sound_interval` | Event gain | Event pitch |
| --- | --- | --- | --- |
| Deer | 35 + 0-45 s | 0.6 | 0.95-1.05 |
| White deer | 45 + 0-55 s | 0.6 | 0.95-1.05 |
| Swan | 25 + 0-35 s | 0.5 | 0.95-1.05 |

Base entity gains stay deer 1.0 / swan 0.9; the horse/chicken hurt, death and movement bindings stay. The fawn's breathing is its
baby override and shares the deer timer; cygnets share the swan calls.

| Asset under `lothlorien_rp/sounds/tel/lothlorien/mob/` | Seed | Raw window | Duration | Peak |
| --- | --- | --- | --- | --- |
| `deer/ambient1.ogg` | 122 | 1.42-2.54 s | 1.12 s | -6.0 dBFS |
| `deer/ambient2.ogg` | 123 | 2.88-4.10 s | 1.22 s | -6.1 dBFS |
| `swan/ambient1.ogg` | 122 | 3.96-4.66 s | 0.70 s | -6.1 dBFS |
| `swan/ambient2.ogg` | 123 | 0-0.52 s | 0.52 s | -6.7 dBFS |

- The shipped files are byte-for-byte the approved audition Oggs: real quiet margins, no tail fades, pitch shifting or denoising.
- Reference reasoning: deer = calm contact call with natural harmonics (a rutting roar is reserved for a later feature); swan = the
  mute swan's short social greeting, not the threat call.
- **Open (game)**: native mixing, pitch precedence, distance fade, herd repetition; baby/hurt/death/movement sounds unchanged.

Reproduction: MOSS-SoundEffect v2.0, snapshot `e35df4d82fbe87fcd5d14e5d100e349c0c3c076d`, bfloat16, CPU offloading, 5 s output
crop, 30 s latent, 50 steps, CFG 4, sigma shift 5.
- Deer: `Field recording of an adult female European red deer, Cervus elaphus, giving one quiet closed-mouth nasal contact bleat to her calf. A low warm animal voice lasting about eight tenths of a second, gently rising then falling in pitch. Several audible vocal harmonics with natural nasal resonances and slight breathiness. Calm animal. Isolated foreground call with quiet margins.`
- Swan: `Close field recording of an adult mute swan, Cygnus olor, giving one short snoring greeting grunt to its mate. A brief dry throaty krrut, roughly a quarter second, with a soft irregular rattled texture and a natural breathy ending. Quiet social contact. Isolated foreground call with quiet margins.`

Masters: lossless DOUBLE WAV `tools/audio/ambient/{deer,swan}_ambient{1,2}.wav`. Check or rebuild (no `--check` rebuilds;
`--animal deer|swan|songbird` limits it; the check compares decoded audio because Ogg serials change):

```powershell
& E:\AI\audio\venvs\moss_sfx\Scripts\python.exe -B mods/lothlorien/tools/prepare_ambient_sounds.py --check
```

## Woodland songbirds

Owner accepted **versions 2 and 3**, rejected version 1 as weak. Playback was [in game] confirmed and liked (overall acceptance,
not a timing or fade measurement). Original version numbers stay in asset and master names; version 1 is removed.

| Asset under `lothlorien_rp/sounds/tel/lothlorien/mob/songbird/` | Source | Raw crop | Duration | Peak |
| --- | --- | --- | --- | --- |
| `ambient2.ogg` | robin-style, seed 233 | 4.22-5.66 s | 1.44 s | -6.1 dBFS |
| `ambient3.ogg` | blackbird-style, seed 231 | 1.82-2.80 s | 0.98 s | -6.4 dBFS |

- `songbird.json`: interval 14 + 0-22 s (14-36 s), event gain 0.45, base entity gain 0.8, pitch 0.96-1.04; the ambient event
  picks the two phrases equally; the parrot hurt/death/step/fly bindings stay. All plumages share both phrases.
- No biome loop, no script callback, world scan or timer: songs follow real nearby songbirds. They are fictional Lothlorien
  voices, no species claim. Same MOSS model and snapshot, 6 s output; no new world needed.
- Robin: `A close field recording of one European robin singing a single short melodic verse in a quiet woodland. Clear high bird whistles flow into a quick gushing warble of varied rising and falling notes, lasting about two seconds, followed by a natural pause. One small songbird, isolated foreground song, quiet background.`
- Blackbird: `A close field recording of one Eurasian blackbird singing a single short woodland song phrase. A few mellow fluting bird notes, unhurried and varied in pitch, followed by a delicate short twitter and a natural pause. The whole phrase lasts about two seconds. One songbird, isolated foreground song, quiet background.`
- Masters `tools/audio/ambient/songbird_ambient{2,3}.wav`; check with `prepare_ambient_sounds.py --check --animal songbird`.
