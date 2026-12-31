import Anthropic, { APIConnectionError, AuthenticationError } from "@anthropic-ai/sdk";

/** Listing models is free, so a key can be tested without spending anything. */
export async function findKeyProblem(apiKey: string): Promise<string | null> {
  try {
    await new Anthropic({ apiKey, maxRetries: 1, timeout: 15_000 }).models.list();
    return null;
  } catch (error) {
    if (error instanceof AuthenticationError) return "Anthropic did not accept this key.";
    if (error instanceof APIConnectionError) return "Could not reach Anthropic to test the key.";
    return "Anthropic could not check this key. Try again in a moment.";
  }
}
