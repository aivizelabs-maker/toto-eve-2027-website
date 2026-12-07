/**
 * Toto Eve 2027 · registration receiver
 * Saves every registration from the website into the "Toto Eve 2027 · Registrations" Google Sheet,
 * and saves uploaded pupil lists into the Drive folder "Uploaded lists".
 *
 * Setup (once, about 5 minutes):
 * 1. Open this script project (or paste this file into Extensions > Apps Script of the sheet).
 * 2. Optional check: choose the function "checkSetup" at the top and press Run. Allow access when Google asks.
 *    The log should show the sheet and folder names.
 * 3. Deploy > New deployment > type "Web app".
 *    Execute as: Me.  Who has access: Anyone.  Press Deploy and allow access.
 * 4. Copy the Web app URL (it ends in /exec) and paste it as submitUrl in the website (CONFIG in index.html).
 * Payments are not taken here: after registering, families, NGOs, companies and guests are sent to Sinc.
 */
const SHEET_ID = '1vbCiL-taLA7Uf3xM-YMJ-xSP5PWlo5j0bGVR4HCtfGw';
const FOLDER_ID = '1G9VtB08_F8evI2JQ4_ygGgpBgfg58UAm';
const GROUPS = ['school', 'family', 'organisation', 'company', 'guest'];

function doGet() {
  return json_({ ok: true, message: 'Toto Eve 2027 registration receiver is running.' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    if (GROUPS.indexOf(d.group) < 0 || !/^TE27-[A-Z]{3}-[A-Z0-9]{4,6}$/.test(String(d.ref || ''))) {
      return json_({ ok: false, error: 'Invalid registration.' });
    }
    const f = d.fields || {};
    const ss = SpreadsheetApp.openById(SHEET_ID);
    const now = new Date();
    let fileUrl = '';
    if (d.file && d.file.data) {
      const blob = Utilities.newBlob(Utilities.base64Decode(d.file.data), d.file.type || 'application/octet-stream', d.ref + ' · ' + clean_(d.file.name));
      fileUrl = DriveApp.getFolderById(FOLDER_ID).createFile(blob).getUrl();
    }
    const people = (d.people || []).slice(0, 30);
    const kids = (d.pupils || []).slice(0, 300);
    const yes = v => (v ? 'Yes' : 'No');

    if (d.group === 'school') {
      add_(ss, 'Schools', [d.ref, now, f.schoolName, f.schoolType, f.district, f.sector, f.headName, tel_(f.headPhone), f.email,
        people[0] && people[0].name, people[0] && tel_(people[0].phone), kids.length, people.length,
        f.busPlate, f.busDriver, tel_(f.driverPhone), f.busSeats, fileUrl, yes(f.c_uniform), yes(f.c_consent), 'New', '']);
    }
    if (d.group === 'organisation') {
      add_(ss, 'Organisations', [d.ref, now, f.orgName, f.orgType, f.contactName, tel_(f.phone), f.email,
        kids.length, people.length, yes(f.c_transport) + (f.vehiclePlate ? ' · ' + f.vehiclePlate : ''), fileUrl, 'New', '']);
    }
    if (d.group === 'school' || d.group === 'organisation') {
      const group = f.schoolName || f.orgName;
      addMany_(ss, 'Pupils', kids.map((p, i) => [d.ref, group, i + 1, p.name, p.sex, p.age, p.cls, p.parent, tel_(p.phone), p.consent, p.teacher, p.medical, p.support, '']));
      addMany_(ss, 'Teachers', people.map((t, i) => [d.ref, group, t.name, t.sex, tel_(t.phone), i === 0 ? 'In charge' : (d.group === 'school' ? 'Teacher' : 'Caregiver'), '']));
    }
    if (d.group === 'family') {
      add_(ss, 'Families', [d.ref, now, f.parentName, f.relationship, tel_(f.phone), f.email, f.district,
        people.length, people.map(c => c.name + ' (' + c.age + ')').join(', '), people.length, f.kits || 0, d.amount || 0, 'Not paid', 'New', '']);
    }
    if (d.group === 'company') {
      add_(ss, 'Companies', [d.ref, now, f.company, f.contactName, f.jobTitle, tel_(f.phone), f.email, f.families, f.kits || 0, d.amount || 0, f.tin, 'New', '']);
    }
    if (d.group === 'guest') {
      add_(ss, 'Guests', [d.ref, now, f.fullName, f.title, f.organisation, tel_(f.phone), f.email, f.code, f.attending, 'New', '']);
    }
    return json_({ ok: true, ref: d.ref });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Run once from the editor to give the script access and check it can reach the sheet and the folder.
function checkSetup() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  Logger.log('Sheet: ' + ss.getName() + ' | tabs: ' + ss.getSheets().map(s => s.getName()).join(', '));
  Logger.log('Folder: ' + DriveApp.getFolderById(FOLDER_ID).getName());
}

function tab_(ss, name) { return ss.getSheetByName(name) || ss.insertSheet(name); }
function add_(ss, tab, row) { tab_(ss, tab).appendRow(row.map(clean_)); }
function addMany_(ss, tab, rows) {
  if (!rows.length) return;
  const sh = tab_(ss, tab);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows.map(r => r.map(clean_)));
}
// Keeps phone numbers as text, and stops anything typed from running as a formula.
function tel_(v) { return v ? "'" + String(v) : ''; }
function clean_(v) {
  if (v === undefined || v === null) return '';
  if (v instanceof Date || typeof v === 'number') return v;
  const s = String(v).slice(0, 500);
  return /^[=+\-@]/.test(s) && s.charAt(0) !== "'" ? "'" + s : s;
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
