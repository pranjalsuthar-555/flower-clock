// NoteBox.tsx: the small box that rises under the open flower when a meeting ends.
//   "What's in your head about [meeting]?"  one big text field, Enter saves, Esc hides.
//   Six chips say how it felt (the flower's petals follow the chip).
//   After saving, the sorted lines show for 5 seconds, then the box folds into the flower.
// The box is just a place to put words down: nothing here is scored or required.

import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FEELINGS, type FeelingId } from "./feelings";
import { boxQuestion, saveNote, sortedLines, type Drawers, type Waiting } from "./notes";

const SHOW_SORTED_MS = 5000; // the sorted lines stay this long
const SHOW_SAVED_MS = 3000; //  when it could not be sorted, a shorter goodbye

interface Props {
  meeting: Waiting;
  feeling: FeelingId | null;
  onFeeling: (f: FeelingId | null) => void; // the flower's petals follow this
  onHide: () => void; //                        Esc: the note stays waiting
  onDone: () => void; //                        saved and shown: fold into the flower
}

type Phase = "write" | "saving" | "shown";

const WHY: Record<string, string> = {
  "no-key": "Saved. I will sort it once there is an API key.",
  "bad-key": "Saved. The API key was not accepted, so I will sort it later.",
  offline: "Saved. I will sort it when you are online.",
  failed: "Saved. I will sort it a little later.",
};

export default function NoteBox({ meeting, feeling, onFeeling, onHide, onDone }: Props) {
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<Phase>("write");
  const [drawers, setDrawers] = useState<Drawers | null>(null);
  const [message, setMessage] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  // The flower window normally never takes the keyboard. Clicking into the box lets it take
  // typing until you click away (same as the evening card).
  async function startTyping(e: React.MouseEvent) {
    e.preventDefault();
    await invoke("set_typing", { on: true });
    box.current?.focus();
  }
  const stopTyping = () => invoke("set_typing", { on: false });

  async function save() {
    if (phase !== "write") return;
    if (!text.trim()) {
      setMessage("Write a few words first.");
      return;
    }
    setPhase("saving");
    setMessage("");
    try {
      const result = await saveNote(meeting.id, text, feeling ?? "");
      setDrawers(result.drawers);
      if (!result.drawers) setMessage(WHY[result.reason ?? "failed"] ?? WHY.failed);
      setPhase("shown");
    } catch (e) {
      setMessage(typeof e === "string" ? e : "That did not save. Try Enter again.");
      setPhase("write");
    }
  }

  // After the lines have been shown for a while, the box folds into the flower.
  useEffect(() => {
    if (phase !== "shown") return;
    invoke("set_typing", { on: false });
    const wait = drawers ? SHOW_SORTED_MS : SHOW_SAVED_MS;
    const timer = window.setTimeout(() => done.current(), wait);
    return () => window.clearTimeout(timer);
  }, [phase, drawers]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      save();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onHide();
    }
  }

  const lines = drawers ? sortedLines(drawers) : [];

  return (
    <div className="evening note">
      <p className="evening-greeting">{boxQuestion(meeting.name)}</p>
      <textarea
        ref={box}
        rows={5}
        maxLength={1500}
        value={text}
        readOnly={phase !== "write"}
        onChange={(e) => setText(e.target.value)}
        onMouseDown={startTyping}
        onBlur={stopTyping}
        onKeyDown={onKeyDown}
        aria-label="What is in your head"
      />

      {phase !== "shown" && (
        <>
          <div className="chips" role="group" aria-label="How did it feel?">
            {FEELINGS.map((f) => (
              <button
                key={f.id}
                className={feeling === f.id ? "chip chip-on" : "chip"}
                aria-pressed={feeling === f.id}
                disabled={phase === "saving"}
                onClick={() => onFeeling(feeling === f.id ? null : f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <p className="evening-saved">{phase === "saving" ? "Saving..." : message || "Enter saves. Esc hides it for later."}</p>
        </>
      )}

      {phase === "shown" && (
        <div className="note-lines">
          {lines.length > 0 ? (
            lines.map((l, i) => (
              <p key={i}>
                <span className="note-drawer">{l.drawer}</span> {l.text}
              </p>
            ))
          ) : (
            <p>{message || "Saved."}</p>
          )}
        </div>
      )}
    </div>
  );
}
