import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RetirementCalculator from "../../RetirementCalculator.jsx";
import { ReportDocument } from "../report/ReportDocument.jsx";
import { DATA_RELEASED, DATA_VERSION, param } from "../data/registry.js";
import { createMemoryStorage } from "./storage.js";
import { PROFILE_FORMAT, makeProfileRecord, serializeProfile } from "./profileFile.js";
import { makeExamplePlan } from "./builtin.js";
import { NO_STORAGE_NOTE, PRIVACY_NOTE } from "./ProfileControl.jsx";

vi.mock("recharts", () => {
  const Chart = ({ children }) => <div>{children}</div>;
  const Primitive = () => null;
  return {
    ComposedChart: Chart, LineChart: Chart, ResponsiveContainer: Chart, PieChart: Chart,
    Area: Primitive, Line: Primitive, Bar: Primitive, XAxis: Primitive, YAxis: Primitive, CartesianGrid: Primitive,
    Tooltip: Primitive, ReferenceDot: Primitive, ReferenceLine: Primitive, Pie: Primitive, Cell: Primitive,
  };
});

// Everything the app would take from the outside world is passed in: where profiles are kept
// (an in-memory store), the save time, and what happens to an exported file.
const NOW = "2026-12-25T09:30:00.000Z";
function setup({ storage = createMemoryStorage(), ...props } = {}) {
  const download = vi.fn();
  const user = userEvent.setup();
  render(<RetirementCalculator profileStorage={storage} download={download} now={() => NOW} {...props} />);
  return { user, storage, download };
}
const menuButton = () => screen.getByRole("button", { name: /open the profile menu/i });
const openMenu = async (user) => { await user.click(menuButton()); return screen.getByRole("dialog", { name: "Profiles" }); };
const savings = () => screen.getByLabelText(/Combined savings now/);
// Type a new savings figure and leave the box, as a person does before reaching for the menu.
const edit = (value) => { fireEvent.change(savings(), { target: { value: String(value) } }); fireEvent.blur(savings()); };
const savedRecord = (name, plan = makeExamplePlan(), over = {}) => ({ ...makeProfileRecord({ name, plan, savedAt: NOW, appVersion: "1" }), id: "user-1", ...over });
const profileFile = (record, fileName = "profile.json") => new File([serializeProfile(record)], fileName, { type: "application/json" });
const importInput = () => screen.getByLabelText("Choose a profile file to import");

describe("the app opens on the Example household", () => {
  it("names the example in the header and says plainly that it is an example", () => {
    setup();
    expect(menuButton()).toHaveAccessibleName(/Profile: Example household\./);
    const note = screen.getByTestId("profile-note");
    expect(note).toHaveTextContent("Example household.");
    expect(note).toHaveTextContent("not a typical result and not advice");
    expect(note).toHaveTextContent("Change any of them to your own");
  });

  it("starts from the published figures in the registry, not from numbers typed into the screen", () => {
    setup();
    expect(savings()).toHaveValue(param("example.us.median_retirement_account_balance"));
    const pay = param("example.us.median_household_income");
    expect(screen.getByLabelText(/Your annual income/)).toHaveValue(pay / 2);
    expect(screen.getByLabelText(/^Spouse income/)).toHaveValue(pay / 2);
  });

  it("shows where the example's numbers come from", async () => {
    const { user } = setup();
    const note = screen.getByTestId("profile-note");
    await user.click(within(note).getByRole("button", { name: /where the example's numbers come from/i }));
    expect(within(note).getByRole("link", { name: /U\.S\. Census Bureau/ })).toHaveAttribute("href", expect.stringContaining("census.gov"));
    expect(within(note).getByRole("link", { name: /Federal Reserve Board/ })).toHaveAttribute("href", expect.stringContaining("federalreserve.gov"));
    expect(note).toHaveTextContent(/our assumption/i);
  });

  it("always opens on the example, even when profiles were saved on an earlier visit", async () => {
    const storage = createMemoryStorage({ profiles: [savedRecord("Our plan")] });
    const { user } = setup({ storage });
    expect(menuButton()).toHaveAccessibleName(/Profile: Example household\./);
    const menu = await openMenu(user);
    expect(within(menu).getByRole("button", { name: 'Open "Our plan"' })).toBeInTheDocument();
  });
});

describe("the profile menu", () => {
  it("lists the two built-in profiles, the saved ones, the actions, and the privacy note", async () => {
    const { user } = setup();
    const menu = await openMenu(user);
    expect(within(menu).getByRole("button", { name: /^Start from the example/ })).toBeInTheDocument();
    expect(within(menu).getByRole("button", { name: /^Open "Sample: couple retiring abroad"/ })).toBeInTheDocument();
    expect(within(menu).getByText(/None yet/)).toBeInTheDocument();
    for (const name of ["Save", "Save as…", "Rename", "Delete", "Export file", "Import file"]) {
      expect(within(menu).getByRole("button", { name })).toBeInTheDocument();
    }
    // A built-in profile cannot be renamed or deleted.
    expect(within(menu).getByRole("button", { name: "Rename" })).toBeDisabled();
    expect(within(menu).getByRole("button", { name: "Delete" })).toBeDisabled();
    expect(within(menu).getByText(PRIVACY_NOTE)).toBeInTheDocument();
  });

  it("closes on Escape and gives focus back to its button", async () => {
    const { user } = setup();
    await openMenu(user);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Profiles" })).not.toBeInTheDocument();
    expect(menuButton()).toHaveFocus();
  });

  it("opens the sample straight away when nothing was changed", async () => {
    const { user } = setup();
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: /^Open "Sample: couple retiring abroad"/ }));
    expect(menuButton()).toHaveAccessibleName(/Profile: Sample: couple retiring abroad\./);
    expect(screen.getByTestId("profile-note")).toHaveTextContent("Sample household.");
    expect(savings()).toHaveValue(670000);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("unsaved changes", () => {
  it("marks the profile as edited, and asks before replacing what is on screen", async () => {
    const { user } = setup();
    expect(menuButton()).not.toHaveAccessibleName(/edited/);
    edit(200000);
    expect(menuButton()).toHaveAccessibleName(/Profile: Example household \(edited\)\./);

    let menu = await openMenu(user);
    expect(within(menu).getByText("You have changes that are not saved.")).toBeInTheDocument();
    await user.click(within(menu).getByRole("button", { name: /^Open "Sample: couple retiring abroad"/ }));
    const ask = screen.getByRole("dialog", { name: "Leave your changes?" });
    expect(ask).toHaveTextContent('You changed "Example household" and have not saved it.');
    expect(within(ask).getByRole("button", { name: "Cancel" })).toHaveFocus();

    // Cancel keeps the edit.
    await user.click(within(ask).getByRole("button", { name: "Cancel" }));
    expect(savings()).toHaveValue(200000);
    expect(menuButton()).toHaveAccessibleName(/Example household \(edited\)/);

    // Confirm replaces it.
    menu = screen.getByRole("dialog", { name: "Profiles" });
    await user.click(within(menu).getByRole("button", { name: /^Open "Sample: couple retiring abroad"/ }));
    await user.click(within(screen.getByRole("dialog", { name: "Leave your changes?" })).getByRole("button", { name: "Leave without saving" }));
    expect(savings()).toHaveValue(670000);
    expect(menuButton()).toHaveAccessibleName(/Profile: Sample: couple retiring abroad\./);
  });

  it("also names the profile in the line shown on narrow phones, where the button has no room for it", () => {
    setup();
    expect(screen.getByTestId("profile-strip")).toHaveTextContent(/^Profile: Example household$/);
    edit(42);
    expect(screen.getByTestId("profile-strip")).toHaveTextContent("Profile: Example household · edited, not saved");
  });

  it("is no longer marked once the change is undone", () => {
    setup();
    const before = Number(savings().value);
    edit(before + 1);
    expect(menuButton()).toHaveAccessibleName(/edited/);
    edit(before);
    expect(menuButton()).not.toHaveAccessibleName(/edited/);
  });

  it("closes a dialog on Escape without doing anything", async () => {
    const { user } = setup();
    edit(1);
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: /^Open "Sample/ }));
    expect(screen.getByRole("dialog", { name: "Leave your changes?" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Leave your changes?" })).not.toBeInTheDocument();
    expect(savings()).toHaveValue(1);
  });

  it("never uses the browser's own alert or confirm boxes", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const confirmSpy = vi.spyOn(window, "confirm").mockImplementation(() => true);
    const { user } = setup();
    edit(5);
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: /^Open "Sample/ }));
    await user.click(screen.getByRole("button", { name: "Leave without saving" }));
    expect(alertSpy).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
    confirmSpy.mockRestore();
  });
});

describe("saving a profile on this device", () => {
  async function saveAs(user, name) {
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Save as…" }));
    const dlg = screen.getByRole("dialog", { name: "Save as a new profile" });
    const input = within(dlg).getByLabelText("Profile name");
    await user.clear(input);
    if (name) await user.type(input, name);
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    return dlg;
  }

  it("saves the plan on screen under a name, stamped with the data version and the save time", async () => {
    const { user, storage } = setup();
    edit(250000);
    await saveAs(user, "Our plan");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(menuButton()).toHaveAccessibleName(/Profile: Our plan\. /);
    expect(screen.getByRole("status")).toHaveTextContent('Saved "Our plan" in this browser.');
    const { profiles } = storage.load();
    expect(profiles).toHaveLength(1);
    expect(profiles[0]).toMatchObject({ id: "user-1", name: "Our plan", format: PROFILE_FORMAT, dataVersion: DATA_VERSION, savedAt: NOW });
    expect(profiles[0].plan.savings).toBe(250000);
    // The example note is gone: this is the user's own profile now.
    expect(screen.queryByTestId("profile-note")).not.toBeInTheDocument();
  });

  it("refuses an empty name, a built-in name and a name already used", async () => {
    const storage = createMemoryStorage({ profiles: [savedRecord("Our plan")] });
    const { user } = setup({ storage });
    let dlg = await saveAs(user, "");
    expect(within(dlg).getByRole("alert")).toHaveTextContent("Give the profile a name.");
    const input = within(dlg).getByLabelText("Profile name");
    await user.type(input, "example household");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    expect(within(dlg).getByRole("alert")).toHaveTextContent("built-in profile");
    await user.clear(input);
    await user.type(input, "OUR PLAN");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    expect(within(dlg).getByRole("alert")).toHaveTextContent("already have a profile with that name");
    expect(storage.load().profiles).toHaveLength(1);
  });

  it('"Save" on a built-in profile asks for a name; on your own profile it saves in place', async () => {
    const { user, storage } = setup();
    let menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Save" }));
    const dlg = screen.getByRole("dialog", { name: "Save as a new profile" });
    await user.clear(within(dlg).getByLabelText("Profile name"));
    await user.type(within(dlg).getByLabelText("Profile name"), "Mine");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    expect(storage.load().profiles.map((p) => p.name)).toEqual(["Mine"]);

    edit(123456);
    expect(menuButton()).toHaveAccessibleName(/Mine \(edited\)/);
    menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(menuButton()).toHaveAccessibleName(/Profile: Mine\. /);
    expect(storage.load().profiles).toHaveLength(1);
    expect(storage.load().profiles[0].plan.savings).toBe(123456);
  });

  it("renames and deletes your own profile, asking before it deletes", async () => {
    const storage = createMemoryStorage({ profiles: [savedRecord("Our plan")] });
    const { user } = setup({ storage });
    let menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: 'Open "Our plan"' }));
    expect(menuButton()).toHaveAccessibleName(/Profile: Our plan\. /);

    menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Rename" }));
    const ren = screen.getByRole("dialog", { name: "Rename this profile" });
    const input = within(ren).getByLabelText("Profile name");
    expect(input).toHaveValue("Our plan");
    await user.clear(input);
    await user.type(input, "Plan B");
    await user.click(within(ren).getByRole("button", { name: "Rename" }));
    expect(menuButton()).toHaveAccessibleName(/Profile: Plan B\. /);
    expect(storage.load().profiles[0].name).toBe("Plan B");

    menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Delete" }));
    const del = screen.getByRole("dialog", { name: "Delete this profile?" });
    expect(del).toHaveTextContent('"Plan B" will be removed from this browser. This cannot be undone.');
    await user.click(within(del).getByRole("button", { name: "Cancel" }));
    expect(storage.load().profiles).toHaveLength(1);

    await user.click(within(screen.getByRole("dialog", { name: "Profiles" })).getByRole("button", { name: "Delete" }));
    await user.click(within(screen.getByRole("dialog", { name: "Delete this profile?" })).getByRole("button", { name: "Delete" }));
    expect(storage.load().profiles).toEqual([]);
    expect(menuButton()).toHaveAccessibleName(/Profile: Example household\./);
    expect(screen.getByRole("status")).toHaveTextContent('Deleted "Plan B". You are back on the example household.');
  });

  it("makes a second copy with \"Save as\" (duplicate) and can switch between the two", async () => {
    const storage = createMemoryStorage({ profiles: [savedRecord("Our plan", { ...makeExamplePlan(), savings: 111 })] });
    const { user } = setup({ storage });
    let menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: 'Open "Our plan"' }));
    menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Save as…" }));
    const dlg = screen.getByRole("dialog", { name: "Save as a new profile" });
    expect(within(dlg).getByLabelText("Profile name")).toHaveValue("Our plan copy");
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    expect(storage.load().profiles.map((p) => [p.id, p.name])).toEqual([["user-1", "Our plan"], ["user-2", "Our plan copy"]]);
    edit(222);
    menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Save" }));
    menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: 'Open "Our plan"' }));
    expect(savings()).toHaveValue(111);
  });

  it("says so when a saved profile was made with older data, and leaves the answers alone", async () => {
    const storage = createMemoryStorage({ profiles: [savedRecord("Old one", { ...makeExamplePlan(), savings: 99000 }, { dataVersion: "2026.1" })] });
    const { user } = setup({ storage });
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: 'Open "Old one"' }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved with data version 2026.1; the numbers behind the plan have been updated since.");
    expect(savings()).toHaveValue(99000);
    expect(menuButton()).not.toHaveAccessibleName(/edited/);
  });

  it("leaves out stored entries it cannot read, and keeps the rest", async () => {
    const storage = createMemoryStorage({ profiles: [{ junk: true }, savedRecord("Good one"), "text"] });
    const { user } = setup({ storage });
    const menu = await openMenu(user);
    expect(within(menu).getByRole("button", { name: 'Open "Good one"' })).toBeInTheDocument();
    expect(within(menu).getAllByRole("button", { name: /^Open "/ })).toHaveLength(2); // the sample and "Good one"
  });
});

describe("when the browser will not store anything", () => {
  it("keeps working, and says the profile lasts only until the page closes", async () => {
    const storage = createMemoryStorage(null, { available: false });
    const { user } = setup({ storage });
    const menu = await openMenu(user);
    expect(within(menu).getByText(NO_STORAGE_NOTE)).toBeInTheDocument();
    await user.click(within(menu).getByRole("button", { name: "Save as…" }));
    const dlg = screen.getByRole("dialog", { name: "Save as a new profile" });
    expect(dlg).toHaveTextContent(NO_STORAGE_NOTE);
    await user.click(within(dlg).getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toHaveTextContent("This browser would not store the profile");
    expect(menuButton()).toHaveAccessibleName(/Profile: My plan\. /);
  });

  it("says so when a write fails part-way (for example a full store)", async () => {
    const storage = { available: true, load: () => ({ profiles: [] }), save: () => false };
    const { user } = setup({ storage });
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Save as…" }));
    await user.click(within(screen.getByRole("dialog", { name: "Save as a new profile" })).getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toHaveTextContent('Use "Export file" to keep it.');
  });
});

describe("export and import", () => {
  it("exports the plan on screen as a file stamped with the data version", async () => {
    const { user, download } = setup();
    edit(300000);
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Export file" }));
    expect(download).toHaveBeenCalledTimes(1);
    const [fileName, text] = download.mock.calls[0];
    expect(fileName).toBe("nest-and-next-example-household.json");
    const file = JSON.parse(text);
    expect(file).toMatchObject({ format: PROFILE_FORMAT, formatVersion: 1, name: "Example household", savedAt: NOW, dataVersion: DATA_VERSION });
    expect(file.plan.savings).toBe(300000);
    expect(screen.getByRole("status")).toHaveTextContent('Made the file "nest-and-next-example-household.json".');
  });

  it("imports a profile file: opens it and keeps it on this device", async () => {
    const { user, storage } = setup();
    await openMenu(user);
    await user.upload(importInput(), profileFile(savedRecord("From my laptop", { ...makeExamplePlan(), savings: 444000 })));
    await waitFor(() => expect(menuButton()).toHaveAccessibleName(/Profile: From my laptop\. /));
    expect(savings()).toHaveValue(444000);
    expect(screen.getByRole("status")).toHaveTextContent('Opened "From my laptop" from the file.');
    expect(storage.load().profiles.map((p) => p.name)).toEqual(["From my laptop"]);
  });

  it("tells the user when an imported profile was saved with older data", async () => {
    const { user } = setup();
    await openMenu(user);
    await user.upload(importInput(), profileFile(savedRecord("Older", makeExamplePlan(), { dataVersion: "2026.2" })));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved with data version 2026.2; the numbers behind the plan have been updated since."));
  });

  it("gives an imported profile a new name when the name is taken", async () => {
    const storage = createMemoryStorage({ profiles: [savedRecord("Our plan")] });
    const { user } = setup({ storage });
    await openMenu(user);
    await user.upload(importInput(), profileFile(savedRecord("Our plan")));
    await waitFor(() => expect(menuButton()).toHaveAccessibleName(/Profile: Our plan \(2\)\. /));
    expect(storage.load().profiles.map((p) => p.id)).toEqual(["user-1", "user-2"]);
  });

  it("refuses a file that is not a profile and changes nothing", async () => {
    const { user, storage } = setup();
    const before = savings().value;
    await openMenu(user);
    await user.upload(importInput(), new File(["{\"hello\":1}"], "x.json", { type: "application/json" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("This is not a Nest & Next profile file."));
    expect(savings()).toHaveValue(Number(before));
    expect(menuButton()).toHaveAccessibleName(/Profile: Example household\./);
    expect(storage.load().profiles).toEqual([]);
  });

  it("reports values in a file it could not use, and loads the rest", async () => {
    const { user } = setup();
    const bad = savedRecord("Hand edited");
    bad.plan = { ...bad.plan, savings: 77000, retireLoc: "Atlantis", evil: "<img src=x onerror=alert(1)>" };
    await openMenu(user);
    await user.upload(importInput(), profileFile(bad));
    await waitFor(() => expect(menuButton()).toHaveAccessibleName(/Hand edited/));
    const msg = screen.getByTestId("profile-message");
    expect(msg).toHaveTextContent("1 value in the file could not be used and took the example's value instead.");
    expect(msg).toHaveTextContent('"retireLoc" had a value this app does not know');
    expect(savings()).toHaveValue(77000);
    expect(document.querySelector("img[src='x']")).toBeNull();
  });

  it("asks before an import replaces unsaved changes", async () => {
    const { user } = setup();
    edit(5);
    await openMenu(user);
    await user.upload(importInput(), profileFile(savedRecord("Incoming")));
    const ask = await screen.findByRole("dialog", { name: "Leave your changes?" });
    await user.click(within(ask).getByRole("button", { name: "Cancel" }));
    expect(savings()).toHaveValue(5);
    expect(menuButton()).toHaveAccessibleName(/Example household \(edited\)/);
  });
});

describe("the printed report", () => {
  it("names the profile next to the data version", () => {
    render(<ReportDocument verdict={<div>verdict</div>} sections={[{ id: "a", num: 1, title: "One", render: () => <div>body</div> }]} profileName="Our plan" />);
    expect(screen.getByTestId("report-profile")).toHaveTextContent("Profile: Our plan");
    expect(screen.getByTestId("data-as-of")).toHaveTextContent(`Data version ${DATA_VERSION}`);
  });
  it("leaves the profile line out when no name is given", () => {
    render(<ReportDocument verdict={<div>verdict</div>} sections={[{ id: "a", num: 1, title: "One", render: () => <div>body</div> }]} />);
    expect(screen.queryByTestId("report-profile")).not.toBeInTheDocument();
  });
});

describe("determinism", () => {
  it("stamps a save with the injected time, and by default with a fixed time under test", async () => {
    const storage = createMemoryStorage();
    const user = userEvent.setup();
    render(<RetirementCalculator profileStorage={storage} download={() => {}} />); // no `now` passed
    await user.click(menuButton());
    await user.click(screen.getByRole("button", { name: "Save as…" }));
    await user.click(within(screen.getByRole("dialog", { name: "Save as a new profile" })).getByRole("button", { name: "Save" }));
    expect(storage.load().profiles[0].savedAt).toBe(`${DATA_RELEASED}T00:00:00.000Z`);
  });
});
