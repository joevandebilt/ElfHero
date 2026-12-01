# ElfHero Level Editor

Run the local editor from this folder (Node.js 18 or newer):

```powershell
node server.js
```

Then open <http://127.0.0.1:8000>. The dashboard reads and sorts `levels/*.json`
by each level's `order`. Saving writes the edited JSON back to that folder;
creating a level adds a new JSON file there.

Levels store a tempo in `bpm` and an ordered list of `notes`. Each note has a
`semitone`, an optional `hold` duration in beats, and an optional `octave`;
omitted `hold` and `octave` values default to one beat and octave 4,
respectively. Octave values are integers from 0 to 8. `includeNext` defaults to
false; when true, the next note starts at the same time, and the next sequential
note starts after the longer note in the group. The editor synthesizes sine-wave
notes in the browser with the Web Audio API, so no WAV files or audio uploads
are needed.
