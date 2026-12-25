// The profile control in the header: which profile is open, a way to switch, and the actions
// (save, save as, rename, delete, export, import, start from the example). Dialogs are drawn
// in the page; the browser's own alert/confirm boxes are never used.
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, UserRound } from "lucide-react";
import { C, CHROME, FONTS, ON, inputStyle, tint } from "../components/theme.js";
import { WhereFrom } from "../components/provenance/index.jsx";
import { EXAMPLE_PARAM_IDS, EXAMPLE_PROFILE_ID, SAMPLE_ABROAD_PROFILE_ID } from "./builtin.js";
import { MAX_PROFILE_NAME } from "./profileFile.js";
import { nameProblem } from "./useProfiles.js";

export const PRIVACY_NOTE = "Saved profiles stay in this browser on this device. Nothing is sent anywhere. Export a file to keep a profile or move it to another device.";
export const NO_STORAGE_NOTE = "This browser is not letting the app store anything, so a profile lasts only until you close the page. Export a file to keep it.";

const btn = {
  display: "block", width: "100%", textAlign: "left", padding: "8px 10px", border: "none", borderRadius: 7,
  background: "transparent", color: C.ink, fontSize: 13.5, fontFamily: FONTS.body, cursor: "pointer",
};
const actionBtn = {
  padding: "8px 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: C.panel, color: C.ink,
  fontSize: 13, fontWeight: 600, fontFamily: FONTS.body, cursor: "pointer",
};
const primaryBtn = { ...actionBtn, background: C.brass, color: ON.accent, border: `1px solid ${C.brass}` };

/**
 * A dialog drawn in the page. Focus moves into it, Tab stays inside it, Escape closes it, and
 * focus returns to where it was when it closes.
 */
export function Dialog({ title, children, onClose }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const before = document.activeElement;
    const el = ref.current;
    const first = el?.querySelector("[data-autofocus]") ?? el?.querySelector("button, input");
    first?.focus();
    return () => { if (before && typeof before.focus === "function") before.focus(); };
  }, []);
  const onKeyDown = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab") return;
    const items = [...ref.current.querySelectorAll("button, input, a[href]")].filter((n) => !n.disabled);
    if (items.length === 0) return;
    const firstEl = items[0];
    const lastEl = items[items.length - 1];
    if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
  };
  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: tint(C.ink, 45) }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}
        style={{ width: "min(92vw, 420px)", background: C.panel, color: C.ink, border: `1px solid ${C.line}`, borderRadius: 14, padding: "18px 18px 16px", fontFamily: FONTS.body, boxShadow: `0 12px 40px ${tint(C.ink, 30)}` }}>
        <h2 id={titleId} style={{ margin: "0 0 8px", fontFamily: FONTS.serif, fontWeight: 500, fontSize: 21 }}>{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function ConfirmDialog({ title, body, confirmLabel, onConfirm, onClose }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p style={{ margin: "0 0 16px", fontSize: 14, lineHeight: 1.55, color: C.inkSoft }}>{body}</p>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <button type="button" data-autofocus style={actionBtn} onClick={onClose}>Cancel</button>
        <button type="button" style={primaryBtn} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Dialog>
  );
}

function NameDialog({ title, intro, initial, confirmLabel, check, onSubmit, onClose }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState(null);
  const inputId = useId();
  const errId = useId();
  const submit = (e) => {
    e.preventDefault();
    const problem = check(name) ?? onSubmit(name);
    if (problem) setError(problem);
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit}>
        {intro && <p style={{ margin: "0 0 12px", fontSize: 13.5, lineHeight: 1.55, color: C.inkSoft }}>{intro}</p>}
        <label htmlFor={inputId} style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Profile name</label>
        <input id={inputId} data-autofocus type="text" value={name} maxLength={MAX_PROFILE_NAME} autoComplete="off"
          aria-invalid={error ? "true" : undefined} aria-describedby={error ? errId : undefined}
          onChange={(e) => { setName(e.target.value); setError(null); }}
          style={{ ...inputStyle, fontFamily: FONTS.body }} />
        {error && <p id={errId} role="alert" style={{ margin: "8px 0 0", fontSize: 13, color: C.clay }}>{error}</p>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 16 }}>
          <button type="button" style={actionBtn} onClick={onClose}>Cancel</button>
          <button type="submit" style={primaryBtn}>{confirmLabel}</button>
        </div>
      </form>
    </Dialog>
  );
}

/** Read a chosen file as text. Works where File.text() is missing. */
const readFileText = (file) =>
  typeof file.text === "function"
    ? file.text()
    : new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result ?? ""));
        r.onerror = () => reject(r.error);
        r.readAsText(file);
      });

/**
 * @param {{ profiles: ReturnType<typeof import("./useProfiles.js").useProfiles>, compact?: boolean }} props
 */
export function ProfileControl({ profiles, compact = false }) {
  const { builtins, stored, current, dirty } = profiles;
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState(null); // { type, ... }
  const panelId = useId();
  const wrapRef = useRef(null);
  const fileRef = useRef(null);
  const buttonRef = useRef(null);

  // Close the panel on a click outside it or on Escape.
  useEffect(() => {
    // While a dialog is up it owns clicks and Escape; the menu stays as it is behind it.
    if (!open || dialog) return undefined;
    const onDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") { setOpen(false); buttonRef.current?.focus(); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, dialog]);

  const closeAll = () => { setDialog(null); setOpen(false); };

  // On a narrow phone the menu is pinned across the screen just under the button (see the
  // .nn-profile-panel rule in RetirementCalculator.jsx); this is where "just under" is.
  const [panelTop, setPanelTop] = useState(64);
  const toggle = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect && rect.bottom > 0) setPanelTop(Math.round(rect.bottom + 6));
    setOpen((o) => !o);
  };

  // Anything that replaces what is on screen asks first when there are unsaved changes.
  const guard = (what, run) => {
    if (!dirty) { run(); return; }
    setDialog({
      type: "confirm", title: "Leave your changes?", confirmLabel: "Leave without saving",
      body: `You changed "${current.name}" and have not saved it. ${what} will replace what is on screen. To keep your changes, cancel and choose "Save" or "Save as" first.`,
      run,
    });
  };

  const openProfile = (id, name) => guard(`Opening "${name}"`, () => { profiles.open(id); closeAll(); });
  const isUser = current.kind === "user";

  const onSave = () => {
    if (isUser) { profiles.save(); setOpen(false); return; }
    setDialog({ type: "saveAs" });
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    let text = "";
    try { text = await readFileText(file); } catch { text = ""; }
    guard("Opening the file", () => { profiles.importText(text); closeAll(); });
  };

  const label = `${current.name}${dirty ? " (edited)" : ""}`;
  const groupTitle = { fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase", color: C.mut, fontWeight: 700, margin: "10px 10px 4px" };

  return (
    <div ref={wrapRef} style={{ position: "relative", flexShrink: 0, alignSelf: compact ? "center" : "flex-start" }}>
      <button ref={buttonRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        aria-label={`Profile: ${label}. Open the profile menu`}
        onClick={toggle}
        className="nn-profile-btn"
        style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 36, maxWidth: compact ? 170 : 250, padding: "0 10px", cursor: "pointer",
          color: CHROME.headerInk, background: tint(CHROME.headerInk, 8), border: `1px solid ${tint(CHROME.headerInk, 25)}`, borderRadius: 9,
          fontFamily: FONTS.body, fontSize: 13, fontWeight: 600 }}>
        <UserRound size={15} strokeWidth={1.75} aria-hidden="true" style={{ flexShrink: 0 }} />
        <span className="nn-profile-name" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{current.name}</span>
        {dirty && (
          <span aria-hidden="true" title="You have changes that are not saved" style={{ flexShrink: 0, color: CHROME.headerAccent, fontWeight: 700 }}>
            <span className="nn-profile-edited-long">· edited</span><span className="nn-profile-edited-short">•</span>
          </span>
        )}
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" style={{ flexShrink: 0 }} />
      </button>

      {open && (
        <div id={panelId} role="dialog" aria-label="Profiles" className="nn-profile-panel"
          style={{ "--nn-profile-top": `${panelTop}px`, position: "absolute", top: 42, right: 0, zIndex: 60, width: "min(92vw, 340px)", maxHeight: "min(78vh, 620px)", overflowY: "auto",
            background: C.panel, color: C.ink, border: `1px solid ${C.line}`, borderRadius: 12, padding: 8, fontFamily: FONTS.body,
            boxShadow: `0 10px 30px ${tint(C.ink, 25)}` }}>
          <div style={{ padding: "6px 10px 8px", borderBottom: `1px solid ${C.line}` }}>
            <div style={{ fontSize: 11, color: C.mut }}>Open now</div>
            <div style={{ fontSize: 14.5, fontWeight: 700 }}>{current.name}</div>
            <div style={{ fontSize: 12, color: dirty ? C.clay : C.mut, marginTop: 2 }}>
              {dirty ? "You have changes that are not saved." : isUser ? "All changes saved." : "A built-in profile. Saving makes your own copy."}
            </div>
          </div>

          <div style={groupTitle} id={`${panelId}-b`}>Built in</div>
          <div role="group" aria-labelledby={`${panelId}-b`}>
            {builtins.map((p) => (
              <button key={p.id} type="button" style={{ ...btn, fontWeight: p.id === current.id ? 700 : 400 }}
                aria-current={p.id === current.id ? "true" : undefined}
                onClick={() => openProfile(p.id, p.name)}>
                {p.id === EXAMPLE_PROFILE_ID ? "Start from the example" : `Open "${p.name}"`}
                <span style={{ display: "block", fontSize: 11.5, color: C.mut, fontWeight: 400, lineHeight: 1.45, marginTop: 2 }}>{p.description}</span>
              </button>
            ))}
          </div>

          <div style={groupTitle} id={`${panelId}-s`}>Saved on this device</div>
          <div role="group" aria-labelledby={`${panelId}-s`}>
            {stored.length === 0 && <div style={{ padding: "2px 10px 6px", fontSize: 12.5, color: C.mut }}>None yet. Use "Save as" to keep your own.</div>}
            {stored.map((p) => (
              <button key={p.id} type="button" style={{ ...btn, fontWeight: p.id === current.id ? 700 : 400 }}
                aria-current={p.id === current.id ? "true" : undefined}
                onClick={() => openProfile(p.id, p.name)}>
                Open "{p.name}"
              </button>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, padding: "10px 6px 6px", borderTop: `1px solid ${C.line}`, marginTop: 8 }}>
            <button type="button" style={primaryBtn} onClick={onSave}>Save</button>
            <button type="button" style={actionBtn} onClick={() => setDialog({ type: "saveAs" })}>Save as…</button>
            <button type="button" style={{ ...actionBtn, opacity: isUser ? 1 : 0.5 }} disabled={!isUser} onClick={() => setDialog({ type: "rename" })}>Rename</button>
            <button type="button" style={{ ...actionBtn, opacity: isUser ? 1 : 0.5 }} disabled={!isUser} onClick={() => setDialog({ type: "delete" })}>Delete</button>
            <button type="button" style={actionBtn} onClick={() => { profiles.exportFile(); setOpen(false); }}>Export file</button>
            <button type="button" style={actionBtn} onClick={() => fileRef.current?.click()}>Import file</button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Choose a profile file to import" onChange={onFile}
            style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", border: 0 }} tabIndex={-1} />

          <p style={{ margin: "6px 10px 6px", fontSize: 11.5, lineHeight: 1.5, color: C.mut }}>
            {profiles.storageAvailable ? PRIVACY_NOTE : NO_STORAGE_NOTE}
          </p>
        </div>
      )}

      {dialog?.type === "confirm" && (
        <ConfirmDialog title={dialog.title} body={dialog.body} confirmLabel={dialog.confirmLabel}
          onConfirm={() => { const run = dialog.run; setDialog(null); run(); }} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === "saveAs" && (
        <NameDialog title="Save as a new profile" confirmLabel="Save"
          intro={profiles.storageAvailable ? "Your profile is kept in this browser on this device." : NO_STORAGE_NOTE}
          initial={isUser ? `${current.name} copy`.slice(0, MAX_PROFILE_NAME) : "My plan"}
          check={(n) => nameProblem(n, stored)}
          onSubmit={(n) => { const problem = profiles.saveAs(n); if (!problem) closeAll(); return problem; }}
          onClose={() => setDialog(null)} />
      )}
      {dialog?.type === "rename" && (
        <NameDialog title="Rename this profile" confirmLabel="Rename" initial={current.name}
          check={(n) => nameProblem(n, stored, current.id)}
          onSubmit={(n) => { const problem = profiles.rename(n); if (!problem) closeAll(); return problem; }}
          onClose={() => setDialog(null)} />
      )}
      {dialog?.type === "delete" && (
        <ConfirmDialog title="Delete this profile?" confirmLabel="Delete"
          body={`"${current.name}" will be removed from this browser. This cannot be undone. If you want a copy, cancel and choose "Export file" first.`}
          onConfirm={() => { profiles.remove(); closeAll(); }} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}

/**
 * The line under the header that says what the user is looking at: the example, the sample, or
 * their own profile, plus any message from the last profile action.
 */
export function ProfileNote({ profiles }) {
  const { current, message, dirty } = profiles;
  const box = { margin: "0 0 14px", padding: "10px 14px", borderRadius: 10, fontSize: 13.5, lineHeight: 1.55, color: C.inkSoft, background: CHROME.surface2, border: `1px solid ${C.line}` };
  return (
    <>
      {/* Shown only on narrow phones, where the header button has no room for the name. */}
      <div className="nn-profile-strip" data-testid="profile-strip" style={{ margin: "0 0 10px", fontSize: 12.5, color: C.mut }}>
        Profile: <b style={{ color: C.ink }}>{current.name}</b>{dirty ? " · edited, not saved" : ""}
      </div>
      {current.id === EXAMPLE_PROFILE_ID && (
        <div data-testid="profile-note" style={box}>
          <b style={{ color: C.ink }}>Example household.</b> These starting numbers are an example to learn from, not a typical result and not advice.
          Change any of them to your own, then choose "Save as" in the profile menu to keep your plan on this device.
          <WhereFrom ids={EXAMPLE_PARAM_IDS} label="Where the example's numbers come from" style={{ marginTop: 6 }} />
        </div>
      )}
      {current.id === SAMPLE_ABROAD_PROFILE_ID && (
        <div data-testid="profile-note" style={box}>
          <b style={{ color: C.ink }}>Sample household.</b> A sample couple with two homes who retire abroad, here to show those features at work.
          Change any number, or open the profile menu to start from the simpler example.
        </div>
      )}
      {message && (
        <div role={message.kind === "error" ? "alert" : "status"} data-testid="profile-message"
          style={{ ...box, borderColor: message.kind === "error" ? C.clay : C.line, display: "flex", gap: 10, alignItems: "flex-start" }}>
          <div style={{ flex: 1 }}>
            {message.text}
            {message.details?.length > 0 && (
              <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5 }}>
                {message.details.slice(0, 8).map((d) => <li key={d}>{d}</li>)}
              </ul>
            )}
          </div>
          <button type="button" onClick={profiles.clearMessage} aria-label="Dismiss this message"
            style={{ ...actionBtn, padding: "4px 10px", fontSize: 12 }}>OK</button>
        </div>
      )}
    </>
  );
}
