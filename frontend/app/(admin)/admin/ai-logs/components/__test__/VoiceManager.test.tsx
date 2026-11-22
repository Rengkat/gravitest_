import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { VoicePreset, VoiceStatus } from "@/lib/api/ai-admin";

vi.mock("@/lib/api/ai-admin", () => ({
  getVoiceStatus: vi.fn(),
  listVoicePresets: vi.fn(),
  listElevenLabsVoices: vi.fn(),
  createVoicePreset: vi.fn(),
  updateVoicePreset: vi.fn(),
  setDefaultVoicePreset: vi.fn(),
  deleteVoicePreset: vi.fn(),
  previewVoice: vi.fn(),
}));

import * as api from "@/lib/api/ai-admin";
import { VoiceManager } from "../VoiceManager";

const READY: VoiceStatus = { providers: { openai: true, elevenlabs: true }, storagePublic: true, openaiVoices: ["nova", "onyx"] };

const voice = (over: Partial<VoicePreset> = {}): VoicePreset => ({
  id: "v1",
  name: "Teacher Ada",
  provider: "elevenlabs",
  voiceId: "VOICE_ABC",
  model: null,
  speed: 1,
  examType: null,
  isDefault: true,
  isActive: true,
  createdAt: "",
  updatedAt: "",
  ...over,
});

describe("VoiceManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getVoiceStatus).mockResolvedValue(READY);
    vi.mocked(api.listVoicePresets).mockResolvedValue([]);
  });

  test("explains the browser-voice fallback when no voice exists yet", async () => {
    render(<VoiceManager />);
    expect(await screen.findByText(/no voices yet/i)).toBeInTheDocument();
    expect(screen.getByText(/openai key set/i)).toBeInTheDocument();
    expect(screen.getByText(/audio storage ready/i)).toBeInTheDocument();
  });

  test("tells the admin exactly what to configure when keys or public storage are missing", async () => {
    vi.mocked(api.getVoiceStatus).mockResolvedValue({ providers: { openai: false, elevenlabs: false }, storagePublic: false, openaiVoices: [] });
    render(<VoiceManager />);
    expect(await screen.findByText(/ELEVENLABS_API_KEY/)).toBeInTheDocument();
    expect(screen.getByText(/R2_PUBLIC_BASE_URL/)).toBeInTheDocument();
    expect(screen.getByText(/browser voice/i)).toBeInTheDocument();
  });

  test("groups voices by exam scope and marks the default", async () => {
    vi.mocked(api.listVoicePresets).mockResolvedValue([
      voice(),
      voice({ id: "v2", name: "BECE voice", provider: "openai", voiceId: "nova", examType: "bece", isDefault: true }),
    ]);
    render(<VoiceManager />);
    const general = await screen.findByRole("region", { name: /all exams voices/i });
    expect(within(general).getByText("Teacher Ada")).toBeInTheDocument();
    expect(within(general).getByText(/default/i)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /bece voices/i })).toBeInTheDocument();
  });

  test("an OpenAI voice is chosen from the built-in list and saved with its pace", async () => {
    vi.mocked(api.createVoicePreset).mockResolvedValue(voice());
    render(<VoiceManager />);
    await userEvent.click(await screen.findByRole("button", { name: /add voice/i }));

    await userEvent.type(screen.getByLabelText(/name \(only you see this\)/i), "Calm Bayo");
    await userEvent.selectOptions(screen.getByLabelText(/^provider$/i), "openai");
    await userEvent.selectOptions(screen.getByLabelText(/^voice$/i), "onyx");
    await userEvent.click(screen.getByRole("button", { name: /^add voice$/i }));

    await waitFor(() => expect(api.createVoicePreset).toHaveBeenCalledTimes(1));
    expect(api.createVoicePreset).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Calm Bayo", provider: "openai", voiceId: "onyx", speed: 1 }),
    );
  });

  test("an ElevenLabs custom voice can be pasted by ID, and the form cannot be saved without a voice", async () => {
    vi.mocked(api.createVoicePreset).mockResolvedValue(voice());
    render(<VoiceManager />);
    await userEvent.click(await screen.findByRole("button", { name: /add voice/i }));
    await userEvent.type(screen.getByLabelText(/name \(only you see this\)/i), "My clone");

    const save = screen.getByRole("button", { name: /^add voice$/i });
    expect(save).toBeDisabled();

    await userEvent.type(screen.getByLabelText(/paste a voice id/i), "CLONE_123");
    expect(save).toBeEnabled();
    await userEvent.click(save);
    await waitFor(() => expect(api.createVoicePreset).toHaveBeenCalledWith(expect.objectContaining({ provider: "elevenlabs", voiceId: "CLONE_123" })));
  });

  test("loading ElevenLabs voices lists the account's voices, flagging cloned ones", async () => {
    vi.mocked(api.listElevenLabsVoices).mockResolvedValue([
      { voiceId: "A", name: "Rachel", category: "premade", accent: "american", description: null, previewUrl: null },
      { voiceId: "B", name: "Ada clone", category: "cloned", accent: null, description: null, previewUrl: null },
    ]);
    render(<VoiceManager />);
    await userEvent.click(await screen.findByRole("button", { name: /add voice/i }));
    await userEvent.click(screen.getByRole("button", { name: /load my voices/i }));
    expect(await screen.findByRole("option", { name: /ada clone — cloned/i })).toBeInTheDocument();
  });

  test("an API failure is shown to the admin, not swallowed", async () => {
    vi.mocked(api.listVoicePresets).mockRejectedValue(new Error("boom"));
    render(<VoiceManager />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
