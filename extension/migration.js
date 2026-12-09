import {folderChain, folderName, metadata, safePage, relativeActual} from './core.js';
import {normalizeResearch} from './research.js';
import {safeRelativeSegments, readAssetOriginal, readDirectoryOriginal, inspectDownloadedOriginal} from './vault-db.js';

export const INDEX_NAME = 'pikko-index.json';
export const MAX_INDEX_BYTES = 20 * 1024 * 1024;
const id = value => {
  if (typeof value !== 'string' || !/^[\w-]{1,160}$/.test(value)) throw Error('索引中的记录编号无效。');
  return value;
};
function relative(value) {
  const clean = safeRelativeSegments(value).join('/');
  if (relativeActual('AdVault/' + clean) !== clean) throw Error('索引中的原文件路径无效。');
  return clean;
}
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;

// Allowlisted, portable data only. Download IDs and browser storage IDs belong to the old computer.
export function normalizeIndex(input) {
  if (input?.application !== 'pikko.' || input.version !== 2 || !Array.isArray(input.folders) || !Array.isArray(input.assets)) throw Error('请选择 pikko 导出的素材索引 JSON。');
  if (input.migrationVersion !== undefined && input.migrationVersion !== 1) throw Error('此迁移清单版本不受支持，请更新 pikko。');
  if (JSON.stringify(input).length > MAX_INDEX_BYTES || input.folders.length > 10000 || input.assets.length > 50000) throw Error('索引过大，无法恢复。');
  const folders = input.folders.map(f => {
    if (!f || typeof f.name !== 'string') throw Error('索引中的文件夹无效。');
    const clean = {id:id(f.id), name:folderName(f.name), parentId:f.parentId == null ? null : id(f.parentId)};
    if (f.diskSegment) {
      clean.diskSegment = relative(f.diskSegment);
      if (clean.diskSegment.includes('/')) throw Error('索引中的文件夹路径无效。');
    }
    return clean;
  });
  const folderIds = new Set(folders.map(f => f.id));
  if (folderIds.size !== folders.length) throw Error('索引含重复的文件夹编号。');
  for (const f of folders) folderChain(folders, f.id);
  const assetIds = new Set();
  const assets = input.assets.map(a => {
    if (!a || !['image','video'].includes(a.kind) || !['downloaded','imported','failed'].includes(a.status)) throw Error('索引含未完成或无效的素材，请先在旧电脑完成下载。');
    const assetId = id(a.id);
    if (assetIds.has(assetId)) throw Error('索引含重复的素材编号。');
    assetIds.add(assetId);
    if (!folderIds.has(a.folderId)) throw Error('素材对应的分类不存在。');
    const clean = {id:assetId, ...metadata(a), folderId:a.folderId, status:a.status};
    if (a.relativePath) clean.relativePath = relative(a.relativePath);
    else if (a.filename) clean.relativePath = relativeActual(a.filename) || undefined;
    if (clean.relativePath) clean.relativePath = relative(clean.relativePath);
    if (a.status !== 'failed' && (!clean.relativePath || a.blobId)) throw Error('索引含浏览器内副本或缺少原文件路径，请在旧电脑点击“准备迁移”。');
    if (clean.relativePath) clean.filename = clean.relativePath.split('/').at(-1);
    for (const key of ['createdAt','updatedAt','completedAt']) if (date(a[key])) clean[key] = a[key];
    if (typeof a.mime === 'string' && /^(image|video)\/[a-z0-9.+-]+$/i.test(a.mime)) clean.mime = a.mime;
    if (Number.isSafeInteger(a.size) && a.size >= 0) clean.size = a.size;
    if (a.sourcePage) { clean.sourcePage = safePage(a.sourcePage); if (a.sourceLinkVersion === 1) clean.sourceLinkVersion = 1; }
    const research = normalizeResearch(a.research); if (research) clean.research = research;
    if (a.status === 'failed') clean.error = String(a.error || '旧电脑未完成原文件保存。').slice(0,1000);
    if (a.sourceNote?.status === 'downloaded' && a.sourceNote.relativePath) clean.sourceNote = {status:'downloaded', relativePath:relative(a.sourceNote.relativePath)};
    return clean;
  });
  return {application:'pikko.', version:2, migrationVersion:1, exportedAt:date(input.exportedAt) || new Date().toISOString(), folders, assets};
}

export function restoredVault(current, input) {
  if (current.assets.length) throw Error('当前素材库已有记录。为避免覆盖，请在空素材库恢复；不要清空原库来重试。');
  const index = normalizeIndex(input);
  return {schema:2, folders:index.folders, assets:index.assets, settings:{}};
}

export async function readIndexFile(file) {
  if (file.size > MAX_INDEX_BYTES) throw Error('索引文件超过20MB，无法恢复。');
  let input;
  try { input = JSON.parse((await file.text()).replace(/^\uFEFF/,'')); }
  catch { throw Error('索引文件不是有效的 JSON，无法恢复。'); }
  return normalizeIndex(input);
}

export async function verifyOriginals(index, directory, progress = () => {}) {
  let verified = 0;
  for (const asset of index.assets) {
    if (asset.status === 'failed') continue;
    progress(verified + 1, index.assets.length);
    try {
      const file = await readDirectoryOriginal(directory, asset.relativePath);
      const info = await inspectDownloadedOriginal(file);
      if (info.kind !== asset.kind || (asset.size > 0 && file.size !== asset.size)) throw Error('文件类型或大小与索引不一致');
      verified++;
    } catch (error) { throw Error(`无法恢复“${asset.title}”：${asset.relativePath}（${error.message}）。请确认选择了完整的 AdVault 文件夹。原库未更改。`); }
  }
  return verified;
}

async function writeFile(directory, name, contents) {
  const file = await directory.getFileHandle(name, {create:true});
  const writable = await file.createWritable();
  try { await writable.write(contents); await writable.close(); }
  catch (error) { await writable.abort().catch(() => {}); throw error; }
}

export async function prepareMigration(vault, directory, progress = () => {}) {
  if (!vault.assets.length) throw Error('当前没有素材记录。请在有素材的旧电脑准备迁移。');
  if (vault.assets.some(a => a.status === 'pending')) throw Error('请等待下载结束，再准备迁移。');
  const input = {application:'pikko.', version:2, exportedAt:new Date().toISOString(), folders:structuredClone(vault.folders), assets:structuredClone(vault.assets)};
  const copies = [];
  let checked = 0;
  for (const asset of input.assets) {
    if (asset.status === 'failed') continue;
    progress(++checked, input.assets.length);
    let file;
    try { file = await readAssetOriginal(asset, directory); }
    catch { throw Error(`找不到“${asset.title}”的原文件。请选择当前素材对应的完整 AdVault 文件夹；尚未写入迁移清单。`); }
    const info = await inspectDownloadedOriginal(file);
    if (info.kind !== asset.kind || (asset.size > 0 && file.size !== asset.size)) throw Error(`“${asset.title}”的文件类型或大小与记录不一致。`);
    asset.mime = info.mime; asset.size = file.size;
    if (asset.blobId) {
      const ext = {'image/jpeg':'jpg','image/png':'png','image/gif':'gif','image/webp':'webp','image/avif':'avif','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','video/x-m4v':'m4v'}[info.mime];
      const name = crypto.randomUUID() + '.' + ext;
      asset.relativePath = 'pikko-portable/' + name; delete asset.blobId;
      copies.push({name, file});
    }
  }
  const index = normalizeIndex(input);
  // Write the index last: an interrupted export cannot advertise incomplete browser-only copies.
  if (copies.length) {
    const dest = await directory.getDirectoryHandle('pikko-portable', {create:true});
    for (const copy of copies) await writeFile(dest, copy.name, copy.file);
  }
  await writeFile(directory, INDEX_NAME, JSON.stringify(index, null, 2));
  return {index, files:checked, browserCopies:copies.length};
}
