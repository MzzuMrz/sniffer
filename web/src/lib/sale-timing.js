/** Old builds rounded elapsed time to whole hours. Their display text cannot recover the timestamps. */
export function saleTiming(text = "") {
  return text.replace(/^(sold .+?) (?:in|over) 0 h$/, "$1 · timing unavailable at the recorded precision");
}
