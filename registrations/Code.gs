/**
 * Toto Eve 2027 · registration receiver
 * Saves every registration from www.cirq360.com into the Google Sheet "Toto Eve 2027 · Registrations"
 * and sends each person a confirmation email. Schools register for free; everyone else sponsors children.
 * Sponsors pick a Fill the Arena badge (Toto Spark RWF 5,000 up to Indatwa Circle) or their own amount.
 * When a sponsor's gift arrives, pick "Confirmed" in the Gift status column of the Sponsors tab:
 * the sponsor gets a thank-you email with their badge poster and the challenge caption, and their
 * name joins the Wall of Badges and the live board on the website (within a minute).
 * The Board tab adds gifts and schools confirmed another way and switches on the second goal.
 * The live board also counts registered schools and the cheers people send with its Cheer button.
 * Online giving with Chango plugs in below (see "Chango") once their API details arrive.
 *
 * Setup (once, about 5 minutes, on a computer):
 * 1. Open the Sheet > Extensions > Apps Script. Delete what is there, paste this whole file, press Save.
 * 2. At the top choose the function "setup" and press Run. Allow access when Google asks
 *    (if it says the app is not verified: Advanced > Go to project). It prepares the tabs,
 *    switches on the receipt emails and sends you a test email.
 * 3. Deploy > New deployment > gear icon > Web app. Execute as: Me. Who has access: Anyone. Deploy.
 * 4. Copy the Web app URL (ends in /exec) and send it to whoever updates the website (submitUrl in index.html).
 * After changing this file later: Deploy > Manage deployments > Edit > Version: New version > Deploy (the link stays the same).
 *
 * Capacity: a Google Sheet holds 10 million cells, far more than 10,000 registrations need.
 * Email limits: a free Gmail account can email 100 people a day, Google Workspace 1,500.
 * If the limit is reached, emails wait in the "Emails" tab and go out automatically within the hour they can.
 */

const SHEET_ID = '1vbCiL-taLA7Uf3xM-YMJ-xSP5PWlo5j0bGVR4HCtfGw';
const FOLDER_ID = '1G9VtB08_F8evI2JQ4_ygGgpBgfg58UAm';            // Drive folder "Uploaded lists"
const SITE_URL = 'https://www.cirq360.com/';
const REPLY_TO = 'info@casmirfoundation.org';
const PHONE = '+250 789 870 584';
const SENDER_NAME = 'Toto Eve 2027';
const MOMO = { code: '', name: '', dial: '*182*8*1*{code}#' };      // older pay-by-MoMo links only
const CHANGO = { live: false };   // true once Chango is connected (see "Chango" below); set chango.live on the website too
// Fill the Arena badges. The website shows the same amounts; the amount saved is always worked out here.
// a / c: seats (adults / children) that come with the badge. wall: name goes on the Sponsors' Wall.
const TIERS = {
  spark: { name: 'Toto Spark', amount: 5000, kids: 0, a: 0, c: 0 },
  buddy: { name: 'Toto Buddy', amount: 15000, kids: 0, a: 0, c: 0 },
  friend: { name: 'Toto Friend', amount: 30000, kids: 1, a: 1, c: 1 },
  family: { name: 'Toto Family', amount: 60000, kids: 2, a: 1, c: 2 },
  champion: { name: 'Toto Champion', amount: 150000, kids: 5, a: 2, c: 3, wall: 1 },
  company: { name: 'Toto Hero', amount: 300000, kids: 10, a: 2, c: 3, wall: 1 },
  bus: { name: 'Bus Captain', amount: 1350000, kids: 45, a: 2, c: 2, wall: 1 },
  pillar: { name: 'Arena Pillar', amount: 3000000, kids: 100, a: 3, c: 3, wall: 1 },
  circle: { name: 'Indatwa Circle', amount: 15000000, kids: 500, a: 5, c: 5, wall: 1 }
};
const OLD_NAMES = { 'Company Sponsorship': 'company' };   // rows saved before the badges
const MIN_GIFT = 5000, CHILD_DAY = 30000;
function levelFor_(a) { let k = 'spark'; Object.keys(TIERS).forEach(x => { if (a >= TIERS[x].amount) k = x; }); return k; }
function tierKey_(name) { return Object.keys(TIERS).find(k => TIERS[k].name === name) || OLD_NAMES[name] || 'friend'; }
// what a gift does, in words (the same wording as the website)
function giftTxt_(n, a) {
  n = Number(n) || 0; a = Number(a) || 0;
  if (n >= 1) return 'brings ' + kidsTxt_(n) + ' to Toto Eve';
  if (a >= 15000) return "brings half of a child's day to Toto Eve";
  if (a >= 10000) return 'gives ' + Math.floor(a / 5000) + ' children lunch at Toto Eve';
  return 'gives a child lunch at Toto Eve';
}
function caption_(badge, kids, amt) {
  return 'I just earned my ' + TIERS[badge].name + ' badge for Toto Eve 2027! My gift ' + giftTxt_(kids, amt) + '. For the first time, BK Arena opens its doors to a day just for children, and we are filling it together.\n\n' +
    'I challenge you, (tag 3 friends here), to earn your badge in the next 48 hours. Every gift counts, from RWF 5,000.\n' + SITE_URL + '\n#FillTheArena #TotoEve2027';
}

const GROUPS = { school: 'Schools', sponsor: 'Sponsors', family: 'Families', organisation: 'Organisations', company: 'Companies', guest: 'Guests' };
const CODES = { SCH: 'school', SPN: 'sponsor', FAM: 'family', ORG: 'organisation', COM: 'company', VIP: 'guest' };
const HEADERS = {
  Schools: ['Reference', 'Registered at', 'School', 'District', 'Sector', 'Head teacher', 'Head teacher phone', 'School email', 'Teacher in charge', 'Teacher in charge phone', 'Pupils planned', 'Pupils on list', 'Teachers', 'Bus plate', 'Driver', 'Driver phone', 'Pupil list file', 'List status', 'Confirmation email', 'Status', 'Notes'],
  Pupils: ['Reference', 'School or organisation', 'No.', 'Name', 'Sex', 'Age', 'Class', 'Parent or guardian', 'Parent phone', 'Consent', 'Teacher in charge', 'Medical needs', 'Support needs', 'Notes'],
  Teachers: ['Reference', 'School or organisation', 'Name', 'Phone', 'Role', 'Notes'],
  Sponsors: ['Reference', 'Registered at', 'Level', 'Gift (RWF)', 'Children sponsored', 'Name', 'Company', 'Job title', 'Phone', 'Email', 'TIN', "Sponsors' Wall", 'Coming on the day', 'Adults', 'Children (age)',
    'Gift status', 'Paid with', 'Transaction ID', 'Gift confirmed at', 'Confirmation email', 'Giving link sent', 'Thank-you email', 'Notes', 'In honour of'],
  Board: ['Setting', 'Value', 'What it does'],
  Families: ['Reference', 'Registered at', 'Grown-up', 'Relationship', 'Phone', 'Email', 'Children', 'Names and ages', 'Family Passes', 'School Kits', 'Amount (RWF)', 'Payment', 'Confirmation email', 'Status', 'Notes'],
  Organisations: ['Reference', 'Registered at', 'Organisation', 'Type', 'Contact', 'Phone', 'Email', 'Children planned', 'Children on list', 'Caregivers', 'Vehicle plate', 'Driver phone', 'Children list file', 'List status', 'Confirmation email', 'Status', 'Notes'],
  Companies: ['Reference', 'Registered at', 'Company', 'Contact', 'Job title', 'Phone', 'Email', 'Families', 'School Kits', 'Amount (RWF)', 'TIN', 'Payment', 'Confirmation email', 'Status', 'Notes'],
  Guests: ['Reference', 'Registered at', 'Name', 'Title', 'Organisation', 'Phone', 'Email', 'Invitation code', 'Attending', 'Confirmation email', 'Status', 'Notes'],
  Payments: ['Reference', 'Received at', 'Group', 'Name', 'Email', 'Phone used', 'Amount (RWF)', 'Method', 'MoMo transaction ID', 'Status', 'Receipt sent', 'Notes'],
  Emails: ['Queued at', 'Reference', 'To', 'Subject', 'Kind', 'Status', 'Sent at', 'Body']
};
const col_ = (tab, name) => HEADERS[tab].indexOf(name) + 1;
const EMAIL_HEAD = { Schools: 'School email', Sponsors: 'Email', Families: 'Email', Organisations: 'Email', Companies: 'Email', Guests: 'Email' };
const NAME_HEAD = { Schools: 'Head teacher', Sponsors: 'Name', Families: 'Grown-up', Organisations: 'Contact', Companies: 'Contact', Guests: 'Name' };

/* ---------- web endpoints ---------- */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'poster') return json_(poster_(p));
  if (p.action === 'stats') return json_(stats_());
  if (p.action === 'cheer') return json_(cheer_());
  return json_({ ok: true, message: 'Toto Eve 2027 registration receiver is running.' });
}

function doPost(e) {
  try {
    if (e.parameter && e.parameter.chango) return json_(changoWebhook_(e));
    const d = JSON.parse(e.postData.contents);
    const action = d.action || 'register';
    if (!/^TE27-(SCH|SPN|FAM|ORG|COM|VIP)-[A-Z0-9]{4,6}$/.test(String(d.ref || ''))) return json_({ ok: false, error: 'Invalid reference.' });
    // The website retries once if the line was busy: the same request id is never saved twice.
    const cache = CacheService.getScriptCache(), rid = String(d.rid || '').slice(0, 64);
    if (rid && cache.get('rid:' + rid)) return json_(JSON.parse(cache.get('rid:' + rid)));
    const ss = SpreadsheetApp.openById(SHEET_ID);
    let out;
    if (action === 'register') out = register_(ss, d);
    else if (action === 'payment') out = payment_(ss, d);
    else if (action === 'list') out = list_(ss, d);
    else if (action === 'give') out = give_(ss, d);
    else if (action === 'give_status') out = giveStatus_(ss, d);
    else out = { ok: false, error: 'Unknown action.' };
    if (rid && out.ok) cache.put('rid:' + rid, JSON.stringify(out), 21600);
    return json_(out);
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: err.message === 'busy' ? 'busy' : 'Server error.' });
  }
}

// Only the writing to the Sheet waits in line; saving files and sending emails happen outside it,
// so many people can register at the same moment.
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('busy');
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- registration ---------- */
function register_(ss, d) {
  const g = d.group, tab = GROUPS[g];
  if (!tab || CODES[d.ref.split('-')[1]] !== g) return { ok: false, error: 'Invalid registration.' };
  const f = d.fields || {}, people = (d.people || []).slice(0, 40), pupils = (d.pupils || []).slice(0, 300), now = new Date();
  const later = f.listLater === 'Later';
  const fileUrl = saveFile_(d.ref, d.file);
  let row, label, mail;

  if (g === 'school') {
    label = f.schoolName;
    row = [d.ref, now, f.schoolName, f.district, f.sector, f.headName, tel_(f.headPhone), f.email, (people[0] || {}).name, tel_((people[0] || {}).phone),
      Number(f.pupilsPlanned) || 0, pupils.length, people.length, f.busPlate, f.busDriver, tel_(f.driverPhone), fileUrl, later ? 'To send' : 'Received', '', 'New', ''];
    mail = schoolMail_(d, f, people, pupils, later);
  } else if (g === 'organisation') {
    label = f.orgName;
    row = [d.ref, now, f.orgName, f.orgType, f.contactName, tel_(f.phone), f.email, Number(f.children) || 0, pupils.length, people.length, f.vehiclePlate, tel_(f.driverPhone),
      fileUrl, later ? 'To send' : 'Received', '', 'New', ''];
    mail = orgMail_(d, f, people, pupils, later);
  } else if (g === 'sponsor') {
    const custom = f.tier === 'custom', co = f.tier === 'company';
    if (!custom && !TIERS[f.tier]) return { ok: false, error: 'Please choose a badge.' };
    if (!String(co ? f.company : f.fullName || '').trim()) return { ok: false, error: 'Please write your name.' };
    let amt, kids, badge;
    if (custom) {
      amt = Math.round(Number(String(f.amt || '').replace(/[^\d]/g, '')) || 0);
      if (amt < MIN_GIFT) return { ok: false, error: 'The smallest gift is RWF 5,000.' };
      if (amt > 1000000000) return { ok: false, error: 'For a gift this size, please call ' + PHONE + '.' };
      kids = Math.floor(amt / CHILD_DAY); badge = levelFor_(amt);
    } else if (co) {
      const packs = Math.max(1, Math.min(10, Math.round((Number(f.kidsCo) || 10) / 10)));
      amt = TIERS.company.amount * packs; kids = TIERS.company.kids * packs; badge = levelFor_(amt);
    } else { amt = TIERS[f.tier].amount; kids = TIERS[f.tier].kids; badge = f.tier; }
    const t = TIERS[badge], seats = !co && t.a > 0, yes = f.coming === 'Yes' && (co || seats);
    const adults = yes && !co ? (d.adults || []).slice(0, t.a).map(String) : [];
    const kidsList = yes && !co ? people.slice(0, t.c).map(p => p.name + (p.age ? ' (' + p.age + ')' : '')).join(', ') : '';
    const wall = co || t.wall ? String(f.wall || f.company || f.fullName || '') : '';
    row = [d.ref, now, t.name, amt, kids, co ? f.contactName : f.fullName, co ? f.company : '', f.jobTitle || '', tel_(f.phone), f.email, f.tin || '',
      wall, yes ? (co ? 'Yes, ' + kids + ' staff families' : 'Yes') : 'No', adults.join(', '), kidsList,
      'Awaiting gift', '', '', '', '', '', '', custom ? 'Own amount (Go beyond)' : '', ''];
    mail = sponsorMail_(d, f, t, badge, amt, kids, adults, kidsList, yes);
  } else if (g === 'family') {
    const kids = people.map(p => p.name + (p.age ? ' (' + p.age + ')' : '')).join(', ');
    row = [d.ref, now, f.parentName, f.relationship, tel_(f.phone), f.email, people.length, kids, people.length, Number(f.kits) || 0, Number(d.amount) || 0, 'Not paid', '', 'New', ''];
    mail = familyMail_(d, f, people);
  } else if (g === 'company') {
    row = [d.ref, now, f.company, f.contactName, f.jobTitle, tel_(f.phone), f.email, Number(f.families) || 0, Number(f.kits) || 0, Number(d.amount) || 0, f.tin, 'Not paid', '', 'New', ''];
    mail = companyMail_(d, f);
  } else {
    row = [d.ref, now, f.fullName, f.title, f.organisation, tel_(f.phone), f.email, f.code, f.attending, '', 'New', ''];
    mail = guestMail_(d, f);
  }
  const fresh = withLock_(() => {
    if (find_(ss, tab, d.ref)) return false;
    add_(ss, tab, row);
    if (g === 'school' || g === 'organisation') {
      addMany_(ss, 'Teachers', people.map((p, i) => [d.ref, label, p.name, tel_(p.phone), i === 0 ? 'In charge' : (g === 'school' ? 'Teacher' : 'Caregiver'), '']));
      addPupils_(ss, d.ref, label, pupils);
    }
    return true;
  });
  if (!fresh) return { ok: true, ref: d.ref, duplicate: true };
  const state = sendMail_(ss, f.email, mail.subject, mail.html, d.ref, g);
  setCell_(ss, tab, d.ref, col_(tab, 'Confirmation email'), state);
  return { ok: true, ref: d.ref, email: state };
}

/* ---------- payment reported on the website ---------- */
function payment_(ss, d) {
  const tab = GROUPS[CODES[d.ref.split('-')[1]]];
  const r = find_(ss, tab, d.ref);
  if (!r) return { ok: false, error: 'Reference not found.' };
  const sh = ss.getSheetByName(tab), vals = sh.getRange(r, 1, 1, HEADERS[tab].length).getValues()[0];
  const email = vals[col_(tab, EMAIL_HEAD[tab]) - 1] || d.email, name = vals[col_(tab, NAME_HEAD[tab]) - 1];
  const method = d.method === 'invoice' ? 'Invoice' : 'MoMo';
  withLock_(() => {
    add_(ss, 'Payments', [d.ref, new Date(), tab, name, email, tel_(d.phone), Number(d.amount) || 0, method, String(d.txn || '').slice(0, 40), method === 'Invoice' ? 'Invoice to send' : 'To check', '', '']);
    if (col_(tab, 'Payment')) sh.getRange(r, col_(tab, 'Payment')).setValue(method === 'Invoice' ? 'Invoice requested' : 'Sent, to check');
  });
  const m = method === 'Invoice' ? invoiceAckMail_(d, name) : payAckMail_(d, name);
  sendMail_(ss, email, m.subject, m.html, d.ref, 'payment');
  return { ok: true, ref: d.ref };
}

/* ---------- pupil or children list sent later ---------- */
function list_(ss, d) {
  const g = CODES[d.ref.split('-')[1]], tab = GROUPS[g];
  if (g !== 'school' && g !== 'organisation') return { ok: false, error: 'Invalid reference.' };
  const r = find_(ss, tab, d.ref);
  if (!r) return { ok: false, error: 'Reference not found.' };
  const sh = ss.getSheetByName(tab), vals = sh.getRange(r, 1, 1, HEADERS[tab].length).getValues()[0];
  const pupils = (d.pupils || []).slice(0, 300), fileUrl = saveFile_(d.ref, d.file), label = vals[2];
  withLock_(() => {
    addPupils_(ss, d.ref, label, pupils);
    sh.getRange(r, col_(tab, g === 'school' ? 'Pupils on list' : 'Children on list')).setValue(pupils.length);
    sh.getRange(r, col_(tab, g === 'school' ? 'Pupil list file' : 'Children list file')).setValue(fileUrl);
    sh.getRange(r, col_(tab, 'List status')).setValue('Received');
  });
  sendMail_(ss, vals[col_(tab, EMAIL_HEAD[tab]) - 1], 'We received your list (' + d.ref + ')',
    page_('List received', 'Thank you. We saved <b>' + pupils.length + '</b> names for <b>' + esc_(label) + '</b>.', d.ref, [], '<p style="margin:16px 0 0">We will call you if anything needs fixing.</p>'), d.ref, 'list');
  return { ok: true, ref: d.ref };
}

/* ---------- receipts: your team picks "Confirmed" in the Payments tab ---------- */
function onSheetEdit(e) {
  const sh = e.range.getSheet();
  if (sh.getName() === 'Sponsors') {   // one row or several pasted at once
    const c = col_('Sponsors', 'Gift status'), rg = e.range;
    if (c < rg.getColumn() || c > rg.getLastColumn()) return;
    const vals = sh.getRange(rg.getRow(), c, rg.getNumRows(), 1).getValues();
    vals.forEach((v, i) => { if (rg.getRow() + i >= 2 && String(v[0]) === 'Confirmed') confirmGift_(e.source, rg.getRow() + i, '', ''); });
    return;
  }
  if (sh.getName() !== 'Payments' || e.range.getRow() < 2) return;
  if (e.range.getColumn() !== col_('Payments', 'Status') || String(e.value) !== 'Confirmed') return;
  const row = e.range.getRow(), H = HEADERS.Payments, v = sh.getRange(row, 1, 1, H.length).getValues()[0];
  if (v[H.indexOf('Receipt sent')]) return;
  const ss = e.source, ref = v[0], tab = v[2];
  const m = receiptMail_(ref, v[H.indexOf('Name')], Number(v[H.indexOf('Amount (RWF)')]), v[H.indexOf('MoMo transaction ID')]);
  const state = sendMail_(ss, v[H.indexOf('Email')], m.subject, m.html, ref, 'receipt');
  sh.getRange(row, col_('Payments', 'Receipt sent')).setValue(state === 'Sent' ? new Date() : state);
  if (HEADERS[tab] && col_(tab, 'Payment')) setCell_(ss, tab, ref, col_(tab, 'Payment'), 'Paid');
}

/* ---------- sponsors: gifts, thank-you emails and posters ---------- */
// A gift is confirmed when your team picks "Confirmed" in the Sponsors tab, or (later) when Chango tells us.
function confirmGift_(ss, r, method, txn) {
  const sh = ss.getSheetByName('Sponsors'), H = HEADERS.Sponsors, C = n => H.indexOf(n) + 1;
  const v = withLock_(() => {
    const row = sh.getRange(r, 1, 1, H.length).getValues()[0];
    if (row[H.indexOf('Thank-you email')]) return null;   // already thanked
    sh.getRange(r, C('Gift status')).setValue('Confirmed');
    if (method && !row[H.indexOf('Paid with')]) sh.getRange(r, C('Paid with')).setValue(method);
    if (txn) sh.getRange(r, C('Transaction ID')).setValue(clean_(txn));
    sh.getRange(r, C('Gift confirmed at')).setValue(new Date());
    sh.getRange(r, C('Thank-you email')).setValue('Sending');
    return sh.getRange(r, 1, 1, H.length).getValues()[0];
  });
  if (!v) return 'Already sent';
  CacheService.getScriptCache().remove('stats');   // the live board shows the new badge within a minute
  const o = rowObj_('Sponsors', v), m = thankMail_(o);
  const state = sendMail_(ss, o['Email'], m.subject, m.html, o['Reference'], 'thank-you');
  sh.getRange(r, C('Thank-you email')).setValue(state === 'Sent' ? new Date() : state);
  return state;
}
function posterData_(o) {
  const tier = tierKey_(o['Level']), kids = Number(o['Children sponsored']);
  return { name: String(o['Company'] || o['Name'] || ''), tier: tier, kids: isFinite(kids) ? kids : TIERS[tier].kids, amt: Number(o['Gift (RWF)']) || TIERS[tier].amount };
}
// Poster links carry a key made from the reference and a private secret, so nobody can open someone else's poster by guessing.
function posterKey_(ref) {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('POSTER_SECRET');
  if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('POSTER_SECRET', secret); }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(ref), secret)).replace(/=+$/, '').slice(0, 16);
}
function posterLink_(ref) { return SITE_URL + '?thanks=' + ref + '&k=' + posterKey_(ref); }
function poster_(p) {
  const ref = String(p.ref || '').toUpperCase();
  if (!/^TE27-SPN-[A-Z0-9]{4,6}$/.test(ref) || String(p.k || '') !== posterKey_(ref)) return { ok: false, error: 'This poster link is not complete. Please use the button in your thank-you email.' };
  const ss = SpreadsheetApp.openById(SHEET_ID), r = find_(ss, 'Sponsors', ref);
  if (!r) return { ok: false, error: 'We could not find this sponsorship. Please call ' + PHONE + '.' };
  const o = rowObj_('Sponsors', ss.getSheetByName('Sponsors').getRange(r, 1, 1, HEADERS.Sponsors.length).getValues()[0]);
  if (o['Gift status'] !== 'Confirmed') return { ok: false, error: 'Your poster opens as soon as your gift is confirmed. Thank you for your patience.' };
  return { ok: true, poster: posterData_(o) };
}
function giveLink_(o) {
  const p = posterData_(o);
  return SITE_URL + '?ref=' + o['Reference'] + '&give=' + Number(o['Gift (RWF)']) + '&t=' + p.tier + '&n=' + p.kids + '&e=' + encodeURIComponent(o['Email'] || '') + '#register';
}

/* ---------- the live board on the website (Fill the Arena) ----------
 * The website asks for these totals every minute. They come from the confirmed gifts in the Sponsors tab,
 * plus the numbers in the Board tab (gifts received another way, and the second goal). Kept for 60 seconds,
 * so thousands of visitors never slow the Sheet down. Individuals show as first name + initial ("Aline U.");
 * Champions and up show the name they chose for the Sponsors' Wall. */
function stats_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('stats');
  if (hit) return JSON.parse(hit);
  const ss = SpreadsheetApp.openById(SHEET_ID), sh = ss.getSheetByName('Sponsors'), H = HEADERS.Sponsors;
  let children = 0, badges = 0; const wall = [];
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, H.length).getValues().forEach(v => {
    const o = rowObj_('Sponsors', v);
    if (o['Gift status'] !== 'Confirmed') return;
    const p = posterData_(o), at = o['Gift confirmed at'] instanceof Date ? o['Gift confirmed at'] : new Date();
    children += p.kids; badges++;
    const shown = o["Sponsors' Wall"] ? String(o["Sponsors' Wall"]) : o['Company'] ? String(o['Company']) : short_(o['Name']);
    wall.push({ name: shown, tier: p.tier, at: at.toISOString(), honour: String(o['In honour of'] || ''), co: !!(o["Sponsors' Wall"] || o['Company']) });
  });
  wall.sort((x, y) => y.at < x.at ? -1 : 1);
  const b = board_(), sc = ss.getSheetByName('Schools');
  const schools = (sc ? Math.max(0, sc.getLastRow() - 1) : 0) + b.extraSchools;
  const cheers = Number(PropertiesService.getScriptProperties().getProperty('CHEERS') || 0) + Number(cache.get('cheers_pending') || 0);
  const out = { ok: true, children: children + b.extraChildren, badges: badges + b.extraBadges, schools: schools, cheers: cheers, wall: wall.slice(0, 300),
    encore: { open: b.encoreOpen, progress: b.encoreProgress } };
  cache.put('stats', JSON.stringify(out), 60);
  return out;
}
// The Cheer button on the live board. Cheers are counted in memory and saved at most every 30 seconds,
// with their own lock, so a crowd cheering never slows down registrations.
function cheer_() {
  const cache = CacheService.getScriptCache(), lock = LockService.getUserLock();
  const minute = 'cheers_' + Math.floor(Date.now() / 60000), inMin = Number(cache.get(minute) || 0);
  if (inMin > 3000) return { ok: true };   // ignore floods
  if (!lock.tryLock(1500)) return { ok: true };
  try {
    cache.put(minute, String(inMin + 1), 120);
    const pending = Number(cache.get('cheers_pending') || 0) + 1, last = Number(cache.get('cheers_saved') || 0);
    if (Date.now() - last > 30000) {
      const props = PropertiesService.getScriptProperties();
      props.setProperty('CHEERS', String(Number(props.getProperty('CHEERS') || 0) + pending));
      cache.put('cheers_pending', '0', 21600); cache.put('cheers_saved', String(Date.now()), 21600);
    } else cache.put('cheers_pending', String(pending), 21600);
  } finally { lock.releaseLock(); }
  return { ok: true };
}
function short_(n) { const p = String(n || '').trim().split(/\s+/); return p[0] + (p[1] ? ' ' + p[1][0] + '.' : ''); }
const BOARD_DEFAULTS = [
  ['Extra children', 0, 'Children sponsored outside the website (cash, bank, partners). Added to the live board.'],
  ['Extra badges', 0, 'Badges earned outside the website. Added to the badge count.'],
  ['Extra schools', 0, 'Schools confirmed outside the website. Added to "Schools on board".'],
  ['Encore open', false, 'TRUE shows the second goal (Toto School) on the board, even before the arena is full.'],
  ['Encore progress', 0, 'Progress of the second goal, from 0 to 1 (0.5 = halfway).']
];
function board_() {
  const sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Board'), m = {};
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => { m[String(r[0]).trim()] = r[1]; });
  const num = k => Math.max(0, Number(m[k]) || 0);
  return { extraChildren: Math.round(num('Extra children')), extraBadges: Math.round(num('Extra badges')), extraSchools: Math.round(num('Extra schools')),
    encoreOpen: m['Encore open'] === true || /^(true|yes|1)$/i.test(String(m['Encore open'] || '')), encoreProgress: Math.min(1, num('Encore progress')) };
}

/* ---------- Chango (online giving) ----------
 * When Chango gives us API access:
 * 1. Project Settings > Script Properties: add CHANGO_KEY with the key Chango gives you (never paste it in this file).
 * 2. Fill in changoStart_ and changoCheck_ below with Chango's real addresses and fields.
 * 3. Give Chango this notification address: your web app link followed by ?chango=1
 * 4. Set CHANGO.live = true at the top of this file, and chango:{live:true} on the website. Deploy a new version.
 * 5. Run sendGivingLinks once: it emails every sponsor whose gift is still awaited a link to give online.
 */
function give_(ss, d) {
  if (!CHANGO.live) return { ok: false, error: 'Online giving opens very soon. Call or WhatsApp ' + PHONE + ' to give today.' };
  const r = find_(ss, 'Sponsors', d.ref);
  if (!r) return { ok: false, error: 'Reference not found.' };
  const sh = ss.getSheetByName('Sponsors'), o = rowObj_('Sponsors', sh.getRange(r, 1, 1, HEADERS.Sponsors.length).getValues()[0]);
  if (o['Gift status'] === 'Confirmed') return { ok: true, pending: true };
  const p = posterData_(o);
  const res = changoStart_({ ref: d.ref, amount: Number(o['Gift (RWF)']), method: d.method === 'card' ? 'card' : 'momo', phone: d.phone || '',
    email: o['Email'], name: o['Company'] || o['Name'],
    back: SITE_URL + '?ref=' + d.ref + '&gave=1&give=' + Number(o['Gift (RWF)']) + '&t=' + p.tier + '&n=' + p.kids + '#register' });
  if (res.txn) withLock_(() => { sh.getRange(r, col_('Sponsors', 'Transaction ID')).setValue(clean_(res.txn)); sh.getRange(r, col_('Sponsors', 'Paid with')).setValue('Chango'); });
  return { ok: true, checkoutUrl: res.checkoutUrl || '', pending: !res.checkoutUrl };
}
function giveStatus_(ss, d) {
  const r = find_(ss, 'Sponsors', d.ref);
  if (!r) return { ok: false, error: 'Reference not found.' };
  const sh = ss.getSheetByName('Sponsors');
  let o = rowObj_('Sponsors', sh.getRange(r, 1, 1, HEADERS.Sponsors.length).getValues()[0]);
  if (o['Gift status'] !== 'Confirmed' && CHANGO.live && o['Transaction ID']) {
    const st = changoCheck_(String(o['Transaction ID']), d.ref);
    if (st === 'failed') return { ok: true, paid: false, failed: true };
    if (st === 'paid') { confirmGift_(ss, r, 'Chango', ''); o = rowObj_('Sponsors', sh.getRange(r, 1, 1, HEADERS.Sponsors.length).getValues()[0]); }
  }
  return o['Gift status'] === 'Confirmed' ? { ok: true, paid: true, poster: posterData_(o) } : { ok: true, paid: false };
}
function changoStart_(p) {
  // TODO(Chango): start a payment with Chango's API and return { checkoutUrl } for a payment page, or { txn } for a phone prompt.
  // Example shape (replace with Chango's real address and field names):
  // const res = UrlFetchApp.fetch('https://CHANGO-API/payments', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
  //   headers: { Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty('CHANGO_KEY') },
  //   payload: JSON.stringify({ amount: p.amount, currency: 'RWF', reference: p.ref, phone: p.phone, method: p.method, email: p.email, return_url: p.back }) });
  // const j = JSON.parse(res.getContentText());
  // return { checkoutUrl: j.checkout_url, txn: j.id };
  throw new Error('Chango is not connected yet.');
}
function changoCheck_(txn, ref) {
  // TODO(Chango): ask Chango for the status of this payment. Return 'paid', 'failed' or 'pending'.
  return 'pending';
}
function changoWebhook_(e) {
  // TODO(Chango): read Chango's notification, then check it with changoCheck_ before trusting it.
  // const j = JSON.parse(e.postData.contents), ref = String(j.reference || ''), txn = String(j.id || '');
  // if (/^TE27-SPN-/.test(ref) && changoCheck_(txn, ref) === 'paid') {
  //   const ss = SpreadsheetApp.openById(SHEET_ID), r = find_(ss, 'Sponsors', ref);
  //   if (r) confirmGift_(ss, r, 'Chango', txn);
  // }
  return { ok: true };
}
// Run once when Chango is live: emails every sponsor still awaiting their gift a link to give online.
function sendGivingLinks() {
  if (!CHANGO.live) { console.log('Switch CHANGO.live to true first.'); return; }
  const ss = SpreadsheetApp.openById(SHEET_ID), sh = ss.getSheetByName('Sponsors'), H = HEADERS.Sponsors;
  if (sh.getLastRow() < 2) return;
  let n = 0;
  sh.getRange(2, 1, sh.getLastRow() - 1, H.length).getValues().forEach((v, i) => {
    const o = rowObj_('Sponsors', v);
    if (o['Gift status'] !== 'Awaiting gift' || o['Giving link sent']) return;
    const html = page_('You can now give online', 'Hello ' + esc_(first_(o['Name'])) + ', online giving with Chango is open. Your ' + esc_(o['Level']) + ' gift of <b>' + rwf_(o['Gift (RWF)']) + '</b> ' + giftTxt_(o['Children sponsored'], o['Gift (RWF)']) + '.', o['Reference'], [], btn_('Give ' + rwf_(o['Gift (RWF)']) + ' now', giveLink_(o)));
    const state = sendMail_(ss, o['Email'], 'Give online now: your Toto Eve 2027 sponsorship (' + o['Reference'] + ')', html, o['Reference'], 'giving link');
    sh.getRange(i + 2, col_('Sponsors', 'Giving link sent')).setValue(state === 'Sent' ? new Date() : state);
    n++;
  });
  console.log('Giving links sent or queued: ' + n);
}

/* ---------- one-time setup ---------- */
function setup() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  Object.keys(HEADERS).forEach(name => {
    const sh = tab_(ss, name), H = HEADERS[name];
    const cur = sh.getRange(1, 1, 1, H.length).getValues()[0];
    if (cur.join('|') !== H.join('|')) {
      if (sh.getLastRow() > 1) console.warn('Tab "' + name + '" already has rows in the old layout. Check them.');
      sh.getRange(1, 1, 1, H.length).setValues([H]);
    }
    sh.getRange(1, 1, 1, H.length).setFontWeight('bold').setBackground('#15284B').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  });
  const pay = ss.getSheetByName('Payments');
  pay.getRange(2, col_('Payments', 'Status'), 999, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['To check', 'Confirmed', 'Problem', 'Invoice to send', 'Invoice sent'], true).build());
  const spn = ss.getSheetByName('Sponsors');
  spn.getRange(2, col_('Sponsors', 'Gift status'), 4999, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['Awaiting gift', 'Confirmed', 'Cancelled'], true).build());
  spn.getRange(2, col_('Sponsors', 'Gift (RWF)'), 4999, 1).setNumberFormat('#,##0');
  posterKey_('TE27-SPN-TEST');   // creates the private key that protects poster links
  const bd = ss.getSheetByName('Board');
  const have = bd.getLastRow() > 1 ? bd.getRange(2, 1, bd.getLastRow() - 1, 1).getValues().map(r => String(r[0]).trim()) : [];
  const missing = BOARD_DEFAULTS.filter(r => have.indexOf(r[0]) < 0);   // adds new settings, keeps your values
  if (missing.length) bd.getRange(bd.getLastRow() + 1, 1, missing.length, 3).setValues(missing);
  ss.getSheetByName('Emails').hideColumns(HEADERS.Emails.length);
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('sendWaitingEmails').timeBased().everyHours(1).create();
  DriveApp.getFolderById(FOLDER_ID).getName();
  const me = Session.getEffectiveUser().getEmail();
  if (me) MailApp.sendEmail({ to: me, subject: 'Toto Eve 2027: registration emails are working', name: SENDER_NAME,
    htmlBody: page_('It works', 'This is how the confirmation emails look. Emails left today: ' + MailApp.getRemainingDailyQuota() + '.', 'TE27-TEST-0000', DAY_ROWS, '') });
  console.log('Setup done. Emails left today: ' + MailApp.getRemainingDailyQuota());
}

/* emails that waited for the daily limit */
function sendWaitingEmails() {
  const ss = SpreadsheetApp.openById(SHEET_ID), sh = ss.getSheetByName('Emails'), H = HEADERS.Emails;
  if (!sh || sh.getLastRow() < 2) return;
  sh.getRange(2, 1, sh.getLastRow() - 1, H.length).getValues().forEach((v, i) => {
    if (v[5] !== 'Waiting' || MailApp.getRemainingDailyQuota() < 1) return;
    MailApp.sendEmail({ to: v[2], subject: v[3], htmlBody: v[7], name: SENDER_NAME, replyTo: REPLY_TO });
    sh.getRange(i + 2, 6, 1, 2).setValues([['Sent', new Date()]]);
  });
}

/* ---------- email texts ---------- */
const DAY_ROWS = [['Date', 'Monday 28 December 2026'], ['Doors open', '10:30'], ['Place', 'BK Arena, Remera, Kigali']];
const H3 = 'font-family:Arial,sans-serif;font-size:17px;color:#15284B;margin:22px 0 8px';

function schoolMail_(d, f, people, pupils, later) {
  const rows = DAY_ROWS.concat([['School', f.schoolName], ['Pupils', pupils.length || f.pupilsPlanned], ['Teachers', people.length], ['Teacher in charge', (people[0] || {}).name || '']]);
  let extra = '<h3 style="' + H3 + '">Please bring</h3><ul style="margin:0;padding-left:20px">' +
    '<li>Every pupil in school uniform</li><li>The teachers you listed, who stay all day</li><li>Your school bus</li><li>This reference number</li></ul>';
  if (later) extra += '<p style="margin:18px 0 0">We still need your pupil list, by 21 December.</p>' + btn_('Upload the pupil list', SITE_URL + '?ref=' + d.ref + '&list=1#register');
  return { subject: 'Your school is registered for Toto Eve 2027 (' + d.ref + ')',
    html: page_('Your school is registered', 'Hello ' + esc_(f.headName) + ', <b>' + esc_(f.schoolName) + '</b> is registered for Toto Eve 2027. We will confirm your place by phone or email.', d.ref, rows, extra) };
}
function orgMail_(d, f, people, pupils, later) {
  const rows = DAY_ROWS.concat([['Organisation', f.orgName], ['Children', pupils.length || f.children], ['Caregivers', people.length]]);
  let extra = '<p style="margin:18px 0 0">We will call you to confirm your seats and any contribution.</p>';
  if (later) extra += '<p style="margin:12px 0 0">Please send the children list by 21 December.</p>' + btn_('Upload the children list', SITE_URL + '?ref=' + d.ref + '&list=1#register');
  return { subject: 'You are registered for Toto Eve 2027 (' + d.ref + ')',
    html: page_('You are registered', 'Hello ' + esc_(f.contactName) + ', <b>' + esc_(f.orgName) + '</b> is registered for Toto Eve 2027.', d.ref, rows, extra) };
}
function familyMail_(d, f, people) {
  const rows = DAY_ROWS.concat([['Children', people.map(p => p.name + ' (' + p.age + ')').join(', ')], ['School Kits', Number(f.kits) || 0], ['To pay', rwf_(d.amount)]]);
  return { subject: 'Your Toto Eve 2027 place is saved (' + d.ref + ')',
    html: page_('Your place is saved', 'Hello ' + esc_(f.parentName) + ', thank you for registering. Your place is confirmed once we receive your payment.', d.ref, rows, payBlock_(d.ref, d.amount, f.email)) };
}
function companyMail_(d, f) {
  const rows = DAY_ROWS.concat([['Company', f.company], ['Staff families', f.families], ['School Kits', Number(f.kits) || 0], ['To pay', rwf_(d.amount)]]);
  return { subject: 'Toto Eve 2027: ' + f.company + ' is registered (' + d.ref + ')',
    html: page_('Your company is registered', 'Hello ' + esc_(f.contactName) + ', thank you for bringing your staff families. Please send us their names by 21 December.', d.ref, rows,
      payBlock_(d.ref, d.amount, f.email) + '<p style="margin:14px 0 0">Need an invoice instead? Reply to this email.</p>') };
}
function guestMail_(d, f) {
  const yes = String(f.attending || '').indexOf('Yes') === 0;
  return { subject: yes ? 'See you at Toto Eve 2027 (' + d.ref + ')' : 'Thank you for letting us know',
    html: page_(yes ? 'We look forward to welcoming you' : 'Thank you for your reply', 'Dear ' + esc_(f.fullName) + ', ' + (yes ? 'your attendance is confirmed. Your seat details will follow.' : 'we are sorry you cannot join us this time.'), d.ref, yes ? DAY_ROWS : [], '') };
}
function sponsorMail_(d, f, t, badge, amt, kids, adults, kidsList, yes) {
  const co = f.tier === 'company', who = co ? f.contactName : f.fullName;
  const rows = [['Your badge', t.name], ['Your gift', rwf_(amt)]];
  if (kids) rows.push(['Children you sponsor', kids]);
  if (co) rows.push(['Company or group', f.company]);
  if (f.wall && (co || t.wall)) rows.push(["Sponsors' Wall", f.wall]);
  if (yes) rows.push(['Coming on the day', co ? kids + ' staff families (1 adult + 1 child each)' : adults.concat(kidsList ? [kidsList] : []).join(', ')]);
  let extra = giveBlock_(d.ref, amt, badge, kids, f.email);
  if (yes && co) extra += '<p style="margin:14px 0 0">We will send you a short form for your staff families' + "'" + ' names. Please send it by 21 December.</p>';
  if (yes) extra += '<h3 style="' + H3 + '">The day</h3>' + DAY_ROWS.map(r => '<p style="margin:0">' + esc_(r[0]) + ': <b>' + esc_(r[1]) + '</b></p>').join('');
  return { subject: 'Thank you for joining Fill the Arena (' + d.ref + ')',
    html: page_(yes ? 'Your place is saved' : 'Your pledge is saved', 'Hello ' + esc_(first_(who)) + ', thank you for choosing the <b>' + esc_(t.name) + '</b> badge. Your gift of <b>' + rwf_(amt) + '</b> ' + giftTxt_(kids, amt) + '.', d.ref, rows, extra) };
}
function giveBlock_(ref, amt, tier, kids, email) {
  let h = '<h3 style="' + H3 + '">How to give</h3>';
  if (CHANGO.live) h += '<p style="margin:0">Give online with mobile money or a card, through Chango.</p>' + btn_('Give ' + rwf_(amt) + ' now', SITE_URL + '?ref=' + ref + '&give=' + amt + '&t=' + tier + '&n=' + kids + '&e=' + encodeURIComponent(email || '') + '#register');
  else h += '<p style="margin:0">Online giving with Chango opens very soon. We will email you the link as soon as it is ready.</p><p style="margin:10px 0 0">Want to give today? Call or WhatsApp <b>' + PHONE + '</b> and mention your reference.</p>';
  return h + '<p style="margin:14px 0 0">Once your gift is in, we send your receipt and your badge poster to post on your story, and your name joins the Wall of Badges.</p>';
}
function thankMail_(o) {
  const ref = o['Reference'], p = posterData_(o), name = o['Company'] || first_(o['Name']), coming = String(o['Coming on the day']).indexOf('Yes') === 0;
  const rows = [['Your badge', o['Level']], ['Gift received', rwf_(o['Gift (RWF)'])]];
  if (p.kids) rows.push(['Children you sponsor', p.kids]);
  if (o['Transaction ID']) rows.push(['Transaction ID', o['Transaction ID']]);
  if (o['Company'] && o['TIN']) rows.push(['TIN', o['TIN']]);
  let extra = btn_('Get your badge poster', posterLink_(ref)) +
    '<h3 style="' + H3 + '">Pass the challenge on</h3><p style="margin:0">Post your badge poster on your WhatsApp or Instagram story and tag three friends. They have 48 hours to earn a badge and pass it on. Here is a caption you can copy:</p>' +
    '<div style="white-space:pre-wrap;background:#EEF3FB;border-radius:12px;padding:14px;margin-top:10px;font-size:15px;line-height:1.45;color:#15284B">' + esc_(caption_(p.tier, p.kids, p.amt)) + '</div>';
  if (coming) extra += '<h3 style="' + H3 + '">See you at BK Arena</h3>' + DAY_ROWS.map(r => '<p style="margin:0">' + esc_(r[0]) + ': <b>' + esc_(r[1]) + '</b></p>').join('') + '<p style="margin:10px 0 0">Show this email or your reference at the gate.</p>';
  return { subject: 'Your ' + o['Level'] + ' badge is ready! (' + ref + ')',
    html: page_('Thank you, ' + name + '!', 'Your gift is in, and you earned the <b>' + esc_(o['Level']) + '</b> badge. Your gift ' + giftTxt_(p.kids, p.amt) + '. Your name is now on the Wall of Badges.', ref, rows, extra) };
}
function payAckMail_(d, name) {
  return { subject: 'We received your payment details (' + d.ref + ')',
    html: page_('Payment received for checking', 'Hello ' + esc_(name) + ', we received your MoMo payment details. We check them and send your receipt, usually within one working day.', d.ref,
      [['Amount', rwf_(d.amount)], ['MoMo transaction ID', d.txn], ['Phone used', d.phone]], '') };
}
function invoiceAckMail_(d, name) {
  return { subject: 'Your invoice is on its way (' + d.ref + ')',
    html: page_('Invoice requested', 'Hello ' + esc_(name) + ', we will email your invoice within one working day. Your seats are confirmed when payment arrives.', d.ref, [['Amount', rwf_(d.amount)]], '') };
}
function receiptMail_(ref, name, amount, txn) {
  return { subject: 'Payment confirmed: see you at Toto Eve 2027 (' + ref + ')',
    html: page_('Payment confirmed', 'Hello ' + esc_(name) + ', we received your payment. Your place at Toto Eve 2027 is confirmed.', ref,
      [['Amount paid', rwf_(amount)], ['MoMo transaction ID', txn]].concat(DAY_ROWS), '<p style="margin:18px 0 0">Show this email or your reference number at the gate.</p>') };
}
function payBlock_(ref, amount, email) {
  let h = '<h3 style="' + H3 + '">How to pay</h3>';
  if (MOMO.code) {
    const dial = MOMO.dial.replace('{code}', MOMO.code).replace('{amount}', amount);
    h += '<ol style="margin:0;padding-left:20px"><li>Dial <b>' + esc_(dial) + '</b></li><li>Check that the name on your screen is <b>' + esc_(MOMO.name) + '</b></li><li>Enter <b>' + Number(amount).toLocaleString('en-US') + '</b>, then your PIN</li></ol>';
  } else {
    h += '<p style="margin:0">We will send you the MoMo payment details shortly.</p>';
  }
  return h + btn_('I have paid: confirm my payment', SITE_URL + '?ref=' + ref + '&pay=' + amount + '&e=' + encodeURIComponent(email || '') + '#register');
}

/* ---------- email layout ---------- */
function page_(title, intro, ref, rows, extra) {
  const table = rows.length ? '<table role="presentation" width="100%" style="border-collapse:collapse;margin-top:18px;font-size:15px">' +
    rows.map(r => '<tr><td style="padding:9px 0;border-bottom:1px solid #E3E8F2;color:#64708A">' + esc_(r[0]) + '</td><td style="padding:9px 0;border-bottom:1px solid #E3E8F2;color:#15284B;font-weight:bold;text-align:right">' + esc_(r[1]) + '</td></tr>').join('') + '</table>' : '';
  return '<div style="background:#EEF3FB;padding:24px 12px;font-family:Arial,sans-serif;color:#3B4762;line-height:1.55">' +
    '<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;border-collapse:collapse">' +
    '<tr><td style="background:#0B1530;padding:22px 26px"><img src="' + SITE_URL + 'assets/toto-white.png" alt="Toto" height="40" style="display:block;height:40px;width:auto"></td></tr>' +
    '<tr><td style="padding:26px">' +
    '<h1 style="font-family:Arial,sans-serif;font-size:24px;color:#15284B;margin:0 0 10px">' + esc_(title) + '</h1>' +
    '<p style="margin:0">' + intro + '</p>' +
    '<p style="margin:18px 0 4px;color:#64708A;font-size:14px">Your reference</p>' +
    '<p style="margin:0;font-size:26px;font-weight:bold;color:#C81E6A;letter-spacing:1px">' + esc_(ref) + '</p>' +
    table + (extra || '') +
    '</td></tr><tr><td style="background:#F4B12A;padding:16px 26px;color:#15284B;font-size:14px">Questions? Call or WhatsApp <b>' + PHONE + '</b>, or reply to this email.<br>Toto Eve 2027 is organised by Casmir Foundation.</td></tr></table></div>';
}
function btn_(label, url) {
  return '<p style="margin:18px 0 0"><a href="' + url + '" style="display:inline-block;background:#C81E6A;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:999px">' + esc_(label) + '</a></p>';
}

/* ---------- helpers ---------- */
function sendMail_(ss, to, subject, html, ref, kind) {
  to = String(to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) return 'No email';
  try {
    if (MailApp.getRemainingDailyQuota() > 0) {
      MailApp.sendEmail({ to: to, subject: subject, htmlBody: html, name: SENDER_NAME, replyTo: REPLY_TO });
      return 'Sent';
    }
  } catch (err) { console.error(err); }
  addLocked_(ss, 'Emails', [new Date(), ref, to, subject, kind, 'Waiting', '', html]);
  return 'Waiting';
}
function saveFile_(ref, file) {
  if (!file || !file.data) return '';
  const blob = Utilities.newBlob(Utilities.base64Decode(file.data), file.type || 'application/octet-stream', ref + ' · ' + String(file.name || 'list').slice(0, 80));
  return DriveApp.getFolderById(FOLDER_ID).createFile(blob).getUrl();
}
function addPupils_(ss, ref, label, pupils) {
  addMany_(ss, 'Pupils', pupils.map((p, i) => [ref, label, i + 1, p.name, p.sex, p.age, p.cls, p.parent, tel_(p.phone), p.consent, p.teacher, p.medical, p.support, '']));
}
function find_(ss, tab, ref) {
  const sh = ss.getSheetByName(tab);
  if (!sh || sh.getLastRow() < 2) return 0;
  const hit = sh.getRange(2, 1, sh.getLastRow() - 1, 1).createTextFinder(ref).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}
function setCell_(ss, tab, ref, col, value) { const r = find_(ss, tab, ref); if (r && col) ss.getSheetByName(tab).getRange(r, col).setValue(value); }
function tab_(ss, name) { return ss.getSheetByName(name) || ss.insertSheet(name); }
function add_(ss, tab, row) { tab_(ss, tab).appendRow(row.map(clean_)); }
function addLocked_(ss, tab, row) { withLock_(() => add_(ss, tab, row)); }
function addMany_(ss, tab, rows) {
  if (!rows.length) return;
  const sh = tab_(ss, tab);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows.map(r => r.map(clean_)));
}
// Keeps phone numbers as text, and stops anything typed from running as a formula.
function tel_(v) { v = String(v || '').trim(); return v ? "'" + v : ''; }
function clean_(v) {
  if (v instanceof Date || typeof v === 'number') return v;
  v = String(v == null ? '' : v);
  if (v.charAt(0) === "'") return v.slice(0, 500);
  if (v.charAt(0) === '<') return v;                       // email bodies in the Emails tab
  v = v.slice(0, 500);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}
function first_(s) { return String(s || '').trim().split(/\s+/)[0] || ''; }
function kidsTxt_(n) { n = Number(n) || 0; return n === 1 ? '1 child from a public school' : n + ' children from public schools'; }
function rowObj_(tab, v) { const o = {}; HEADERS[tab].forEach((h, i) => { o[h] = v[i]; }); return o; }
function rwf_(n) { return 'RWF ' + Number(n || 0).toLocaleString('en-US'); }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
