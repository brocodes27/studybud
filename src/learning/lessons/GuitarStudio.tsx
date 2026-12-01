import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Volume2 } from "lucide-react";
import type { GuitarStudio as GuitarSetup } from "../../../supabase/functions/_shared/custom-scene";

const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const guitarNote = (midi: number) => `${NOTES[midi % 12]}${Math.floor(midi / 12) - 1}`;

export function GuitarStudio({ studio }: { studio: GuitarSetup }) {
  const [start, setStart] = React.useState(studio.startFret ?? 0);
  const [chord, setChord] = useState<number | null>(null);
  const [lastPlayed, setLastPlayed] = useState<number | null>(null);
  const [audioError, setAudioError] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const shape = chord === null ? undefined : studio.chords[chord];
  const frets = [0, ...Array.from({ length: 6 }, (_, index) => Math.max(1, start) + index)].filter((fret) => fret <= 24);

  useEffect(() => () => {
    const context = audio.current;
    audio.current = null;
    if (context) void context.close().catch(() => {});
  }, []);

  const play = async (notes: number[]) => {
    try {
      const context = (audio.current ??= new AudioContext());
      if (context.state === "suspended") await context.resume();
      if (audio.current !== context) return;
      notes.forEach((midi, index) => {
        const when = context.currentTime + index * 0.024;
        const oscillator = context.createOscillator();
        const filter = context.createBiquadFilter();
        const envelope = context.createGain();
        const peak = notes.length === 1 ? 0.24 : 0.13 / Math.sqrt(notes.length);
        oscillator.type = "triangle";
        oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
        filter.frequency.setValueAtTime(3500, when);
        filter.frequency.exponentialRampToValueAtTime(450, when + 0.55);
        envelope.gain.setValueAtTime(0.001, when);
        envelope.gain.linearRampToValueAtTime(peak, when + 0.009);
        envelope.gain.exponentialRampToValueAtTime(0.001, when + 0.9);
        oscillator.connect(filter).connect(envelope).connect(context.destination);
        oscillator.onended = () => {
          oscillator.disconnect();
          filter.disconnect();
          envelope.disconnect();
        };
        oscillator.start(when);
        oscillator.stop(when + 0.92);
      });
      setAudioError(false);
    } catch {
      setAudioError(true);
    }
  };

  return (
    <div className="ls-guitar" aria-label="Playable guitar">
      <div className="ls-guitar-top">
        <div>
          <strong>Guitar fretboard</strong>
          <p>Pick any string and fret to hear its note.</p>
        </div>
        <button type="button" className="ls-artifact-button" onClick={() => {
          setLastPlayed(null);
          void play(studio.tuning.flatMap((note, string) => {
            const fret = shape?.frets[string] ?? 0;
            return fret < 0 ? [] : [note + fret];
          }));
        }}>
          <Volume2 size={16} /> Strum {shape?.label ?? "open strings"}
        </button>
      </div>
      {studio.chords.length > 0 && (
        <div className="ls-guitar-chords" aria-label="Chord shapes">
          {studio.chords.map(({ label, frets: shapeFrets }, index) => (
            <button type="button" className="ls-artifact-button" key={index} aria-pressed={chord === index} onClick={() => {
              if (chord === index) {
                setChord(null);
                return;
              }
              setChord(index);
              const firstFrettedNote = Math.min(...shapeFrets.filter((fret) => fret > 0));
              setStart(firstFrettedNote > 3 && Number.isFinite(firstFrettedNote)
                ? Math.min(19, firstFrettedNote)
                : 0);
            }}>{label}</button>
          ))}
        </div>
      )}
      <table className="ls-guitar-neck">
        <thead>
          <tr><th scope="col">String</th>{frets.map((fret) => <th scope="col" key={fret}>{fret === 0 ? "Open" : fret}</th>)}</tr>
        </thead>
        <tbody>
          {studio.tuning.slice().reverse().map((open, index) => {
            const string = studio.tuning.length - 1 - index;
            return (
              <tr key={string} data-muted={shape?.frets[string] === -1}>
                <th scope="row">{guitarNote(open)}{shape?.frets[string] === -1 && <span aria-label="Muted"> ×</span>}</th>
                {frets.map((fret) => {
                  const note = guitarNote(open + fret);
                  return (
                    <td key={fret}>
                      <button type="button" aria-label={`String ${index + 1}, ${fret === 0 ? "open" : `fret ${fret}`}, ${note}`}
                        data-chord={shape?.frets[string] === fret} onClick={() => {
                          setLastPlayed(open + fret);
                          void play([open + fret]);
                        }}>
                        <span>{note}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="ls-guitar-footer">
        <span role="status">{audioError ? "Audio is unavailable." : lastPlayed !== null ? `Played ${guitarNote(lastPlayed)}` : ""}</span>
        <button type="button" className="ls-artifact-button" aria-label="Lower frets" disabled={start <= 1} onClick={() => setStart(Math.max(0, start - 6))}><ChevronLeft size={16} /></button>
        <button type="button" className="ls-artifact-button" aria-label="Higher frets" disabled={Math.max(1, start) + 5 >= 24} onClick={() => setStart(Math.min(19, Math.max(1, start) + 6))}><ChevronRight size={16} /></button>
      </div>
    </div>
  );
}
