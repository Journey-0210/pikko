// Navigation is a projection of the existing folders; originals and records stay put.
export const PRODUCTS = ['Adapundi', 'Happycash', 'Jomdana'];
const platform = /^(FB|GG|Meta|Facebook|Google|AdMob|Instagram)$/i;
const monthName = /^(20\d{2})[-年](0?[1-9]|1[0-2])(?:月)?(?:\s|$)/;
export function buildArchive(folders, assets, rootProducts = {}) {
  const byId = new Map(folders.map(f => [f.id, f])), entries = new Map();
  for (const folder of folders) {
    const chain = [], seen = new Set(); let node = folder;
    while (node && !seen.has(node.id)) { seen.add(node.id); chain.unshift(node); node = byId.get(node.parentId); }
    const explicit = chain.find(f => PRODUCTS.includes(f.name));
    const assigned = rootProducts[chain[0]?.id];
    const product = explicit?.name || (PRODUCTS.includes(assigned) ? assigned : 'unassigned');
    const candidates = explicit ? chain.slice(chain.indexOf(explicit) + 1) : chain;
    let month = null;
    for (const item of candidates) {
      const match = String(item.name).normalize('NFKC').match(monthName);
      if (match) month = `${match[1]}-${match[2].padStart(2, '0')}`;
    }
    const brand = candidates.find(f => !monthName.test(f.name.normalize('NFKC')) && !platform.test(f.name) && !/历史验证|待整理/.test(f.name));
    entries.set(folder.id, { product, competitor: brand?.name || null, month });
  }
  const competitors = product => {
    const names = [...new Set([...entries.values()].filter(e => e.product === product && e.competitor).map(e => e.competitor))];
    return names.sort((a, b) => a.localeCompare(b, 'en')).map(name => ({ name, count: assets.filter(a => entries.get(a.folderId)?.product === product && entries.get(a.folderId)?.competitor === name).length }));
  };
  const months = (product, competitor = null) => [...new Set([...entries.values()].filter(e => e.product === product && (!competitor || e.competitor === competitor) && e.month).map(e => e.month))].sort().reverse();
  const matches = (asset, { product, competitor, month }) => {
    const entry = entries.get(asset.folderId);
    return entry ? entry.product === product && (!competitor || entry.competitor === competitor) && (!month || entry.month === month) : product === 'unassigned' && !competitor && !month;
  };
  return { entries, competitors, months, matches };
}
