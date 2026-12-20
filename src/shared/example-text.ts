export type ExampleText = { japanese: string; english: string | null };

export function splitExample(text: string): ExampleText {
  const open = text.indexOf("(");
  const close = text.lastIndexOf(")");
  const hasGloss = open !== -1 && close !== -1 && close > open;
  return {
    japanese: (hasGloss ? text.slice(0, open) : text).trim(),
    english: hasGloss ? text.slice(open + 1, close).trim() : null,
  };
}
