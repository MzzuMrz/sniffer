/** Keep citation order, collapsing only consecutive aliases that actually appear. */
export function evidenceGroups(ids = []) {
  const groups = [];
  for (const id of new Set(ids)) {
    const group = groups.at(-1);
    const previous = group?.at(-1);
    const match = /^([ES])-(\d+)$/.exec(id);
    const prior = previous && /^([ES])-(\d+)$/.exec(previous);
    if (match && prior && match[1] === prior[1] && Number(match[2]) === Number(prior[2]) + 1) group.push(id);
    else groups.push([id]);
  }
  return groups.flatMap(group => group.length === 2 ? group.map(id => [id]) : [group]);
}

export const evidenceLabel = group => group.length === 1 ? group[0] : `${group[0]}–${group.at(-1)}`;

export const EVIDENCE_ALIAS = /^[ES]-\d{2,}$/;
export const INLINE_EVIDENCE_LIMIT = 5;

/** The same alias set has the same ID in a web claim and in an export, regardless of citation order. */
export function supportingGroup(ids) {
  const members = [...new Set(ids)].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  let hash = 0xcbf29ce484222325n;
  for (const char of members.join(",")) hash = BigInt.asUintN(64, (hash ^ BigInt(char.charCodeAt(0))) * 0x100000001b3n);
  return { id: `EG-${hash.toString(36).toUpperCase()}`, members, label: `${members.length} supporting records` };
}
