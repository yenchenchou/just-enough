// A `## Units` section runs from its heading up to the next `## ` heading or the end
// of the file. Lines keep their newline, so joining them gives the exact bytes back.
export function splitUnits(spec) {
  const units = [];
  const rest = [];
  let inUnits = false;
  for (const line of spec.split(/(?<=\n)/)) {
    if (line.startsWith("## ")) inUnits = /^## Units\s*$/.test(line);
    (inUnits ? units : rest).push(line);
  }
  return { units, rest };
}
