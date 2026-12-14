/**
 * Tencert certificate verification (Google Apps Script web app).
 *
 * Deploy:  Extensions → Apps Script → paste this file → Deploy → New deployment
 *          Type: Web app · Execute as: Me · Who has access: Anyone
 * Then copy the /exec URL into .env as VITE_VERIFY_URL.
 *
 * It reads files with YOUR account, so the Drive files can stay private.
 * It only serves files that live inside the two folders below.
 */
const PROGRAMS_FOLDER_ID = '1UVMoHVZKabzj1GgHzxl80w5-lSfAgL2e';
const TEMPLATES_FOLDER_ID = '15SwjteTjUy3aCELUGISZgQadjOHdsA1_';

function doGet(e) {
  const id = String((e && e.parameter && e.parameter.id) || '').trim();
  try {
    if (!/^[\w-]{10,}$/.test(id)) return out({ ok: false, error: 'invalid' });

    const file = DriveApp.getFileById(id);
    if (!inside(file, PROGRAMS_FOLDER_ID, 0)) return out({ ok: false, error: 'notfound' });
    if (file.isTrashed()) return out({ ok: false, error: 'revoked' });

    const name = file.getName();
    if (!/^CERT-[0-9A-Fa-f]+\.json$/.test(name)) return out({ ok: false, error: 'invalid' });

    const record = JSON.parse(file.getBlob().getDataAsString());
    if (!record || name !== record.id + '.json' || !record.template || !record.data)
      return out({ ok: false, error: 'invalid' });

    const link = record.template.fileLink || '';
    const m = link.match(/\/d\/([^/]+)/);
    const tplId = record.template.fileId || (m ? m[1] : '');
    if (!tplId) return out({ ok: false, error: 'invalid' });

    const tpl = DriveApp.getFileById(tplId);
    if (!inside(tpl, TEMPLATES_FOLDER_ID, 0) || tpl.isTrashed()) return out({ ok: false, error: 'invalid' });

    return out({
      ok: true,
      record: record,
      html: tpl.getBlob().getDataAsString(),
      createdTime: file.getDateCreated().toISOString(),
      filename: name
    });
  } catch (err) {
    return out({ ok: false, error: 'notfound' });
  }
}

function inside(item, rootId, depth) {
  const parents = item.getParents();
  while (parents.hasNext()) {
    const p = parents.next();
    if (p.getId() === rootId) return true;
    if (depth < 3 && inside(p, rootId, depth + 1)) return true;
  }
  return false;
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
