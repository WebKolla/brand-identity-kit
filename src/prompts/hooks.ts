export const HOOK_TYPES = ["curiosity", "story", "value", "contrarian"] as const;
export type HookType = (typeof HOOK_TYPES)[number];

export interface HookFormula {
  id: HookType;
  label: string;
  description: string;
  patterns: string[];
  instruction: string;
}

export const HOOK_FORMULAS: Record<HookType, HookFormula> = {
  curiosity: {
    id: "curiosity",
    label: "Curiosity",
    description: "Open a knowledge gap the reader wants closed",
    patterns: ["I was wrong about [X]", "The real reason [outcome] isn't what you think", "[Impressive result] — and it only took [short time]"],
    instruction:
      "Open with a curiosity hook: make the reader feel they're missing something important, so they keep reading.",
  },
  story: {
    id: "story",
    label: "Story",
    description: "Drop the reader into a moment or turning point",
    patterns: ["Last week [X] happened", "I almost [failure]", "[Time] ago I [past state]. Today, [current state]"],
    instruction: "Open with a story hook: start in a specific scene or moment that feels personal and immediate.",
  },
  value: {
    id: "value",
    label: "Value",
    description: "Promise a clear, actionable payoff",
    patterns: ["How to [outcome] (without [pain]):", "[N] things that [result]:", "Stop [bad habit]. Do this instead:"],
    instruction: "Open with a value hook: state the concrete benefit in the first line.",
  },
  contrarian: {
    id: "contrarian",
    label: "Contrarian",
    description: "Challenge conventional wisdom",
    patterns: ["Unpopular opinion: [X]", "[Common advice] is wrong. Here's why:", "I stopped [X] and [surprising outcome]"],
    instruction: "Open with a contrarian hook: challenge something the reader believes, without being inflammatory.",
  },
};
