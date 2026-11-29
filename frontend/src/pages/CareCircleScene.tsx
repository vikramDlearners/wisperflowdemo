import { useEffect, useRef, useState } from "react";
// Three.js story engine lives in a sibling module so this file stays a thin React shell.
import { createCareCircleScene, type CareCircleScene as Engine } from "./carecircleSceneEngine";

type Mode = 0 | 1;

const STORY: Record<
  Mode,
  { tag: string; cls: "problem" | "solution"; title: string; body: string; pts: [string, string][] }
> = {
  0: {
    tag: "The problem",
    cls: "problem",
    title: "A call that is never enough",
    body: "Every single day: did you take your tablets? What did you eat? The line is thin, the papers are scattered, and nobody is sure who is handling what.",
    pts: [
      ["📞", "Daily check-up calls that still miss things"],
      ["📄", "Prescriptions and reports lost across chats"],
      ["🤷", "Siblings unsure who does what"],
      ["🔤", "Apps too small, too fiddly, English-only"],
    ],
  },
  1: {
    tag: "With CareCircle",
    cls: "solution",
    title: "Your parent just speaks",
    body: "No typing, no tiny buttons. Your parent talks in their own language. CareCircle listens, and the whole family hears what matters, in time.",
    pts: [
      ["🎙️", "Speaks in 6 Indian languages, by voice"],
      ["💊", "Medicines, meals and mood captured as said"],
      ["👨‍👩‍👧", "Family gets clear summaries and tasks"],
      ["🔔", "One tap reaches everyone in an emergency"],
    ],
  },
};

export default function CareCircleScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [mode, setMode] = useState<Mode>(1);

  useEffect(() => {
    if (!canvasRef.current || !stageRef.current) return;
    const engine = createCareCircleScene(canvasRef.current, stageRef.current);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  function choose(m: Mode) {
    setMode(m);
    engineRef.current?.setMode(m);
  }

  const story = STORY[mode];

  return (
    <div className="lp-scene">
      <div className="lp-scene-stage" ref={stageRef}>
        <canvas ref={canvasRef} className="lp-scene-canvas" aria-hidden="true" />

        <div className={`lp-scene-card lp-scene-card-${story.cls}`} role="status" aria-live="polite">
          <span className={`lp-scene-tag lp-scene-tag-${story.cls}`}>{story.tag}</span>
          <h3>{story.title}</h3>
          <p>{story.body}</p>
          <ul>
            {story.pts.map(([icon, text]) => (
              <li key={text}>
                <i aria-hidden="true">{icon}</i>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="lp-scene-hint" aria-hidden="true">
          Drag to look around · scroll to zoom
        </p>

        <div className="lp-scene-switch" role="group" aria-label="Show the problem or CareCircle">
          <button
            type="button"
            className="lp-scene-switch-btn problem"
            aria-pressed={mode === 0}
            onClick={() => choose(0)}
          >
            The problem
          </button>
          <button
            type="button"
            className="lp-scene-switch-btn solution"
            aria-pressed={mode === 1}
            onClick={() => choose(1)}
          >
            With CareCircle
          </button>
        </div>
      </div>
    </div>
  );
}
