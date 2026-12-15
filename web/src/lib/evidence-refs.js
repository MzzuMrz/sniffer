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
