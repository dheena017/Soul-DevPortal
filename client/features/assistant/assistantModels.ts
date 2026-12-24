/** Shared provider/model metadata and validation helpers for the AI assistant UI. */
export const MODEL_PRESETS: Record<string, string[]> = {
  gemini: ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  openrouter: ['openai/gpt-4o-mini', 'anthropic/claude-sonnet-4', 'google/gemini-2.5-flash'],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
};

export function shortProviderLabel(label: string): string {
  return label.replace(/ \(.*\)$/, '');
}

export function isValidServerUrl(url: string): boolean {
  const trimmed = url.trim();
  return !trimmed || /^https?:\/\/.+/i.test(trimmed);
}
