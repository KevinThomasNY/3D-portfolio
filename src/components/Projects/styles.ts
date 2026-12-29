// Class names shared by the Projects section and its demo dialog.

export const FOCUS_RING =
  "focus:outline-none focus-visible:ring-4 focus-visible:ring-accent-green";

// Buttons share the full width of a row until there is room for all of them.
const ACTION = `inline-flex min-h-[44px] grow items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-4 font-semibold transition-colors xl:grow-0 ${FOCUS_RING}`;

export const PRIMARY_ACTION = `${ACTION} border-transparent bg-accent-green text-white hover:bg-dark-green`;

export const SECONDARY_ACTION = `${ACTION} border-gray-400 hover:border-accent-green dark:border-gray-500 dark:hover:border-accent-green`;
