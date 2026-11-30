import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import "../parent-profile.css";
import WorkspaceLayout from "../components/WorkspaceLayout";
import {
  ApiError,
  careProfiles,
  deleteFamilyParentProfile,
  families,
  members,
  roles,
  getFamilyDashboard,
  getFamilyParentProfile,
  getProfile,
  saveFamilyParentProfileSection,
  saveProfileSection,
  type DashboardParentOut,
  type MemberOut,
  type ParentProfileOut,
} from "../api";
import { PROFILE_RELATIONSHIPS, isChild } from "../lib/constants";
import { fetchProfilePhoto, removeProfilePhoto, uploadProfilePhoto } from "../profilePhoto";
import { copyText } from "../lib/copy";


// Care profile page in the shared family workspace layout (sidebar + header).
// Reads and saves the signed-in user's parent onboarding profile.


const LANGUAGE_OPTIONS: { value: string; label: string }[] = [
  { value: "English", label: "English" },
  { value: "Tamil", label: "Tamil · தமிழ்" },
  { value: "Hindi", label: "Hindi · हिन्दी" },
  { value: "Telugu", label: "Telugu · తెలుగు" },
  { value: "Malayalam", label: "Malayalam · മലയാളം" },
  { value: "Kannada", label: "Kannada · ಕನ್ನಡ" },
];
const VOICE_SPEEDS = ["Slow and clear", "Normal", "Fast"];
const ACCESSIBILITY = ["Large text", "Spoken prompts", "High contrast"];

interface FormState {
  parent_full_name: string;
  preferred_name: string;
  relationship: string;
  parent_mobile: string;
  can_read: "" | "yes" | "no";
  preferred_language: string;
  caregiver_name: string;
  deficiencies: string;
  notes: string;
}

function toForm(p: ParentProfileOut): FormState {
  return {
    parent_full_name: p.parent_full_name ?? "",
    preferred_name: p.preferred_name ?? "",
    relationship: p.relationship ?? "",
    parent_mobile: p.parent_mobile ?? "",
    can_read: p.can_read == null ? "" : p.can_read ? "yes" : "no",
    preferred_language: p.preferred_language ?? "",
    caregiver_name: p.caregiver_name ?? "",
    deficiencies: p.deficiencies ?? "",
    notes: p.notes ?? "",
  };
}

const orNull = (v: string) => (v.trim() ? v.trim() : null);

function errorText(err: unknown): string {
  return err instanceof ApiError ? err.detail : "Something went wrong. Please try again.";
}

export default function ParentProfilePage() {
  const [profile, setProfile] = useState<ParentProfileOut | null>(null);
  // The uploaded photo as a blob: URL (null: none, or not loaded yet).
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // The page opens read-only; "Edit profile" switches the fields to inputs.
  const [editing, setEditing] = useState(false);
  const firstInput = useRef<HTMLInputElement>(null);

  // "Give link to parent": POST /api/families/{familyId}/members/{membershipId}/invite
  const [parentMember, setParentMember] = useState<MemberOut | null>(null);
  const [membersLoaded, setMembersLoaded] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);
  const [inviteErr, setInviteErr] = useState<string | null>(null);
  // No Parent member yet: "Give link to parent" first asks for the parent's mobile number and adds them.
  const [askEmail, setAskEmail] = useState(false);
  const [parentEmail, setParentEmail] = useState(""); // holds the mobile number
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyErr, setCopyErr] = useState<string | null>(null);

  // Preview-only settings: there are no backend fields for these yet.
  const [voiceSpeed, setVoiceSpeed] = useState(VOICE_SPEEDS[0]);
  const [access, setAccess] = useState<string[]>(ACCESSIBILITY);

  // Profile tabs: null = the signed-in user's own profile; otherwise a parent's care profile id.
  const [selectedCareProfileId, setSelectedCareProfileId] = useState<string | null>(null);
  const [parentTabs, setParentTabs] = useState<
    Pick<DashboardParentOut, "care_profile_id" | "display_name" | "relationship">[]
  >([]);
  const [ownLabel, setOwnLabel] = useState("My profile");
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getProfile(), families.list().catch(() => [])])
      .then(([p, fams]) => {
        if (!active) return;
        setProfile(p);
        setForm(toForm(p));
        setFamilyId(fams[0]?.id ?? null);
        setOwnLabel(p.parent_full_name?.trim() || "My profile");
      })
      .catch((err: unknown) => {
        if (active) setError(errorText(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Parents in this family, one tab each.
  useEffect(() => {
    if (!familyId) return;
    let active = true;
    getFamilyDashboard(familyId)
      .then((d) => {
        if (active)
          setParentTabs(
            d.parents.map((p) => ({
              care_profile_id: p.care_profile_id,
              display_name: p.display_name,
              relationship: p.relationship,
            })),
          );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [familyId]);

  async function handleSelectTab(careProfileId: string | null) {
    if (careProfileId === selectedCareProfileId) return;
    setSelectedCareProfileId(careProfileId);
    setEditing(false);
    setError(null);
    setSaved(false);
    setNotice(null);
    setLoading(true);
    try {
      const p =
        careProfileId && familyId
          ? await getFamilyParentProfile(familyId, careProfileId)
          : await getProfile();
      setProfile(p);
      setForm(toForm(p));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  // Deletes the selected parent's profile after confirmation, then returns to the own profile.
  async function handleDeleteProfile() {
    if (!familyId || !selectedCareProfileId) return;
    if (!window.confirm("Delete this care profile? This cannot be undone.")) return;
    const deletedId = selectedCareProfileId;
    setDeleting(true);
    setError(null);
    setSaved(false);
    setNotice(null);
    try {
      // A child has no account, so the whole care profile goes.
      if (child) await careProfiles.delete(familyId, deletedId);
      else await deleteFamilyParentProfile(familyId, deletedId);
      setParentTabs((prev) => prev.filter((t) => t.care_profile_id !== deletedId));
      await handleSelectTab(null);
      setNotice("Profile deleted.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setDeleting(false);
    }
  }

  // Find the family member who has the Parent role; the invite is sent to them.
  useEffect(() => {
    if (!familyId) return;
    let active = true;
    members
      .list(familyId)
      .then((list) => {
        if (active) setParentMember(list.find((m) => m.role_name.toLowerCase() === "parent") ?? null);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setMembersLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [familyId]);

  // Always enabled: with a Parent member the link goes straight out; without one, ask for their email first.
  function handleGiveLink() {
    if (!familyId) {
      setInviteErr("Create a family first, then you can send a link.");
      return;
    }
    if (parentMember) {
      void sendInvite(parentMember);
    } else {
      setInviteErr(null);
      setParentEmail((cur) => cur || profile?.parent_mobile?.trim() || "");
      setAskEmail(true);
    }
  }

  // The care profile this page is showing: the selected parent tab, or the one matching the own profile's name.
  function currentCareProfileId(): string | null {
    if (selectedCareProfileId) return selectedCareProfileId;
    const name = profile?.parent_full_name?.trim().toLowerCase();
    const matches = parentTabs.filter((t) => name && t.display_name.trim().toLowerCase() === name);
    return matches.length === 1 ? matches[0].care_profile_id : null;
  }

  // Adds the parent as a family member with the Parent role (linked to their care profile), then sends the link.
  // The email box sits inside the page's own <form>, so it is a plain dialog (no nested form):
  // the button and the Enter key call this directly.
  async function handleAddParentAndSend() {
    if (!familyId) return;
    const phone = parentEmail.trim();
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) {
      setInviteErr("Please enter your parent's mobile number, e.g. +91 98765 43210.");
      return;
    }
    setInviting(true);
    setInviteErr(null);
    try {
      const roleList = await roles.list(familyId);
      const parentRole = roleList.find((r) => r.name.toLowerCase() === "parent");
      if (!parentRole) throw new Error("This family has no Parent role.");
      const relationship = profile?.relationship?.trim().toLowerCase() || null;
      const created = await members.create(familyId, {
        phone,
        display_name: profile?.parent_full_name?.trim() || firstName,
        role_id: parentRole.id,
        relationship:
          relationship && PROFILE_RELATIONSHIPS.some((r) => r.toLowerCase() === relationship)
            ? relationship
            : null,
        care_profile_id: currentCareProfileId(),
      });
      setParentMember(created);
      setAskEmail(false);
      setParentEmail("");
      await sendInvite(created);
    } catch (err) {
      setInviteErr(err instanceof Error && !(err instanceof ApiError) ? err.message : errorText(err));
      setInviting(false);
    }
  }

  async function sendInvite(parent: MemberOut) {
    if (!familyId) return;
    setInviting(true);
    setInviteMsg(null);
    setInviteErr(null);
    setInviteLink(null);
    try {
      // The backend replies { sent_to, channels, invite_link }: where the link went and the link itself.
      const res = (await members.invite(familyId, parent.membership_id)) as unknown as {
        email?: string | null;
        sent_to?: string;
        channels?: string[];
        invite_link?: string;
      };
      const who = profile?.parent_full_name?.trim().split(/\s+/)[0] || "your parent";
      setInviteMsg(
        res.channels?.includes("email")
          ? `Link sent to ${who} by email (${res.sent_to ?? parent.email ?? "their email"}).`
          : `Link sent to ${who} on WhatsApp and text message${res.sent_to ? ` (${res.sent_to})` : ""}.`,
      );
      setInviteLink(res.invite_link ?? null);
      setShowLinkDialog(true);
    } catch (err) {
      setInviteErr(errorText(err));
    } finally {
      setInviting(false);
    }
  }

  async function handleCopyLink() {
    if (!inviteLink) return;
    try {
      if (!(await copyText(inviteLink))) throw new Error("copy failed");
      setCopied(true);
      setCopyErr(null);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyErr("Could not copy the link. Please copy it manually.");
    }
  }

  const set = (key: keyof FormState) => (value: string) => {
    setSaved(false);
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const toggleAccess = (item: string) =>
    setAccess((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));

  // Load the uploaded photo for the profile on screen (own profile or the selected parent tab).
  const photoTarget = { familyId, careProfileId: selectedCareProfileId };
  useEffect(() => {
    let active = true;
    let created: string | null = null;
    setPhotoUrl(null);
    if (profile?.has_photo) {
      fetchProfilePhoto({ familyId, careProfileId: selectedCareProfileId })
        .then((url) => {
          created = url;
          if (active) setPhotoUrl(url);
          else if (url) URL.revokeObjectURL(url);
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [profile?.has_photo, familyId, selectedCareProfileId, profile]);

  async function handlePhotoChosen(file: File | undefined) {
    if (!file) return;
    setPhotoBusy(true);
    setPhotoErr(null);
    try {
      const updated = await uploadProfilePhoto(photoTarget, file);
      setProfile(updated);
    } catch (err) {
      setPhotoErr(errorText(err));
    } finally {
      setPhotoBusy(false);
      if (photoInput.current) photoInput.current.value = "";
    }
  }

  async function handleRemovePhoto() {
    if (!window.confirm("Remove this profile picture?")) return;
    setPhotoBusy(true);
    setPhotoErr(null);
    try {
      await removeProfilePhoto(photoTarget);
      setProfile((p) => (p ? { ...p, has_photo: false } : p));
    } catch (err) {
      setPhotoErr(errorText(err));
    } finally {
      setPhotoBusy(false);
    }
  }

  function handleEdit() {
    setError(null);
    setSaved(false);
    setEditing(true);
  }

  function handleCancel() {
    if (profile) setForm(toForm(profile));
    setError(null);
    setSaved(false);
    setEditing(false);
  }

  useEffect(() => {
    if (editing) firstInput.current?.focus();
  }, [editing]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.parent_full_name.trim() || !form.preferred_name.trim() || !form.relationship) {
      setError("Full name, preferred greeting and relationship are required.");
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    // A selected parent's profile is saved through the family route; the own profile keeps the existing calls.
    const save: typeof saveProfileSection =
      selectedCareProfileId && familyId
        ? (section, fields) => saveFamilyParentProfileSection(familyId, selectedCareProfileId, section, fields)
        : saveProfileSection;
    try {
      await save("parent", {
        parent_full_name: orNull(form.parent_full_name),
        preferred_name: orNull(form.preferred_name),
        relationship: orNull(form.relationship),
        preferred_language: orNull(form.preferred_language),
      });
      await save("communication", {
        parent_mobile: orNull(form.parent_mobile),
        can_read: form.can_read === "" ? null : form.can_read === "yes",
      });
      await save("medical", {
        deficiencies: orNull(form.deficiencies),
        notes: orNull(form.notes),
      });
      const updated = await save("care", {
        caregiver_name: orNull(form.caregiver_name),
      });
      setProfile(updated);
      setForm(toForm(updated));
      setSaved(true);
      setEditing(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  const child = isChild(form?.relationship);
  const parentName = profile?.parent_full_name?.trim() || "Your parent";
  const firstName = parentName.split(/\s+/)[0];
  const photoInitials =
    parentName === "Your parent"
      ? "?"
      : parentName
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? "")
          .join("");
  // Uploaded photo first, else the image link from onboarding, else initials.
  const shownPhoto = photoUrl ?? (profile?.profile_picture_url?.trim() || null);
  const greeting = form?.preferred_name.trim() || "there";

  // One form row: an input in edit mode, plain text in view mode.
  const row = (label: string, editor: ReactNode, value: string | null | undefined, muted = false) =>
    editing ? (
      <label className="pp-field">
        {label}
        {editor}
      </label>
    ) : (
      <div className="pp-field">
        <span>{label}</span>
        <span className={`pp-value${!value || muted ? " is-empty" : ""}`}>{value || "Not added"}</span>
      </div>
    );
  const relationshipLabel =
    PROFILE_RELATIONSHIPS.find((o) => o.toLowerCase() === form?.relationship) ?? form?.relationship;
  const languageLabel =
    LANGUAGE_OPTIONS.find((o) => o.value === form?.preferred_language)?.label ?? form?.preferred_language;

  return (
    <WorkspaceLayout familyId={familyId} current="parent-profile" title="Care profile">
        <form
          className={`pp-content${editing ? " is-editing" : ""}`}
          onSubmit={editing ? handleSave : (e) => e.preventDefault()}
        >
          <div className="pp-page-head">
            <div className="pp-head-main">
              <div className="pp-photo">
                <div className="pp-photo-frame">
                  {shownPhoto ? (
                    <img src={shownPhoto} alt={`${parentName}'s profile picture`} className="pp-photo-img" />
                  ) : (
                    <span className="pp-photo-initials" aria-hidden="true">
                      {photoInitials}
                    </span>
                  )}
                </div>
                {editing && (
                  <div className="pp-photo-actions">
                    <input
                      ref={photoInput}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="pp-photo-input"
                      onChange={(e) => void handlePhotoChosen(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      className="pp-btn pp-btn-ghost pp-photo-btn"
                      onClick={() => photoInput.current?.click()}
                      disabled={photoBusy}
                    >
                      {photoBusy ? "Uploading…" : profile?.has_photo ? "Change photo" : "📷 Add photo"}
                    </button>
                    {profile?.has_photo && (
                      <button
                        type="button"
                        className="pp-photo-remove"
                        onClick={() => void handleRemovePhoto()}
                        disabled={photoBusy}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                )}
                {photoErr && (
                  <p role="alert" className="pp-photo-err">
                    {photoErr}
                  </p>
                )}
              </div>
            <div>
              <p className="pp-eyebrow">Care circle · Family workspace</p>
              <h1>Care profile</h1>
              <p className="pp-muted">
                Manage {firstName}'s care profile, preferred voice experience and assigned family contacts.
              </p>
            </div>
            </div>
            <div className="pp-head-actions">
              {familyId && (
                <Link to={`/onboarding/parent?add=1&family=${familyId}`} className="pp-btn pp-btn-ghost pp-btn-link">
                  + Add profile
                </Link>
              )}
              {familyId ? (
                <Link to={`/family/${familyId}/members`} className="pp-btn pp-btn-ghost pp-btn-link">
                  + Add users
                </Link>
              ) : (
                <span
                  className="pp-btn pp-btn-ghost pp-btn-link is-disabled"
                  aria-disabled="true"
                  title="Create a family first to add users"
                >
                  + Add users
                </span>
              )}
              {editing ? (
                <>
                  <button
                    type="button"
                    className="pp-btn pp-btn-ghost pp-save-btn"
                    onClick={handleCancel}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="pp-btn pp-save-btn" disabled={saving}>
                    {saving ? "Saving…" : "Save changes"}
                  </button>
                </>
              ) : (
                <button type="button" className="pp-btn pp-edit-btn" onClick={handleEdit} disabled={!form}>
                  ✎ Edit profile
                </button>
              )}
              {selectedCareProfileId !== null && (
                <button
                  type="button"
                  className="pp-btn pp-delete-btn"
                  onClick={handleDeleteProfile}
                  disabled={deleting || saving}
                >
                  {deleting ? "Deleting…" : "Delete profile"}
                </button>
              )}
            </div>
          </div>

          {loading && <p role="status" className="pp-muted">Loading profile…</p>}
          {error && <p role="alert" className="pp-alert">{error}</p>}
          {saved && <p role="status" className="pp-saved">Changes saved.</p>}
          {notice && <p role="status" className="pp-saved">{notice}</p>}

          {form && (
            <div className="pp-tabs" role="tablist" aria-label="Profiles">
              <button
                type="button"
                role="tab"
                aria-selected={selectedCareProfileId === null}
                className={`pp-tab${selectedCareProfileId === null ? " is-active" : ""}`}
                onClick={() => handleSelectTab(null)}
                disabled={saving}
              >
                {ownLabel}
              </button>
              {/* The first tab already shows the parent described in the own profile. */}
              {parentTabs.filter((t) => t.display_name.trim() !== ownLabel).map((t) => (
                <button
                  key={t.care_profile_id}
                  type="button"
                  role="tab"
                  aria-selected={selectedCareProfileId === t.care_profile_id}
                  className={`pp-tab${selectedCareProfileId === t.care_profile_id ? " is-active" : ""}`}
                  onClick={() => handleSelectTab(t.care_profile_id)}
                  disabled={saving}
                >
                  {t.display_name}
                  {t.relationship ? ` · ${t.relationship}` : ""}
                </button>
              ))}
            </div>
          )}

          {form && (
            <div className="pp-grid">
              <section className="pp-card">
                <div className="pp-card-head">
                  <h2>Personal information</h2>
                  <span className="pp-badge">Care recipient</span>
                </div>

                <div className="pp-fields">
                  {row(
                    "Full name",
                    <input
                      ref={firstInput}
                      required
                      maxLength={120}
                      value={form.parent_full_name}
                      onChange={(e) => set("parent_full_name")(e.target.value)}
                    />,
                    form.parent_full_name,
                  )}
                  {row(
                    "Relationship",
                    <select required value={form.relationship} onChange={(e) => set("relationship")(e.target.value)}>
                      <option value="">Choose…</option>
                      {PROFILE_RELATIONSHIPS.map((opt) => (
                        <option key={opt} value={opt.toLowerCase()}>
                          {opt}
                        </option>
                      ))}
                    </select>,
                    relationshipLabel,
                  )}
                  {row(
                    "Preferred greeting",
                    <input
                      required
                      maxLength={60}
                      value={form.preferred_name}
                      onChange={(e) => set("preferred_name")(e.target.value)}
                    />,
                    form.preferred_name,
                  )}
                  {row("Time zone", <input value="Asia / Kolkata (IST)" disabled />, "Asia / Kolkata (IST)")}
                  {!child && row(
                    "Mobile number",
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={20}
                      value={form.parent_mobile}
                      onChange={(e) => set("parent_mobile")(e.target.value)}
                    />,
                    form.parent_mobile,
                  )}
                  {!child && row("Parent app account", <input value="Not linked yet" disabled />, "Not linked yet", true)}
                  {row(
                    "Preferred language",
                    <select value={form.preferred_language} onChange={(e) => set("preferred_language")(e.target.value)}>
                      <option value="">Choose…</option>
                      {LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>,
                    languageLabel,
                  )}
                  {!child && row(
                    "Can read and write",
                    <select value={form.can_read} onChange={(e) => set("can_read")(e.target.value)}>
                      <option value="">Not sure</option>
                      <option value="yes">Yes</option>
                      <option value="no">No, speak to them instead</option>
                    </select>,
                    { "": "Not sure", yes: "Yes", no: "No, speak to them instead" }[form.can_read],
                  )}
                  {!child && row(
                    "Voice speed",
                    <select value={voiceSpeed} onChange={(e) => setVoiceSpeed(e.target.value)}>
                      {VOICE_SPEEDS.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>,
                    voiceSpeed,
                  )}
                </div>

                {!child && <fieldset className="pp-access">
                  <legend>Accessibility preferences</legend>
                  {editing ? (
                    ACCESSIBILITY.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={`pp-chip${access.includes(item) ? " is-on" : ""}`}
                        aria-pressed={access.includes(item)}
                        onClick={() => toggleAccess(item)}
                      >
                        {access.includes(item) ? "✓ " : ""}
                        {item}
                      </button>
                    ))
                  ) : access.length === 0 ? (
                    <span className="pp-value is-empty">None selected</span>
                  ) : (
                    access.map((item) => (
                      <span key={item} className="pp-chip is-on is-static">
                        ✓ {item}
                      </span>
                    ))
                  )}
                </fieldset>}
                {editing && !child && (
                  <p className="pp-hint">Voice speed and accessibility preferences are a preview and are not saved yet.</p>
                )}

                <hr className="pp-divider" />

                <h2 className="pp-subhead">Assigned family contacts</h2>
                <div className="pp-fields">
                  {row(
                    "Primary contact",
                    <input
                      maxLength={120}
                      placeholder="Caregiver name"
                      value={form.caregiver_name}
                      onChange={(e) => set("caregiver_name")(e.target.value)}
                    />,
                    form.caregiver_name,
                  )}
                  {row("Secondary contact", <input value="Not assigned" disabled />, "Not assigned", true)}
                </div>

                <hr className="pp-divider" />

                <h2 className="pp-subhead">Health deficiencies</h2>
                <div className="pp-fields">
                  {row(
                    "Deficiencies",
                    <textarea
                      maxLength={500}
                      placeholder="e.g. calcium, sugar problems, other deficiencies"
                      value={form.deficiencies}
                      onChange={(e) => set("deficiencies")(e.target.value)}
                    />,
                    form.deficiencies,
                  )}
                  {row(
                    "Notes",
                    <textarea
                      maxLength={500}
                      placeholder="Any other notes about health"
                      value={form.notes}
                      onChange={(e) => set("notes")(e.target.value)}
                    />,
                    form.notes,
                  )}
                </div>
              </section>

              {!child && <div className="pp-side">
                <section className="pp-card">
                  <div className="pp-card-head">
                    <h2>Parent experience preview</h2>
                    <span className="pp-badge">Enabled</span>
                  </div>
                  <div className="pp-preview">
                    <span className="pp-preview-icon" aria-hidden="true">◉</span>
                    <p className="pp-preview-hello">Hello {greeting}</p>
                    <p className="pp-muted">Your care reminders are ready.</p>
                    <span className="pp-preview-btn" aria-hidden="true">🎙 Talk to CareCircle</span>
                  </div>
                </section>

                <section className="pp-card">
                  <h2>Linked device</h2>
                  <div className="pp-device">
                    <span className="pp-device-icon" aria-hidden="true">▣</span>
                    <div>
                      <div className="pp-person-name">No device linked yet</div>
                      <div className="pp-person-sub">
                        Send {firstName} a sign-in link to open CareCircle on their phone
                      </div>
                    </div>
                  </div>
                  <div className="pp-access-row">
                    <span className="pp-muted">Parent participant access</span>
                    {/* Parent access is on by default; after a link is sent the badge says so. */}
                    <span className="pp-badge">{inviteMsg ? "Invite sent" : "Enabled"}</span>
                  </div>

                  <div className="pp-invite">
                    <button
                      type="button"
                      className="pp-btn pp-invite-btn"
                      onClick={handleGiveLink}
                      disabled={inviting}
                    >
                      {inviting ? "Sending link…" : inviteMsg ? "Send link again" : "Give link to parent"}
                    </button>
                    {inviteMsg && (
                      <p role="status" className="pp-invite-ok">
                        ✓ {inviteMsg}
                      </p>
                    )}
                    {inviteErr && (
                      <p role="alert" className="pp-invite-err">
                        {inviteErr}
                      </p>
                    )}
                    {showLinkDialog && (
                      <div
                        className="pp-dialog-overlay"
                        onClick={() => {
                          setShowLinkDialog(false);
                          setCopied(false);
                        }}
                      >
                        <div
                          className="pp-dialog"
                          role="dialog"
                          aria-modal="true"
                          aria-labelledby="pp-dialog-title"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="pp-sent-icon" aria-hidden="true">
                            ✓
                          </div>
                          <h3 id="pp-dialog-title">Link sent</h3>
                          <p>Message sent in WhatsApp and text message.</p>
                          {inviteLink && (
                            <p className="pp-sent-link" title={inviteLink}>
                              {inviteLink}
                            </p>
                          )}
                          <button
                            type="button"
                            className="pp-btn"
                            onClick={handleCopyLink}
                            disabled={!inviteLink}
                          >
                            {copied ? "✓ Link copied" : "Copy link"}
                          </button>
                          <button
                            type="button"
                            className="pp-btn pp-btn-ghost"
                            onClick={() => {
                              setShowLinkDialog(false);
                              setCopied(false);
                            }}
                          >
                            Done
                          </button>
                          {copyErr && (
                            <p role="alert" className="pp-invite-err">
                              {copyErr}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                    {!familyId && !loading && (
                      <p className="pp-invite-hint">Create a family first to send {firstName} a link.</p>
                    )}
                    {askEmail && (
                      <div className="pp-dialog-overlay" onClick={() => !inviting && setAskEmail(false)}>
                        <div
                          className="pp-dialog pp-dialog-stack"
                          role="dialog"
                          aria-modal="true"
                          aria-labelledby="pp-email-title"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <h3 id="pp-email-title">Send {firstName} a sign-in link</h3>
                          <p>
                            Enter {firstName}'s mobile number. We'll add them to your family as a Parent and send
                            the link on WhatsApp and text message.
                          </p>
                          <input
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            className="pp-input"
                            value={parentEmail}
                            onChange={(e) => setParentEmail(e.target.value)}
                            placeholder="+91 98765 43210"
                            aria-label={`${firstName}'s mobile number`}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault(); // never submit the page's form
                                void handleAddParentAndSend();
                              }
                            }}
                          />
                          {inviteErr && (
                            <p role="alert" className="pp-invite-err">
                              {inviteErr}
                            </p>
                          )}
                          <button
                            type="button"
                            className="pp-btn"
                            disabled={inviting}
                            onClick={() => void handleAddParentAndSend()}
                          >
                            {inviting ? "Sending link…" : "Add and send link"}
                          </button>
                          <button
                            type="button"
                            className="pp-btn pp-btn-ghost"
                            onClick={() => setAskEmail(false)}
                            disabled={inviting}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              </div>}
            </div>
          )}

          {/* Phones: Cancel / Save sit in a bar pinned to the bottom of the screen. */}
          {form && editing && (
            <div className="pp-bottom-actions">
              {(saved || error) && (
                <p className={`pp-bottom-status${error ? " is-error" : ""}`} aria-hidden="true">
                  {error ?? "✓ Changes saved."}
                </p>
              )}
              <button type="button" className="pp-btn pp-btn-ghost" onClick={handleCancel} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="pp-btn" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          )}
        </form>
    </WorkspaceLayout>
  );
}
