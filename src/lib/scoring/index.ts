import { AzurePronunciationAdapter } from "./azure";
import { FakePronunciationAdapter } from "./fake";
import {
  ScoringError,
  type PronunciationAdapter,
  type SpeechProviderName,
} from "./types";

export interface AvailableSpeechProvider {
  name: SpeechProviderName;
  label: string;
  isFake: boolean;
}

export function listAvailableSpeechProviders(
  env: Record<string, string | undefined> = process.env,
): AvailableSpeechProvider[] {
  const providers: AvailableSpeechProvider[] = [];

  if (env.AZURE_SPEECH_KEY?.trim() && env.AZURE_SPEECH_REGION?.trim()) {
    providers.push({
      name: "azure",
      label: "Azure Speech (ADR 0002)",
      isFake: false,
    });
  }

  if (env.NOIDI_SPEECH_FAKE?.trim() === "1") {
    providers.push({
      name: "fake",
      label: "Bộ chấm giả lập (offline / e2e)",
      isFake: true,
    });
  }

  return providers;
}

export function createServerScoringAdapter(
  provider: SpeechProviderName,
  env: Record<string, string | undefined> = process.env,
): PronunciationAdapter {
  if (provider === "fake") {
    if (env.NOIDI_SPEECH_FAKE?.trim() !== "1") {
      throw new ScoringError("unavailable", "Bộ chấm giả lập chưa được bật trên máy chủ.", {
        status: 503,
      });
    }
    return new FakePronunciationAdapter();
  }

  const apiKey = env.AZURE_SPEECH_KEY?.trim() ?? "";
  const region = env.AZURE_SPEECH_REGION?.trim() ?? "";
  if (!apiKey || !region) {
    throw new ScoringError(
      "unavailable",
      "Chưa cấu hình AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION trên máy chủ.",
      { status: 503 },
    );
  }

  return new AzurePronunciationAdapter({ apiKey, region });
}

export * from "./types";
