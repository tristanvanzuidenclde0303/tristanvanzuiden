import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  FacelessStudio,
  facelessSteps,
  stepState,
} from "../src/sections/FacelessStudio";

const status = (
  providers: { provider: string; state: string; id?: string }[],
) =>
  ({
    data: {
      providers: providers.map((p) => ({
        id: p.provider,
        detail: "",
        checkedAt: "",
        ...p,
      })),
    },
  }) as never;

const show = (
  providers: { provider: string; state: string; id?: string }[] = [],
) =>
  render(
    <FacelessStudio
      status={status(providers)}
      mode="live"
      navigate={vi.fn()}
      health={undefined}
    />,
  );

describe("Faceless Studio", () => {
  beforeEach(() => localStorage.clear());

  it("is a wizard: ten steps in order with a progress bar, one step shown at a time", () => {
    show();
    const steps = within(screen.getByRole("list", { name: "Pipeline" }))
      .getAllByRole("button")
      .map((b) => b.querySelector(".fl-step__label")?.textContent);
    expect(steps).toEqual([
      "Channel Profile",
      "Research",
      "Idea",
      "Script",
      "Voice",
      "Visuals",
      "Edit",
      "Review",
      "Export",
      "Ready to Publish",
    ]);
    expect(
      screen.getByRole("progressbar", { name: "Voortgang" }),
    ).toHaveAttribute("aria-valuenow", "0");
    expect(
      screen.getByRole("heading", { level: 2, name: "Channel Profile" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Er wordt nooit automatisch gepubliceerd/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Volgende" }));
    expect(
      screen.getByRole("heading", { level: 2, name: "Research" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Markeer als klaar" }));
    expect(
      screen.getByRole("progressbar", { name: "Voortgang" }),
    ).toHaveAttribute("aria-valuenow", "10");
  });

  it("says which provider is needed and makes nothing up", () => {
    show([{ provider: "model", state: "connected" }]);
    fireEvent.click(screen.getByRole("button", { name: /^Visuals/ }));
    expect(
      screen.getByRole("heading", { name: "Koppeling nodig" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/beelddienst/)).toBeInTheDocument();
    expect(
      screen.getByText(/zet geen betaalde dienst aan/),
    ).toBeInTheDocument();
  });

  it("is honest: without connections it says what is missing, and never claims what is not built", () => {
    const steps = facelessSteps({ states: {} });
    const part = (step: string, label: string) =>
      steps.find((s) => s.id === step)!.parts.find((p) => p.label === label)!;
    expect(part("profile", "Kanaalstatistieken")).toMatchObject({
      state: "needs",
      note: "YouTube is niet geconfigureerd",
    });
    expect(part("script", "AI-scripts").state).toBe("needs");
    expect(part("visuals", "AI-afbeeldingen").state).toBe("missing");
    expect(part("visuals", "Gelicentieerde stockbeelden").state).toBe(
      "missing",
    );
    expect(part("voice", "Stem als audio").state).toBe("missing");
    expect(part("ready", "Publiceren").note).toMatch(/nooit automatisch/);
  });

  it("does not call AI video working when only FFmpeg is connected", () => {
    const ffmpeg = facelessSteps({
      states: { video: "connected" },
      videoId: "ffmpeg",
    });
    const clip = ffmpeg
      .find((s) => s.id === "visuals")!
      .parts.find((p) => p.label === "AI-videoclips")!;
    expect(clip.state).toBe("needs");
    expect(clip.note).toMatch(/FFmpeg bewerkt alleen/);
    const service = facelessSteps({
      states: { video: "connected" },
      videoId: "http",
    });
    expect(
      service
        .find((s) => s.id === "visuals")!
        .parts.find((p) => p.label === "AI-videoclips")!.state,
    ).toBe("works");
  });

  it("does not call publishing working with only a read-only YouTube key", () => {
    const publish = (canUpload?: boolean) =>
      facelessSteps({ states: { youtube: "connected" }, canUpload })
        .find((s) => s.id === "ready")!
        .parts.find((p) => p.label === "Publiceren")!;
    expect(publish()).toMatchObject({
      state: "needs",
      provider: expect.stringMatching(/YOUTUBE_OAUTH_CLIENT_ID/),
    });
    expect(publish(true).state).toBe("works");
  });

  it("marks real connections as working and demo ones as demo", () => {
    const live = facelessSteps({
      states: { model: "connected", video: "connected", youtube: "connected" },
      videoId: "ffmpeg",
    });
    expect(stepState(live.find((s) => s.id === "edit")!)).toBe("works");
    expect(stepState(live.find((s) => s.id === "visuals")!)).toBe("needs");
    const demo = facelessSteps({
      states: { model: "demo", video: "demo", youtube: "demo" },
    });
    expect(stepState(demo.find((s) => s.id === "script")!)).toBe("demo");
  });

  it("links the step to the place where you do it", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /^Script/ }));
    expect(
      screen.getByRole("link", {
        name: "Script: naar YouTube · Shorts Factory",
      }),
    ).toHaveAttribute("href", "#/youtube/factory");
  });
});
