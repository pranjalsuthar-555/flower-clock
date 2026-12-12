// Evening.tsx: the small card that appears after the flower has closed for the day.
//   1. "Anything you promised today?"   (a small box, or skip)
//   2. "What comes first tomorrow?"     (a small box, or skip)
//   3. one warm off-screen idea, with "Another idea", "More like this", "Not for me"
// It appears in the corner and waits. No sound, nothing in the middle of the screen.

import { useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { dislikeIdea, likeIdea, pickIdea, type Feedback, type PickedIdea } from "./ideas";
import type { Profile } from "./profile";
import type { DayRecord } from "./storage";

interface Props {
  profile: Profile;
  feedback: Feedback;
  onSave: (patch: Partial<DayRecord>) => Promise<void>; // save answers as they are given
  onCard: () => Promise<string | null>; //          draw and save tonight's pressed flower card
  onFeedback: (fb: Feedback) => void; //            save the "More like this" / "Not for me" taps
  onClose: () => void; //                           the evening is over
}

type Step = "promised" | "tomorrow" | "idea";

export default function Evening({ profile, feedback, onSave, onCard, onFeedback, onClose }: Props) {
  const [step, setStep] = useState<Step>("promised");
  const [text, setText] = useState("");
  const [idea, setIdea] = useState<PickedIdea | null>(null);
  const [cardPath, setCardPath] = useState<string | null>(null); // where tonight's card was saved
  const [copied, setCopied] = useState(false);
  const seen = useRef<string[]>([]); // ideas already shown tonight
  const fb = useRef(feedback);
  const box = useRef<HTMLTextAreaElement>(null);

  // The flower window normally never takes the keyboard. Clicking into the box lets it
  // take typing until you click away.
  async function startTyping(e: React.MouseEvent) {
    e.preventDefault();
    await invoke("set_typing", { on: true });
    box.current?.focus();
  }
  const stopTyping = () => invoke("set_typing", { on: false });

  function showIdea() {
    const next = pickIdea(profile, fb.current, seen.current);
    if (next) {
      seen.current.push(next.id);
      onSave({ ideaId: next.id, ideaText: next.text });
    }
    setIdea(next);
    setStep("idea");
  }

  // "Next" and "Skip" on the two questions
  async function answer(skip: boolean) {
    const value = skip ? "" : text.trim();
    if (step === "promised") {
      if (value) await onSave({ promised: value });
      setText("");
      setStep("tomorrow");
    } else {
      if (value) await onSave({ tomorrow: value });
      setText("");
      showIdea();
      onCard().then(setCardPath); // the card is drawn and saved while you read your idea
    }
  }

  function update(next: Feedback) {
    fb.current = next;
    onFeedback(next);
  }

  const greeting = profile.name.trim() ? `Good evening, ${profile.name.trim()}.` : "Good evening.";

  return (
    <div className="evening">
      <p className="evening-greeting">{greeting}</p>

      {step !== "idea" && (
        <>
          <label className="evening-question" htmlFor="evening-box">
            {step === "promised" ? "Anything you promised today?" : "What comes first tomorrow?"}
          </label>
          <textarea
            id="evening-box"
            ref={box}
            rows={3}
            maxLength={300}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onMouseDown={startTyping}
            onBlur={stopTyping}
          />
          <div className="evening-row">
            <button className="evening-button" onClick={() => answer(false)}>
              Next
            </button>
            <button className="evening-link" onClick={() => answer(true)}>
              Skip
            </button>
          </div>
        </>
      )}

      {step === "idea" && (
        <>
          <p className="evening-idea">{idea ? idea.text : "Rest well tonight."}</p>
          {idea && (
            <div className="evening-row">
              <button className="evening-link" onClick={showIdea}>
                Another idea
              </button>
              <button
                className="evening-link"
                onClick={() => {
                  update(likeIdea(fb.current, idea.tag));
                  showIdea();
                }}
              >
                More like this
              </button>
              <button
                className="evening-link"
                onClick={() => {
                  update(dislikeIdea(fb.current, idea.id, idea.tag));
                  showIdea();
                }}
              >
                Not for me
              </button>
            </div>
          )}
          {cardPath && (
            <p className="evening-saved">
              Your pressed card is in Pictures.{" "}
              <button
                className="evening-link"
                onClick={async () => {
                  await invoke("copy_card", { path: cardPath });
                  setCopied(true);
                }}
              >
                {copied ? "Copied" : "Copy card"}
              </button>
            </p>
          )}
          <div className="evening-row">
            <button className="evening-button" onClick={onClose}>
              Good night
            </button>
          </div>
        </>
      )}
    </div>
  );
}
