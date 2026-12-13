const divider = "\n\n---\n\n";
const designCheck = "After web edits, review the OpenClaw design findings. If the edits were not checked, use `impeccable_detect` with the changed files or run `openclaw impeccable detect --json --changed` from the resolved Git project. Outside Git, pass the files directly.";

function adaptNotice(part) {
  if (part.startsWith("MANUAL_DETECTOR_REQUIRED:")) return designCheck;
  if (part.startsWith("AUTONOMY_DIRECTIVE_CHECK:") || part.startsWith("SUBAGENT_AUTHORIZATION:")) return null;
  const stale = part.match(/^(CONTEXT_STALE: \[.*\]) (?:End your final reply |Do not stop, reorder, or expand )/);
  return stale?.[1] ?? part;
}

export function openClawContext(text) {
  const end = text.endsWith("\n") ? "\n" : "";
  const parts = (end ? text.slice(0, -1) : text).split(divider);
  const marker = parts.findLastIndex((part) => part.startsWith("RESOLVED_CONTEXT: {"));
  if (marker === -1) return text;
  const notices = parts.splice(marker + 1).map(adaptNotice).filter((part) => part !== null);
  return [...parts, ...notices].join(divider) + end;
}
