#!/usr/bin/env python3
"""
MIDI -> notemap editor for the 12-second Christmas lane game.

Scans ./midi for .mid files, lets you pick a file and melody track,
maps each pitch to a lane combination (A, D, L, R), and writes
the result to ./json.
"""
import pretty_midi
import json
from collections import Counter, defaultdict
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
MIDI_DIR = BASE_DIR / "midi"
JSON_DIR = BASE_DIR / "json"

WINDOW = 12.0            # seconds to convert
LANE_ORDER = "ADLR"      # canonical order for combo strings

# All 15 combinations, simplest first so auto-assign uses singles before chords
COMBOS = [
    "A", "D", "L", "R",
    "AD", "AL", "AR", "DL", "DR", "LR",
    "ADL", "ADR", "ALR", "DLR",
    "ADLR",
]


# ---------- helpers ----------

def ask_index(count, prompt):
    """Ask for a 1-based number from a list. Returns a 0-based index, or None to quit."""
    while True:
        raw = input(prompt).strip().lower()
        if raw in ("q", "quit", "back"):
            return None
        if raw.isdigit() and 1 <= int(raw) <= count:
            return int(raw) - 1
        print(f"  Enter a number from 1 to {count}, or q to go back.")


def normalize_combo(text):
    """Return a valid combo string like 'AD' or 'ADLR', or None if invalid."""
    text = text.strip().upper()
    if not text or any(c not in LANE_ORDER for c in text):
        return None
    if len(set(text)) != len(text):
        return None
    return "".join(sorted(text, key=LANE_ORDER.index))


def notes_in_window(track):
    return sorted((n for n in track.notes if n.start < WINDOW), key=lambda n: n.start)


def auto_pitch_map(notes):
    """Give the most frequent pitches the simplest combos."""
    counts = Counter(n.pitch for n in notes)
    ranked = sorted(counts, key=lambda p: (-counts[p], p))
    return {p: COMBOS[i % len(COMBOS)] for i, p in enumerate(ranked)}


# ---------- steps ----------

def choose_midi_file(files):
    print("\nMIDI files in ./midi:")
    for i, f in enumerate(files, 1):
        print(f"  {i}. {f.name}")
    idx = ask_index(len(files), "\nChoose a file (q to quit): ")
    return None if idx is None else files[idx]


def choose_track(midi):
    print("\nInstruments in this file (notes in first 12s shown):")
    for i, inst in enumerate(midi.instruments, 1):
        in_window = sum(1 for n in inst.notes if n.start < WINDOW)
        if inst.is_drum:
            kind = "Drums"
        else:
            kind = pretty_midi.program_to_instrument_name(inst.program)
        name = inst.name or "(unnamed)"
        print(f"  {i}. {name:<24} {kind:<28} notes: {in_window}")
    idx = ask_index(len(midi.instruments), "\nChoose the melody track (q to go back): ")
    return None if idx is None else idx


def edit_pitch_map(notes, pitch_map, counts):
    """Interactive loop for adjusting pitch -> combo assignments."""
    while True:
        print("\n  Pitch  Note  Count  Lanes")
        print("  -----  ----  -----  -----")
        for p in sorted(pitch_map):
            name = pretty_midi.note_number_to_name(p)
            print(f"  {p:>5}  {name:<4}  x{counts[p]:<4}  {pitch_map[p]}")

        print("\n  Examples:  60=AD    64=L,67=ADLR    auto (reset)    Enter (accept)")
        raw = input("  > ").strip().lower()

        if not raw:
            return pitch_map
        if raw == "auto":
            pitch_map = auto_pitch_map(notes)
            continue

        for part in raw.replace(" ", "").split(","):
            try:
                pitch_str, combo_str = part.split("=")
                pitch = int(pitch_str)
            except ValueError:
                print(f"  Could not read '{part}', use the form pitch=combo")
                continue

            combo = normalize_combo(combo_str)
            if combo is None:
                print(f"  '{combo_str}' is not a valid combo (use letters A, D, L, R)")
                continue
            if pitch not in pitch_map:
                print(f"  Pitch {pitch} is not in the first 12 seconds of this track")
                continue
            pitch_map[pitch] = combo


def build_notemap(notes, pitch_map):
    """Group notes that start together and union their lanes."""
    lanes_at = defaultdict(set)
    duration_at = defaultdict(float)

    for n in notes:
        t = round(n.start, 3)
        lanes_at[t].update(pitch_map[n.pitch])
        duration_at[t] = max(duration_at[t], n.end - n.start)

    beats = []
    for t in sorted(lanes_at):
        combo = "".join(sorted(lanes_at[t], key=LANE_ORDER.index))
        beats.append({
            "Time": t,
            "Combo": combo,
            "Duration": round(duration_at[t], 3),
        })
    return beats


def save_notemap(midi_path, track_index, track_name, pitch_map, beats):
    JSON_DIR.mkdir(exist_ok=True)
    out_path = JSON_DIR / f"{midi_path.stem}.json"

    data = {
        "Source": midi_path.name,
        "Track": track_index,
        "TrackName": track_name,
        "Window": WINDOW,
        "PitchMap": [
            {"Pitch": p, "Combo": c} for p, c in sorted(pitch_map.items())
        ],
        "Notes": beats,
    }
    with open(out_path, "w") as f:
        json.dump(data, f, indent=2)
    return out_path


# ---------- main ----------

def main():
    MIDI_DIR.mkdir(exist_ok=True)
    JSON_DIR.mkdir(exist_ok=True)

    while True:
        files = sorted(MIDI_DIR.glob("*.mid"))
        if not files:
            print(f"No .mid files found in {MIDI_DIR}")
            return

        midi_path = choose_midi_file(files)
        if midi_path is None:
            print("Bye!")
            return

        try:
            midi = pretty_midi.PrettyMIDI(str(midi_path))
        except Exception as e:
            print(f"  Could not read {midi_path.name}: {e}")
            continue

        track_index = choose_track(midi)
        if track_index is None:
            continue

        track = midi.instruments[track_index]
        notes = notes_in_window(track)
        if not notes:
            print("  No notes in the first 12 seconds of that track.")
            continue

        counts = Counter(n.pitch for n in notes)
        pitch_map = auto_pitch_map(notes)
        pitch_map = edit_pitch_map(notes, pitch_map, counts)

        beats = build_notemap(notes, pitch_map)
        out_path = save_notemap(midi_path, track_index,
                                track.name or "(unnamed)", pitch_map, beats)

        chords = sum(1 for b in beats if len(b["Combo"]) > 1)
        print(f"\nSaved {out_path.relative_to(BASE_DIR)}")
        print(f"  {len(beats)} beats, {chords} multi-lane beats, "
              f"{len(pitch_map)} pitches mapped")


if __name__ == "__main__":
    main()