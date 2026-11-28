import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, careProfiles, medicalFile, type CareProfileOut, type DocKind } from "../api";

// A photo or PDF attached in the chat. Asks what it is, then files it where that kind of paper belongs:
// a prescription goes to the scan page (its medicines need a check before they are saved), insurance papers
// open the Add policy form, and reports and other papers are saved in the medical file.

type Choice = "medicine" | "report" | "insurance" | "other";

const CHOICES: { key: Choice; icon: string; label: string; hint: string }[] = [
  { key: "medicine", icon: "💊", label: "Medicine", hint: "A prescription. The medicines are read from it." },
  { key: "report", icon: "🧪", label: "Report", hint: "A lab test, scan or discharge report." },
  { key: "insurance", icon: "🛡️", label: "Insurance papers", hint: "A policy. Its details fill the Add policy form." },
  { key: "other", icon: "📄", label: "Other document", hint: "Any other important paper." },
];

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const ATTACH_ACCEPT = [...IMAGE_TYPES, "application/pdf"].join(",");
const MAX_BYTES = 10 * 1024 * 1024;

/** Why this file can't be attached, or null when it can. */
export function attachProblem(file: File): string | null {
  if (![...IMAGE_TYPES, "application/pdf"].includes(file.type)) return "Attach a PDF or a JPG, PNG or WebP photo.";
  if (file.size > MAX_BYTES) return "This file is larger than 10 MB. Please use a smaller one.";
  return null;
}

const titleOf = (file: File) => file.name.replace(/\.[^.]+$/, "").slice(0, 160) || "Document";

type Saved = { kind: "report" | "other" | "prescription"; title: string; who: string };

export default function ChatAttach({ familyId, file, onClose }: { familyId: string; file: File; onClose: () => void }) {
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<CareProfileOut[] | null>(null);
  const [profileId, setProfileId] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isPdf = file.type === "application/pdf";

  useEffect(() => {
    let active = true;
    careProfiles
      .list(familyId)
      .then((list) => {
        if (!active) return;
        setProfiles(list);
        if (list.length === 1) setProfileId(list[0].id);
      })
      .catch(() => active && setProfiles([]));
    return () => {
      active = false;
    };
  }, [familyId]);

  async function save(kind: DocKind, shown: Saved["kind"]) {
    if (!profileId) {
      setError("Choose whose paper this is first.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const doc = await medicalFile.add(familyId, profileId, { kind, title: titleOf(file), file });
      const who = profiles?.find((p) => p.id === profileId)?.display_name ?? "your parent";
      setSaved({ kind: shown, title: doc.title, who });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not save the file. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function choose(choice: Choice) {
    if (choice === "insurance") {
      navigate(`/family/${familyId}/insurance`, { state: { file } });
    } else if (choice === "medicine" && !isPdf) {
      navigate(`/family/${familyId}/prescription-scan${profileId ? `?profile=${profileId}` : ""}`, { state: { file } });
    } else if (choice === "medicine") {
      // Only photos can be read into medicines, so a PDF prescription is kept in the medical file.
      void save("prescription", "prescription");
    } else {
      void save(choice === "report" ? "lab" : "other", choice);
    }
  }

  const noProfile = profiles !== null && profiles.length === 0;

  return (
    <div className="fc-attach" role="group" aria-label="Attached file">
      <div className="fc-attach-head">
        <span className="fc-attach-file" title={file.name}>
          <span aria-hidden="true">{isPdf ? "📕" : "🖼️"}</span> {file.name}
        </span>
        <button type="button" className="fc-attach-close" aria-label="Remove the file" onClick={onClose} disabled={saving}>
          ×
        </button>
      </div>

      {saved ? (
        <div className="fc-attach-done" role="status">
          <p>
            Saved “{saved.title}” in {saved.who}'s medical file
            {saved.kind === "report" ? " as a report" : saved.kind === "prescription" ? " as a prescription" : ""}.
            {saved.kind === "prescription" && " To have its medicines filled in, attach a photo of it instead."}
          </p>
          <span className="fc-attach-actions">
            <Link className="ask-chip" to={`/family/${familyId}/file`}>
              Open medical file
            </Link>
            <button type="button" className="ask-chip" onClick={onClose}>
              Done
            </button>
          </span>
        </div>
      ) : (
        <>
          <p className="fc-attach-ask">What is this file?</p>
          {profiles && profiles.length > 1 && (
            <label className="fc-attach-who">
              <span>Whose paper is it?</span>
              <select value={profileId} onChange={(e) => setProfileId(e.target.value)} disabled={saving}>
                <option value="">Choose…</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {noProfile && <p className="fc-attach-note">Add your parent's care profile first, so the file has a home.</p>}
          <div className="fc-attach-choices">
            {CHOICES.map((c) => {
              const needsProfile = c.key !== "insurance" && !(c.key === "medicine" && !isPdf);
              return (
                <button
                  key={c.key}
                  type="button"
                  className="fc-attach-choice"
                  disabled={saving || profiles === null || (needsProfile && noProfile)}
                  onClick={() => choose(c.key)}
                >
                  <span aria-hidden="true">{c.icon}</span>
                  <span>
                    <strong>{c.label}</strong>
                    <small>{c.key === "medicine" && isPdf ? "A prescription. Kept in the medical file." : c.hint}</small>
                  </span>
                </button>
              );
            })}
          </div>
          {saving && (
            <p className="fc-attach-note" role="status">
              Saving…
            </p>
          )}
          {error && (
            <p className="fc-attach-note is-bad" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
