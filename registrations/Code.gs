/**
 * Toto Eve 2027 · registration receiver
 * Saves every registration from www.cirq360.com (English and Kinyarwanda pages) into the Google Sheet
 * "Toto Eve 2027 · Registrations" and sends each person a confirmation email.
 *
 * Schools and groups (youth centres, churches, communities, NGOs) join the waitlist in the Groups tab.
 * Each group either covers half of each child's day (RWF 15,000 per child, own transport) or asks for full sponsorship.
 *   - Pick "Approved" in the Status column: the group gets an email confirming their places
 *     (and, if they cover half, how to send it).
 *   - Pick "Confirmed" in the Half status column when their half arrives: they get a thank-you email with the
 *     Toto Partner badge poster, and their name joins the Wall of Badges.
 * Sponsors give any amount. Every RWF 30,000 brings one child, and badges start at RWF 30,000:
 * Toto Friend, Toto Champion (from RWF 150,000) and Toto Hero (from RWF 1,350,000). The amount is always worked out here.
 *   - Pick "Confirmed" in the Gift status column of the Sponsors tab when a gift arrives: the sponsor gets a
 *     thank-you email (with their badge poster from RWF 30,000) and joins the live board within a minute.
 * The Board tab adds gifts and schools confirmed another way and switches on the second goal.
 * Online giving with Chango plugs in below (see "Chango") once their API details arrive.
 *
 * Setup (once, about 5 minutes, on a computer):
 * 1. Open the Sheet > Extensions > Apps Script. Delete what is there, paste this whole file, press Save.
 * 2. At the top choose the function "setup" and press Run. Allow access when Google asks
 *    (if it says the app is not verified: Advanced > Go to project). It prepares the tabs,
 *    switches on the emails and sends you a test email.
 * 3. Deploy > New deployment > gear icon > Web app. Execute as: Me. Who has access: Anyone. Deploy.
 * 4. Copy the Web app URL (ends in /exec) and send it to whoever updates the website (submitUrl in index.html).
 *
 * Updating from an earlier version (keeps your data and the same link):
 * paste this whole file, Save, Run "setup" once, then Deploy > Manage deployments > pencil (Edit) >
 * Version: New version > Deploy. Never make a "New deployment": that changes the link the website uses.
 *
 * Capacity: a Google Sheet holds 10 million cells, far more than 10,000 registrations need.
 * Email limits: a free Gmail account can email 100 people a day, Google Workspace 1,500.
 * If the limit is reached, emails wait in the "Emails" tab and go out automatically within the hour they can.
 */

const SHEET_ID = '1vbCiL-taLA7Uf3xM-YMJ-xSP5PWlo5j0bGVR4HCtfGw';
const FOLDER_ID = '1G9VtB08_F8evI2JQ4_ygGgpBgfg58UAm';            // Drive folder "Uploaded lists"
const SITE_URL = 'https://www.cirq360.com/';
const REPLY_TO = 'casmirfoundation@gmail.com';
// Emails go out from this address when the Google account running this script can send as it
// (Gmail > Settings > Accounts > "Send mail as"), or when the script runs under this account itself.
// Otherwise they go out from the account running the script, with replies still coming to REPLY_TO.
const FROM_EMAIL = 'casmirfoundation@gmail.com';
const PHONE = '+250 789 870 584';
const SENDER_NAME = 'Toto Eve 2027';
const MOMO = { code: '', name: '', dial: '*182*8*1*{code}#' };      // older pay-by-MoMo links only
const CHANGO = { live: false };   // true only once Chango gives API access (see "Chango" below)
// The Fill the Arena campaign page on Chango, where people pay today. After paying they tap "I've paid" on the website.
const SINC_LINK = 'https://sinc.events/toto-eve-2-3888';   // tickets and sponsorships are booked and paid on Sinc
const CHANGO_LINK = SINC_LINK;   // true once Chango is connected (see "Chango" below); set chango.live on the website too
// Fill the Arena badges, the same as on the website. The badge always follows the amount given.
// a / c: seats (adults / children) that come with the badge. wall: name goes on the Sponsors' Wall.
const TIERS = {
  friend: { name: 'Toto Friend', amount: 30000, a: 0, c: 0 },
  hero: { name: 'Toto Hero', amount: 100000, a: 0, c: 0 },
  champion: { name: 'Toto Champion', amount: 300000, a: 0, c: 0, wall: 1 },
  busload: { name: 'Toto Busload', amount: 1000000, a: 0, c: 0, wall: 1 }
};
const PARTNER = 'Toto Partner';   // the badge of a school or group that covers half
const SEAT_KID = 20000, SEAT_ADULT = 10000, FAMILY_MAX = 10;   // families: per child, and the parent or guardian with them
const CHILD_DAY = 30000, GROUP_HALF = 15000, MAX_GROUP = 300, MAX_GIFT = 1000000000;
function levelFor_(a) { let k = ''; Object.keys(TIERS).forEach(x => { if (Number(a) >= TIERS[x].amount) k = x; }); return k; }
// what a gift does, in words (the same wording as the website)
function giftTxt_(n) { n = Number(n) || 0; return n >= 1 ? 'brings ' + kidsTxt_(n) + ' to Toto Eve' : 'helps bring a child to Toto Eve'; }
function caption_(p) {
  if (p.tier === 'partner') return (p.name || 'Our school') + ' is bringing ' + kidsTxt_(p.kids || 1) + ' to Toto Eve 2027, and we just earned the Toto Partner badge! For the first time, BK Arena opens its doors to a day just for children.\n\n' +
    'We challenge (tag 3 schools or groups here) to bring their children too, or to sponsor a child.\n' + SITE_URL + '\n#FillTheArena #TotoEve2027';
  const t = TIERS[p.tier];
  return (t ? 'I just earned my ' + t.name + ' badge for Toto Eve 2027!' : 'I just gave to Toto Eve 2027!') + ' My gift ' + giftTxt_(p.kids) + '. For the first time, BK Arena opens its doors to a day just for children, and we are filling it together.\n\n' +
    'I challenge you, (tag 3 friends here), to earn your badge in the next 48 hours. Every gift counts, and badges start at RWF 30,000.\n' + SITE_URL + '\n#FillTheArena #TotoEve2027';
}

const GROUPS = { school: 'Groups', sponsor: 'Sponsors', family: 'Families', organisation: 'Groups', company: 'Companies', guest: 'Guests' };
const CODES = { SCH: 'school', SPN: 'sponsor', FAM: 'family', ORG: 'organisation', COM: 'company', VIP: 'guest', V: 'volunteer' };
const HEADERS = {
  Groups: ['Reference', 'Registered at', 'Type', 'Name', 'District', 'Sector', 'Contact', 'Role', 'Phone', 'Email', 'Children', 'Adults', 'Support', 'Half (RWF)', 'Leaders',
    'Children on list', 'Children list file', 'List status', 'Language', 'Confirmation email', 'Status', 'Approval email', 'Half status', 'Paid with', 'Transaction ID',
    'Half confirmed at', 'Thank-you email', 'Giving link sent', 'Notes', 'Own adults', 'Own transport', 'Vehicles', 'Estimate (RWF)'],
  Pupils: ['Reference', 'School or organisation', 'No.', 'Name', 'Sex', 'Age', 'Class', 'Parent or guardian', 'Parent phone', 'Consent', 'Teacher in charge', 'Medical needs', 'Support needs', 'Notes'],
  Teachers: ['Reference', 'School or organisation', 'Name', 'Phone', 'Role', 'Notes'],
  Sponsors: ['Reference', 'Registered at', 'Level', 'Gift (RWF)', 'Children sponsored', 'Name', 'Company', 'Job title', 'Phone', 'Email', 'TIN', "Sponsors' Wall", 'Coming on the day', 'Adults', 'Children (age)',
    'Gift status', 'Paid with', 'Transaction ID', 'Gift confirmed at', 'Confirmation email', 'Giving link sent', 'Thank-you email', 'Notes', 'In honour of', 'Language',
    'Type', 'Relationship', 'District'],
  'Family registrations': ['Reference', 'Registered at', 'Parent or guardian', 'Phone', 'Email', 'Children', 'Girls', 'Boys', 'Children (sex, age)', 'Sponsored seats', 'Badge',
    'Total (RWF)', 'Payment status', 'Paid with', 'Transaction ID', 'Paid at', 'Confirmation email', 'Giving link sent', 'Thank-you email', 'Notes'],
  Volunteers: ['Reference', 'Registered at', 'Name', 'Email', 'Phone', 'Time they can give', 'How they would like to help', 'Why they want to volunteer', 'What they expect', 'Child-safety pledge', 'Confirmation email', 'Status', 'Notes'],
  Board: ['Setting', 'Value', 'What it does'],
  Families: ['Reference', 'Registered at', 'Grown-up', 'Relationship', 'Phone', 'Email', 'Children', 'Names and ages', 'Family Passes', 'School Kits', 'Amount (RWF)', 'Payment', 'Confirmation email', 'Status', 'Notes'],
  Companies: ['Reference', 'Registered at', 'Company', 'Contact', 'Job title', 'Phone', 'Email', 'Families', 'School Kits', 'Amount (RWF)', 'TIN', 'Payment', 'Confirmation email', 'Status', 'Notes'],
  Guests: ['Reference', 'Registered at', 'Name', 'Title', 'Organisation', 'Phone', 'Email', 'Invitation code', 'Attending', 'Confirmation email', 'Status', 'Notes', 'Language'],
  Payments: ['Reference', 'Received at', 'Group', 'Name', 'Email', 'Phone used', 'Amount (RWF)', 'Method', 'MoMo transaction ID', 'Status', 'Receipt sent', 'Notes'],   // MoMo transaction ID: also the Chango transaction ID
  Emails: ['Queued at', 'Reference', 'To', 'Subject', 'Kind', 'Status', 'Sent at', 'Body']
};
// Schools and organisations that registered before the waitlist stay in their own tabs; lists sent later still reach them.
const LEGACY = {
  Schools: ['Reference', 'Registered at', 'School', 'District', 'Sector', 'Head teacher', 'Head teacher phone', 'School email', 'Teacher in charge', 'Teacher in charge phone', 'Pupils planned', 'Pupils on list', 'Teachers', 'Bus plate', 'Driver', 'Driver phone', 'Pupil list file', 'List status', 'Confirmation email', 'Status', 'Notes'],
  Organisations: ['Reference', 'Registered at', 'Organisation', 'Type', 'Contact', 'Phone', 'Email', 'Children planned', 'Children on list', 'Caregivers', 'Vehicle plate', 'Driver phone', 'Children list file', 'List status', 'Confirmation email', 'Status', 'Notes']
};
const col_ = (tab, name) => HEADERS[tab].indexOf(name) + 1;
const EMAIL_HEAD = { Groups: 'Email', Sponsors: 'Email', Families: 'Email', Companies: 'Email', Guests: 'Email' };
const NAME_HEAD = { Groups: 'Contact', Sponsors: 'Name', Families: 'Grown-up', Companies: 'Contact', Guests: 'Name' };
// group types on the Kinyarwanda page, saved in English so the Groups tab sorts and filters in one language
const TYPES_RW = { 'Ishuri': 'School', "Ikigo cy'urubyiruko": 'Youth centre', 'Itorero': 'Church', 'Umuryango mugari': 'Community', 'Umuryango utari uwa Leta': 'NGO', 'Ikindi kigo': 'Other institution' };

/* ---------- web endpoints ---------- */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'poster') return json_(poster_(p));
  if (p.action === 'stats') return json_(stats_());
  if (p.action === 'cheer') return json_(cheer_());
  return json_({ ok: true, message: 'Toto Eve 2027 registration receiver is running.', version: '2026-12-15' });
}

function doPost(e) {
  try {
    if (e.parameter && e.parameter.chango) return json_(changoWebhook_(e));
    const d = JSON.parse(e.postData.contents);
    const action = d.action || 'register';
    if (!/^TE27-(SCH|SPN|FAM|ORG|COM|VIP|V)-[A-Z0-9]{4,6}$/.test(String(d.ref || ''))) return json_({ ok: false, error: 'Invalid reference.' });
    // The website retries once if the line was busy: the same request id is never saved twice.
    const cache = CacheService.getScriptCache(), rid = String(d.rid || '').slice(0, 64);
    if (rid && cache.get('rid:' + rid)) return json_(JSON.parse(cache.get('rid:' + rid)));
    const ss = SpreadsheetApp.openById(SHEET_ID);
    let out;
    if (action === 'register') out = register_(ss, d);
    else if (action === 'payment') out = payment_(ss, d);
    else if (action === 'list') out = list_(ss, d);
    else if (action === 'volunteer') out = volunteer_(ss, d);
    else if (action === 'family') out = family_(ss, d);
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
  const parent = g === 'sponsor' && f_(d).path === 'Registration';   // a parent paying for their own children
  const f = d.fields || {}, people = (d.people || []).slice(0, 40), pupils = (d.pupils || []).slice(0, MAX_GROUP), now = new Date();
  const lang = f.lang === 'rw' ? 'Kinyarwanda' : 'English';
  let row, label = '', mail, leaders = [];

  if (tab === 'Groups') {
    // the waitlist (older pages sent schoolName, headName, headPhone and pupilsPlanned: those are read too)
    label = txt_(f.orgName || f.schoolName);
    const kids = int_(f.kids || f.pupilsPlanned || f.children), half = f.plan === 'half', selfPay = f.plan === 'self';
    if (!label) return { ok: false, error: 'Please write the name of your school or group.' };
    if (kids < 1) return { ok: false, error: 'Please write how many children are coming.' };
    if (kids > MAX_GROUP) return { ok: false, error: 'For more than 300 children, please call ' + PHONE + ' and we plan it together.' };
    leaders = people.filter(p => p && txt_(p.name));
    const type = TYPES_RW[f.gtype] || txt_(f.gtype || f.orgType) || (g === 'school' ? 'School' : 'Group');
    const o = {
      'Reference': d.ref, 'Registered at': now, 'Type': type, 'Name': label, 'District': f.district, 'Sector': f.sector,
      'Contact': txt_(f.contactName || f.headName), 'Role': f.role, 'Phone': tel_(f.phone || f.headPhone), 'Email': txt_(f.email),
      'Children': kids, 'Adults': int_(f.nAdults) || leaders.length,
      'Support': selfPay ? 'Covers own costs' : half ? 'Half: RWF 15,000 per child' : 'Applying for sponsorship', 'Half (RWF)': half ? kids * GROUP_HALF : 0,
      'Own adults': txt_(f.hasAdults), 'Own transport': txt_(f.transport), 'Vehicles': int_(f.vehicles) || '',
      'Estimate (RWF)': selfPay ? kids * SEAT_KID + (f.hasAdults === 'No' ? 0 : int_(f.nAdults)) * SEAT_ADULT : 0,
      'Leaders': leaders.map(p => txt_(p.name) + (p.phone ? ' (' + p.phone + ')' : '')).join(', '),
      'Children on list': pupils.length, 'Children list file': saveFile_(d.ref, d.file), 'List status': pupils.length ? 'Received' : 'To send',
      'Language': lang, 'Status': 'Waitlist', 'Half status': half ? 'Awaiting approval' : 'Not needed'
    };
    row = rowFrom_('Groups', o);
    mail = groupMail_(o);
  } else if (g === 'sponsor') {
    const name = txt_(f.fullName || f.contactName);
    if (!name) return { ok: false, error: 'Please write your name.' };
    // "How many children": RWF 30,000 each. "Any amount": the amount written, from RWF 1.
    let kids = f.tier === 'custom' ? 0 : int_(f.kids || f.n), amt;
    if (kids >= 1) amt = kids * CHILD_DAY;
    else {
      amt = int_(f.amt);
      if (amt < 1) return { ok: false, error: f.tier === 'custom' ? 'Please write the amount you would like to give.' : 'Please write how many children you sponsor.' };
      kids = Math.floor(amt / CHILD_DAY);
    }
    if (amt > MAX_GIFT) return { ok: false, error: 'For a gift this size, please call ' + PHONE + '.' };
    const badge = levelFor_(amt), t = TIERS[badge], yes = parent || (!!t && f.coming === 'Yes');
    if (parent && (kids < 1 || kids > 10)) return { ok: false, error: 'A parent can register 1 to 10 children. For more, please register as a group.' };
    const adults = parent ? [name] : yes ? (d.adults || []).slice(0, t.a).map(txt_).filter(Boolean) : [];
    const kidsList = parent ? people.filter(p => p && txt_(p.name)).map(kidLine_).join('; ')
      : yes ? people.slice(0, t.c).filter(p => p && txt_(p.name)).map(p => txt_(p.name) + (p.age ? ' (' + p.age + ')' : '')).join(', ') : '';
    if (parent) { label = 'Family of ' + name; pupils.length = 0; people.filter(p => p && txt_(p.name)).forEach(p => pupils.push({ name: txt_(p.name), sex: p.sex, age: p.age, cls: p.cls,
      parent: name + (f.relation ? ' (' + f.relation + ')' : ''), phone: f.phone, consent: 'Yes (parent registered)', teacher: name, medical: p.medical, support: p.support })); }
    const o = {
      'Reference': d.ref, 'Registered at': now, 'Level': t ? t.name : 'Gift', 'Gift (RWF)': amt, 'Children sponsored': kids, 'Name': name,
      'Company': f.company || '', 'Job title': f.jobTitle || '', 'Phone': tel_(f.phone), 'Email': txt_(f.email), 'TIN': f.tin || '',
      "Sponsors' Wall": t && t.wall ? (txt_(f.wall) || name) : '', 'Coming on the day': yes ? 'Yes' : 'No', 'Adults': adults.join(', '), 'Children (age)': kidsList,
      'Gift status': 'Awaiting gift', 'Notes': f.tier === 'custom' ? 'Own amount' : '', 'In honour of': f.honour || '', 'Language': lang,
      'Type': parent ? 'Parent registration' : 'Sponsor', 'Relationship': parent ? txt_(f.relation) : '', 'District': parent ? txt_(f.district) : ''
    };
    row = rowFrom_('Sponsors', o);
    mail = parent ? parentMail_(o) : sponsorMail_(o, badge);
  } else if (g === 'family') {
    const kids = people.map(p => p.name + (p.age ? ' (' + p.age + ')' : '')).join(', ');
    row = [d.ref, now, f.parentName, f.relationship, tel_(f.phone), f.email, people.length, kids, people.length, Number(f.kits) || 0, Number(d.amount) || 0, 'Not paid', '', 'New', ''];
    mail = familyMail_(d, f, people);
  } else if (g === 'company') {
    row = [d.ref, now, f.company, f.contactName, f.jobTitle, tel_(f.phone), f.email, Number(f.families) || 0, Number(f.kits) || 0, Number(d.amount) || 0, f.tin, 'Not paid', '', 'New', ''];
    mail = companyMail_(d, f);
  } else {
    if (!txt_(f.fullName)) return { ok: false, error: 'Please write your name.' };
    row = rowFrom_('Guests', { 'Reference': d.ref, 'Registered at': now, 'Name': f.fullName, 'Title': f.title, 'Organisation': f.organisation, 'Phone': tel_(f.phone),
      'Email': txt_(f.email), 'Invitation code': f.code, 'Attending': f.attending, 'Status': 'New', 'Language': lang });
    mail = guestMail_(d, f);
  }
  const fresh = withLock_(() => {
    if (find_(ss, tab, d.ref)) return false;
    add_(ss, tab, row);
    if (parent) addPupils_(ss, d.ref, label, pupils);
    if (tab === 'Groups') {
      addMany_(ss, 'Teachers', leaders.map((p, i) => [d.ref, label, p.name, tel_(p.phone), i === 0 ? 'In charge' : (g === 'school' ? 'Teacher' : 'Leader'), '']));
      addPupils_(ss, d.ref, label, pupils);
    }
    return true;
  });
  if (!fresh) return { ok: true, ref: d.ref, duplicate: true };
  const state = sendMail_(ss, f.email, mail.subject, mail.html, d.ref, g);
  setCell_(ss, tab, d.ref, col_(tab, 'Confirmation email'), state);
  return { ok: true, ref: d.ref, email: state };
}

/* ---------- payment reported on the website (older links) ---------- */
// "I've paid" on the website (or the link in an email): saved in the Payments tab and marked "Paid, to check".
// Your team checks it on the Chango dashboard, then picks "Confirmed" (here or in the registration's own tab).
function payment_(ss, d) {
  const x = payable_(ss, d.ref);
  const phone = String(d.phone || '').replace(/[\s\-().]/g, '');
  if (!/^(\+?250|0)?7[2-9]\d{7}$/.test(phone)) return { ok: false, error: 'Please check the phone number, for example 078 123 4567.' };
  let tab, name, email, amount = int_(d.amount);
  if (x) {
    tab = x.tab; name = x.name; email = x.o['Email'] || x.o[EMAIL_HEAD[tab]] || ''; amount = x.amount || amount;
    if (x.paid) return { ok: true, ref: d.ref, already: true };
  } else {   // older registrations (Families, Companies)
    tab = GROUPS[CODES[d.ref.split('-')[1]]];
    const r = tab && find_(ss, tab, d.ref);
    if (!r) return { ok: false, error: 'We could not find this reference. Please check it, or call ' + PHONE + '.' };
    const v = ss.getSheetByName(tab).getRange(r, 1, 1, HEADERS[tab].length).getValues()[0];
    email = v[col_(tab, EMAIL_HEAD[tab]) - 1]; name = v[col_(tab, NAME_HEAD[tab]) - 1];
  }
  const status = { Sponsors: 'Gift status', Groups: 'Half status', 'Family registrations': 'Payment status' }[tab] || 'Payment';
  withLock_(() => {
    add_(ss, 'Payments', [d.ref, new Date(), tab, name, email, tel_(d.phone), amount, d.method === 'invoice' ? 'Invoice' : 'Chango', String(d.txn || '').slice(0, 60), 'To check', '', '']);
    const r = find_(ss, tab, d.ref);
    if (r && col_(tab, status)) ss.getSheetByName(tab).getRange(r, col_(tab, status)).setValue('Paid, to check');
  });
  const m = payAckMail_({ ref: d.ref, amount: amount, txn: d.txn || '(not given)', phone: d.phone }, first_(name));
  sendMail_(ss, email, m.subject, m.html, d.ref, 'payment');
  return { ok: true, ref: d.ref };
}

/* ---------- children's list sent later ---------- */
function list_(ss, d) {
  const g = CODES[d.ref.split('-')[1]];
  if (g !== 'school' && g !== 'organisation') return { ok: false, error: 'Invalid reference.' };
  let tab = 'Groups', H = HEADERS.Groups, r = find_(ss, tab, d.ref);
  if (!r) { tab = g === 'school' ? 'Schools' : 'Organisations'; H = LEGACY[tab]; r = find_(ss, tab, d.ref); }
  if (!r) return { ok: false, error: 'Reference not found.' };
  const C = n => H.indexOf(n) + 1, school = tab === 'Schools';
  const sh = ss.getSheetByName(tab), vals = sh.getRange(r, 1, 1, H.length).getValues()[0];
  const pupils = (d.pupils || []).slice(0, MAX_GROUP), fileUrl = saveFile_(d.ref, d.file);
  const label = tab === 'Groups' ? vals[C('Name') - 1] : vals[2], email = vals[C(school ? 'School email' : 'Email') - 1];
  withLock_(() => {
    addPupils_(ss, d.ref, label, pupils);
    sh.getRange(r, C(school ? 'Pupils on list' : 'Children on list')).setValue(pupils.length);
    sh.getRange(r, C(school ? 'Pupil list file' : 'Children list file')).setValue(fileUrl);
    sh.getRange(r, C('List status')).setValue('Received');
  });
  sendMail_(ss, email, 'We received your list (' + d.ref + ')',
    page_('List received', 'Thank you. We saved <b>' + pupils.length + '</b> names for <b>' + esc_(label) + '</b>.', d.ref, [], '<p style="margin:16px 0 0">We will call you if anything needs fixing.</p>'), d.ref, 'list');
  return { ok: true, ref: d.ref };
}

/* ---------- families: Register > Get your seats ----------
 * RWF 20,000 per child, RWF 10,000 for the parent or guardian who comes with them, and optional sponsored seats
 * (RWF 30,000 each, which earn a badge). The total is always worked out here. Pick "Confirmed" in Payment status
 * when the payment arrives: the family gets a confirmation email, and sponsored seats join the live board. */
function family_(ss, d) {
  if (CODES[String(d.ref).split('-')[1]] !== 'family') return { ok: false, error: 'Invalid reference.' };
  const name = txt_(d.name), email = txt_(d.email);
  if (name.length < 2) return { ok: false, error: 'Please write your full name.' };
  if (!/^(\+?250|0)?7[2-9]\d{7}$/.test(String(d.phone || '').replace(/[\s\-().]/g, ''))) return { ok: false, error: 'Please check the phone number, for example 078 123 4567.' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: 'Please check your email address.' };
  const ages = (Array.isArray(d.ages) ? d.ages : []).map(Number), kids = (Array.isArray(d.children) ? d.children : ages.map(a => ({ age: a }))).slice(0, FAMILY_MAX + 1);
  if (!kids.length || kids.length > FAMILY_MAX) return { ok: false, error: 'Choose 1 to ' + FAMILY_MAX + ' children.' };
  if (kids.some(k => !(Number(k.age) >= 6 && Number(k.age) <= 15))) return { ok: false, error: 'Children must be aged 6 to 15.' };
  const spon = Math.max(0, Math.min(99, int_(d.sponsored))), badge = levelFor_(spon * CHILD_DAY);
  const total = SEAT_ADULT + kids.length * SEAT_KID + spon * CHILD_DAY;
  const sex = x => /^g/i.test(String(x || '')) ? 'Girl' : /^b/i.test(String(x || '')) ? 'Boy' : '';
  const o = { 'Reference': d.ref, 'Registered at': new Date(), 'Parent or guardian': name, 'Phone': tel_(d.phone), 'Email': email, 'Children': kids.length,
    'Girls': kids.filter(k => sex(k.sex) === 'Girl').length, 'Boys': kids.filter(k => sex(k.sex) === 'Boy').length,
    'Children (sex, age)': kids.map(k => [sex(k.sex), Number(k.age)].filter(Boolean).join(', ')).join('; '),
    'Sponsored seats': spon, 'Badge': badge ? TIERS[badge].name : '', 'Total (RWF)': total, 'Payment status': 'Awaiting payment' };
  const fresh = withLock_(() => {
    if (find_(ss, 'Family registrations', d.ref)) return false;
    add_(ss, 'Family registrations', rowFrom_('Family registrations', o));
    addPupils_(ss, d.ref, 'Family of ' + name, kids.map((k, i) => ({ name: 'Child ' + (i + 1) + ' of ' + name, sex: sex(k.sex), age: k.age, parent: name, phone: d.phone, consent: 'Yes (parent registered)', teacher: name })));
    return true;
  });
  if (!fresh) return { ok: true, ref: d.ref, duplicate: true };
  const m = seatsMail_(o), state = sendMail_(ss, email, m.subject, m.html, d.ref, 'family');
  setCell_(ss, 'Family registrations', d.ref, col_('Family registrations', 'Confirmation email'), state);
  return { ok: true, ref: d.ref, total: total, email: state };
}
function confirmFamily_(ss, r, method, txn) {
  const T = 'Family registrations', sh = ss.getSheetByName(T), H = HEADERS[T], C = n => H.indexOf(n) + 1;
  const v = withLock_(() => {
    const row = sh.getRange(r, 1, 1, H.length).getValues()[0];
    if (row[H.indexOf('Thank-you email')]) return null;
    sh.getRange(r, C('Payment status')).setValue('Confirmed');
    if (method && !row[H.indexOf('Paid with')]) sh.getRange(r, C('Paid with')).setValue(method);
    if (txn) sh.getRange(r, C('Transaction ID')).setValue(clean_(txn));
    sh.getRange(r, C('Paid at')).setValue(new Date());
    sh.getRange(r, C('Thank-you email')).setValue('Sending');
    return sh.getRange(r, 1, 1, H.length).getValues()[0];
  });
  if (!v) return 'Already sent';
  CacheService.getScriptCache().remove('stats');
  const o = rowObj_(T, v), m = seatsPaidMail_(o);
  const state = sendMail_(ss, o['Email'], m.subject, m.html, o['Reference'], 'thank-you');
  sh.getRange(r, C('Thank-you email')).setValue(state === 'Sent' ? new Date() : state);
  return state;
}

/* ---------- volunteers (volunteer.html) ---------- */
function volunteer_(ss, d) {
  const name = txt_(d.name), email = txt_(d.email);
  if (name.length < 2) return { ok: false, error: 'Please write your name.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: 'Please check your email address.' };
  const roles = (Array.isArray(d.roles) ? d.roles : []).map(txt_).filter(Boolean).slice(0, 12);
  if (!roles.length) return { ok: false, error: 'Pick at least one way to help.' };
  if (!txt_(d.hours)) return { ok: false, error: 'Tell us how much time you can give.' };
  const o = { 'Reference': d.ref, 'Registered at': new Date(), 'Name': name, 'Email': email, 'Phone': tel_(d.phone), 'Time they can give': txt_(d.hours),
    'How they would like to help': roles.join(', '), 'Why they want to volunteer': txt_(d.why).slice(0, 1500), 'What they expect': txt_(d.expect).slice(0, 1500),
    'Child-safety pledge': d.safety ? 'Yes' : 'No', 'Status': 'New' };
  const fresh = withLock_(() => { if (find_(ss, 'Volunteers', d.ref)) return false; add_(ss, 'Volunteers', rowFrom_('Volunteers', o)); return true; });
  if (!fresh) return { ok: true, ref: d.ref, duplicate: true };
  const m = volunteerMail_(o), state = sendMail_(ss, email, m.subject, m.html, d.ref, 'volunteer');
  setCell_(ss, 'Volunteers', d.ref, col_('Volunteers', 'Confirmation email'), state);
  return { ok: true, ref: d.ref, email: state };
}

/* ---------- what your team picks in the Sheet ----------
 * Sponsors tab, Gift status = Confirmed: thank-you email, badge poster, Wall of Badges.
 * Groups tab, Status = Approved: the group's places are confirmed by email.
 * Groups tab, Half status = Confirmed: thank-you email, Toto Partner badge, Wall of Badges.
 * Payments tab, Status = Confirmed: receipt for the older pay-by-MoMo links.
 * Works for one row or several pasted at once. Each email goes once. */
function onSheetEdit(e) {
  const sh = e.range.getSheet(), name = sh.getName(), rg = e.range;
  const each = (tab, head, value, fn) => {
    const c = col_(tab, head);
    if (c < rg.getColumn() || c > rg.getLastColumn()) return;
    sh.getRange(rg.getRow(), c, rg.getNumRows(), 1).getValues().forEach((v, i) => {
      if (rg.getRow() + i >= 2 && String(v[0]) === value) fn(e.source, rg.getRow() + i);
    });
  };
  if (name === 'Sponsors') { each('Sponsors', 'Gift status', 'Confirmed', (ss, r) => confirmGift_(ss, r, '', '')); return; }
  if (name === 'Family registrations') { each(name, 'Payment status', 'Confirmed', (ss, r) => confirmFamily_(ss, r, '', '')); return; }
  if (name === 'Groups') {
    each('Groups', 'Status', 'Approved', approveGroup_);
    each('Groups', 'Half status', 'Confirmed', (ss, r) => confirmHalf_(ss, r, '', ''));
    return;
  }
  if (name !== 'Payments' || rg.getRow() < 2) return;
  if (rg.getColumn() !== col_('Payments', 'Status') || String(e.value) !== 'Confirmed') return;
  const row = rg.getRow(), H = HEADERS.Payments, v = sh.getRange(row, 1, 1, H.length).getValues()[0];
  if (v[H.indexOf('Receipt sent')]) return;
  const ss = e.source, ref = v[0], tab = v[2], x = payable_(ss, ref);
  if (x) {   // confirming here confirms the registration too, and sends its thank-you email
    const txn = v[H.indexOf('MoMo transaction ID')];
    const state = x.paid ? 'Already confirmed' : x.tab === 'Sponsors' ? confirmGift_(ss, x.r, 'Chango', txn) : x.tab === 'Groups' ? confirmHalf_(ss, x.r, 'Chango', txn) : confirmFamily_(ss, x.r, 'Chango', txn);
    sh.getRange(row, col_('Payments', 'Receipt sent')).setValue(state === 'Sent' ? new Date() : state);
    return;
  }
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
// The poster shows the name chosen for the Sponsors' Wall, or the sponsor's name. Its badge follows the amount.
function posterData_(o) {
  const amt = Number(o['Gift (RWF)']) || 0, kids = Number(o['Children sponsored']);
  return { name: String(o["Sponsors' Wall"] || o['Company'] || o['Name'] || ''), tier: levelFor_(amt), kids: isFinite(kids) ? kids : Math.floor(amt / CHILD_DAY), amt: amt };
}

/* ---------- schools and groups: approval, their half, the Toto Partner badge ---------- */
const half_ = o => String(o['Support']).indexOf('Half') === 0;
const selfPay_ = o => String(o['Support']).indexOf('Covers own') === 0;
function groupPoster_(o) { return { name: String(o['Name'] || ''), tier: 'partner', kids: Number(o['Children']) || 0, amt: Number(o['Half (RWF)']) || 0 }; }
function approveGroup_(ss, r) {
  const sh = ss.getSheetByName('Groups'), H = HEADERS.Groups, C = n => H.indexOf(n) + 1;
  const v = withLock_(() => {
    const row = sh.getRange(r, 1, 1, H.length).getValues()[0];
    if (row[H.indexOf('Approval email')]) return null;   // already told
    sh.getRange(r, C('Approval email')).setValue('Sending');
    if (row[H.indexOf('Half status')] === 'Awaiting approval') sh.getRange(r, C('Half status')).setValue('Awaiting');
    return sh.getRange(r, 1, 1, H.length).getValues()[0];
  });
  if (!v) return 'Already sent';
  const o = rowObj_('Groups', v), m = approvalMail_(o);
  const state = sendMail_(ss, o['Email'], m.subject, m.html, o['Reference'], 'approval');
  sh.getRange(r, C('Approval email')).setValue(state === 'Sent' ? new Date() : state);
  return state;
}
function confirmHalf_(ss, r, method, txn) {
  const sh = ss.getSheetByName('Groups'), H = HEADERS.Groups, C = n => H.indexOf(n) + 1;
  const v = withLock_(() => {
    const row = sh.getRange(r, 1, 1, H.length).getValues()[0];
    if (row[H.indexOf('Thank-you email')]) return null;
    sh.getRange(r, C('Half status')).setValue('Confirmed');
    if (method && !row[H.indexOf('Paid with')]) sh.getRange(r, C('Paid with')).setValue(method);
    if (txn) sh.getRange(r, C('Transaction ID')).setValue(clean_(txn));
    sh.getRange(r, C('Half confirmed at')).setValue(new Date());
    sh.getRange(r, C('Thank-you email')).setValue('Sending');
    return sh.getRange(r, 1, 1, H.length).getValues()[0];
  });
  if (!v) return 'Already sent';
  CacheService.getScriptCache().remove('stats');
  const o = rowObj_('Groups', v), m = partnerThankMail_(o);
  const state = sendMail_(ss, o['Email'], m.subject, m.html, o['Reference'], 'thank-you');
  sh.getRange(r, C('Thank-you email')).setValue(state === 'Sent' ? new Date() : state);
  return state;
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
  if (!/^TE27-(SPN|SCH|ORG)-[A-Z0-9]{4,6}$/.test(ref) || String(p.k || '') !== posterKey_(ref)) return { ok: false, error: 'This poster link is not complete. Please use the button in your thank-you email.' };
  const ss = SpreadsheetApp.openById(SHEET_ID), x = payable_(ss, ref);
  if (!x) return { ok: false, error: 'We could not find this reference. Please call ' + PHONE + '.' };
  if (!x.paid) return { ok: false, error: 'Your poster opens as soon as your gift is confirmed. Thank you for your patience.' };
  if (!x.poster.tier) return { ok: false, error: 'Badge posters come with gifts from RWF 30,000. Thank you for your gift!' };
  return { ok: true, poster: x.poster };
}
// A sponsorship or an approved group's half, ready to give (by Chango) or to show its poster.
function payable_(ss, ref) {
  const g = CODES[String(ref).split('-')[1]], tab = g === 'sponsor' ? 'Sponsors' : g === 'family' ? 'Family registrations' : (g === 'school' || g === 'organisation') ? 'Groups' : '';
  const r = tab ? find_(ss, tab, ref) : 0;
  if (!r) return null;
  const sh = ss.getSheetByName(tab), o = rowObj_(tab, sh.getRange(r, 1, 1, HEADERS[tab].length).getValues()[0]);
  if (tab === 'Sponsors') {
    const p = posterData_(o);
    return { tab: tab, r: r, sh: sh, o: o, poster: p, amount: p.amt, name: o['Name'], paid: o['Gift status'] === 'Confirmed', open: true, back: '&t=' + p.tier + '&n=' + p.kids };
  }
  if (tab === 'Family registrations') {
    const sp = Number(o['Sponsored seats']) || 0, p = { name: String(o['Parent or guardian'] || ''), tier: levelFor_(sp * CHILD_DAY), kids: sp, amt: sp * CHILD_DAY };
    return { tab: tab, r: r, sh: sh, o: o, poster: p, amount: Number(o['Total (RWF)']) || 0, name: o['Parent or guardian'], paid: o['Payment status'] === 'Confirmed', open: true, back: '' };
  }
  const p = groupPoster_(o);
  return { tab: tab, r: r, sh: sh, o: o, poster: p, amount: p.amt, name: o['Contact'], paid: o['Half status'] === 'Confirmed', open: o['Status'] === 'Approved' && half_(o), back: '&n=' + p.kids };
}
function giveLink_(x) { return SITE_URL + '?ref=' + x.o['Reference'] + '&give=' + x.amount + x.back + '&e=' + encodeURIComponent(x.o['Email'] || '') + '#register'; }

/* ---------- the live board on the website (Fill the Arena) ----------
 * The website asks for these totals every minute. They come from the confirmed gifts in the Sponsors tab, the groups
 * in the Groups tab, and the numbers in the Board tab (gifts received another way, and the second goal). Kept for
 * 60 seconds, so thousands of visitors never slow the Sheet down. Children: every RWF 30,000 confirmed brings one,
 * small gifts included. Individuals show as first name + initial ("Aline U."); Champions and up show the name they
 * chose for the Sponsors' Wall; groups that sent their half show with the Toto Partner badge. */
function stats_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('stats');
  if (hit) return JSON.parse(hit);
  const ss = SpreadsheetApp.openById(SHEET_ID), wall = [];
  let total = 0, badges = 0, groups = 0;
  const when = v => (v instanceof Date ? v : new Date()).toISOString();
  eachRow_(ss, 'Sponsors', o => {
    if (o['Gift status'] !== 'Confirmed') return;
    const p = posterData_(o);
    total += p.amt;
    if (!p.tier) return;   // gifts under RWF 30,000 count towards the children, without a badge
    badges++;
    const shown = o["Sponsors' Wall"] ? String(o["Sponsors' Wall"]) : o['Company'] ? String(o['Company']) : short_(o['Name']);
    wall.push({ name: shown, tier: p.tier, at: when(o['Gift confirmed at']), honour: String(o['In honour of'] || ''), co: !!(o["Sponsors' Wall"] || o['Company']) });
  });
  eachRow_(ss, 'Family registrations', o => {   // sponsored seats added by families
    if (o['Payment status'] !== 'Confirmed') return;
    const sp = Number(o['Sponsored seats']) || 0, tier = levelFor_(sp * CHILD_DAY);
    total += sp * CHILD_DAY;
    if (!tier) return;
    badges++;
    wall.push({ name: short_(o['Parent or guardian']), tier: tier, at: when(o['Paid at']), honour: '', co: false });
  });
  eachRow_(ss, 'Groups', o => {
    if (!o['Reference'] || o['Status'] === 'Declined') return;
    groups++;
    if (o['Half status'] !== 'Confirmed') return;
    badges++;
    wall.push({ name: String(o['Name']), tier: 'partner', at: when(o['Half confirmed at']), honour: '', co: true });
  });
  wall.sort((x, y) => y.at < x.at ? -1 : 1);
  const b = board_(), old = ss.getSheetByName('Schools');
  const schools = groups + (old ? Math.max(0, old.getLastRow() - 1) : 0) + b.extraSchools;
  const cheers = Number(PropertiesService.getScriptProperties().getProperty('CHEERS') || 0) + Number(cache.get('cheers_pending') || 0);
  const out = { ok: true, children: Math.floor(total / CHILD_DAY) + b.extraChildren, badges: badges + b.extraBadges, schools: schools, cheers: cheers, wall: wall.slice(0, 300),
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
  ['Extra schools', 0, 'Schools and groups confirmed outside the website. Added to "Schools on board".'],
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
 * 5. Run sendGivingLinks once: it emails every sponsor whose gift is still awaited, and every approved group
 *    whose half is still awaited, a link to give online.
 */
function give_(ss, d) {
  if (!CHANGO.live) return { ok: false, error: 'Online giving opens very soon. Call or WhatsApp ' + PHONE + ' to give today.' };
  const x = payable_(ss, d.ref);
  if (!x) return { ok: false, error: 'Reference not found.' };
  if (x.paid) return { ok: true, pending: true };
  if (!x.open) return { ok: false, error: 'Your places are not approved yet. We will call you as soon as they are.' };
  const res = changoStart_({ ref: d.ref, amount: x.amount, method: d.method === 'card' ? 'card' : 'momo', phone: d.phone || '',
    email: x.o['Email'], name: x.o['Company'] || x.name,
    back: SITE_URL + '?ref=' + d.ref + '&gave=1&give=' + x.amount + x.back + '#register' });
  if (res.txn) withLock_(() => { x.sh.getRange(x.r, col_(x.tab, 'Transaction ID')).setValue(clean_(res.txn)); x.sh.getRange(x.r, col_(x.tab, 'Paid with')).setValue('Chango'); });
  return { ok: true, checkoutUrl: res.checkoutUrl || '', pending: !res.checkoutUrl };
}
function giveStatus_(ss, d) {
  let x = payable_(ss, d.ref);
  if (!x) return { ok: false, error: 'Reference not found.' };
  if (!x.paid && CHANGO.live && x.o['Transaction ID']) {
    const st = changoCheck_(String(x.o['Transaction ID']), d.ref);
    if (st === 'failed') return { ok: true, paid: false, failed: true };
    if (st === 'paid') { if (x.tab === 'Sponsors') confirmGift_(ss, x.r, 'Chango', ''); else if (x.tab === 'Groups') confirmHalf_(ss, x.r, 'Chango', ''); else confirmFamily_(ss, x.r, 'Chango', ''); x = payable_(ss, d.ref); }
  }
  return x.paid ? { ok: true, paid: true, poster: x.poster.tier ? x.poster : null } : { ok: true, paid: false };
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
  // if (/^TE27-(SPN|SCH|ORG)-/.test(ref) && changoCheck_(txn, ref) === 'paid') {
  //   const ss = SpreadsheetApp.openById(SHEET_ID), x = payable_(ss, ref);
  //   if (x && !x.paid) { if (x.tab === 'Sponsors') confirmGift_(ss, x.r, 'Chango', txn); else confirmHalf_(ss, x.r, 'Chango', txn); }
  // }
  return { ok: true };
}
// Run once (choose sendPayLinks, press Run): emails the Chango payment link to everyone still waiting to pay:
// sponsors, families with seats, and approved schools and groups paying half. Each person gets it once.
function sendPayLinks() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let n = 0;
  ['Sponsors', 'Family registrations', 'Groups'].forEach(tab => {
    const sh = ss.getSheetByName(tab), H = HEADERS[tab];
    if (!sh || sh.getLastRow() < 2) return;
    sh.getRange(2, 1, sh.getLastRow() - 1, H.length).getValues().forEach((v, i) => {
      const o = rowObj_(tab, v);
      if (!o['Reference'] || o['Giving link sent'] || !o['Email']) return;
      const x = payable_(ss, o['Reference']);
      if (!x || x.paid || !x.open || !x.amount || /Paid, to check|Cancelled/.test(String(o['Gift status'] || o['Payment status'] || o['Half status']))) return;
      const html = page_('You can now donate online', 'Hello ' + esc_(first_(x.name)) + ', you can now complete your Toto Eve 2027 donation through Chango, by phone or online. Your amount is <b>' + rwf_(x.amount) + '</b>.', o['Reference'], [], changoBlock_(o['Reference'], x.amount, 'Donate in two minutes'));
      const state = sendMail_(ss, o['Email'], 'Donate now: Toto Eve 2027 (' + o['Reference'] + ')', html, o['Reference'], 'pay link');
      sh.getRange(i + 2, col_(tab, 'Giving link sent')).setValue(state === 'Sent' ? new Date() : state);
      n++;
    });
  });
  console.log('Payment links sent or queued: ' + n);
}
function sendGivingLinks() { sendPayLinks(); }

/* ---------- one-time setup ---------- */
function setup() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  Object.keys(HEADERS).forEach(name => {
    const sh = tab_(ss, name), H = HEADERS[name];
    const cur = sh.getRange(1, 1, 1, H.length).getValues()[0].map(String);
    if (cur.join('|') !== H.join('|')) {
      // new columns are only ever added at the end, so rows already saved stay in place
      if (sh.getLastRow() > 1 && cur.some((h, i) => h && h !== H[i])) console.warn('Tab "' + name + '" has rows in an older layout. Check them.');
      sh.getRange(1, 1, 1, H.length).setValues([H]);
    }
    sh.getRange(1, 1, 1, H.length).setFontWeight('bold').setBackground('#15284B').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  });
  const list = (tab, head, values) => ss.getSheetByName(tab).getRange(2, col_(tab, head), 4999, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(values, true).build());
  list('Payments', 'Status', ['To check', 'Confirmed', 'Problem', 'Invoice to send', 'Invoice sent']);
  list('Sponsors', 'Gift status', ['Awaiting gift', 'Paid, to check', 'Confirmed', 'Cancelled']);
  list('Family registrations', 'Payment status', ['Awaiting payment', 'Paid, to check', 'Confirmed', 'Cancelled']);
  ss.getSheetByName('Family registrations').getRange(2, col_('Family registrations', 'Total (RWF)'), 4999, 1).setNumberFormat('#,##0');
  list('Volunteers', 'Status', ['New', 'Contacted', 'Assigned', 'Not this time']);
  list('Groups', 'Status', ['Waitlist', 'Approved', 'Declined']);
  list('Groups', 'Half status', ['Awaiting approval', 'Awaiting', 'Paid, to check', 'Confirmed', 'Not needed']);
  ss.getSheetByName('Sponsors').getRange(2, col_('Sponsors', 'Gift (RWF)'), 4999, 1).setNumberFormat('#,##0');
  ss.getSheetByName('Groups').getRange(2, col_('Groups', 'Half (RWF)'), 4999, 1).setNumberFormat('#,##0');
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
  CacheService.getScriptCache().remove('from');
  const from = sender_() || me;
  if (me) send_(me, 'Toto Eve 2027: registration emails are working',
    page_('It works', 'This is how the confirmation emails look. They are sent from ' + esc_(from) + '. Emails left today: ' + MailApp.getRemainingDailyQuota() + '.', 'TE27-TEST-0000', DAY_ROWS, ''));
  console.log('Setup done. Emails are sent from ' + from + (from.toLowerCase() === FROM_EMAIL ? '.' : ' (to send from ' + FROM_EMAIL + ', add it under Gmail > Settings > Accounts > Send mail as, then run setup again).') +
    ' Emails left today: ' + MailApp.getRemainingDailyQuota());
}

/* emails that waited for the daily limit */
function sendWaitingEmails() {
  const ss = SpreadsheetApp.openById(SHEET_ID), sh = ss.getSheetByName('Emails'), H = HEADERS.Emails;
  if (!sh || sh.getLastRow() < 2) return;
  sh.getRange(2, 1, sh.getLastRow() - 1, H.length).getValues().forEach((v, i) => {
    if (v[5] !== 'Waiting' || MailApp.getRemainingDailyQuota() < 1) return;
    send_(v[2], v[3], v[7]);
    sh.getRange(i + 2, 6, 1, 2).setValues([['Sent', new Date()]]);
  });
}

/* ---------- email texts ---------- */
const DAY_ROWS = [['Date', 'Monday 28 December 2026'], ['Time', '9:00 to 16:00'], ['Place', 'BK Arena, Remera, Kigali']];
const H3 = 'font-family:Arial,sans-serif;font-size:17px;color:#15284B;margin:22px 0 8px';
const ul_ = items => '<ul style="margin:0;padding-left:20px">' + items.map(x => '<li style="margin:0 0 6px">' + x + '</li>').join('') + '</ul>';
const dayBlock_ = title => '<h3 style="' + H3 + '">' + title + '</h3>' + DAY_ROWS.map(r => '<p style="margin:0">' + esc_(r[0]) + ': <b>' + esc_(r[1]) + '</b></p>').join('');
const listBtn_ = ref => btn_('Upload the children' + "'" + 's list', SITE_URL + '?ref=' + ref + '&list=1#register');

function groupMail_(o) {
  const ref = o['Reference'], half = half_(o), n = o['Children'];
  const own = selfPay_(o);
  const rows = [['Group', o['Name']], ['Children', n], ['Adults with them', o['Own adults'] === 'No' ? 'To discuss' : o['Adults']], ['Own transport', o['Own transport'] === 'No' ? 'We help you plan it' : 'Yes'],
    ['Costs', own ? 'You cover them: ' + rwf_(o['Estimate (RWF)']) : half ? 'You cover half: ' + rwf_(o['Half (RWF)']) : 'Applying for sponsorship']];
  let extra = '<h3 style="' + H3 + '">What happens next</h3>' + ul_([
    'We review your application and call ' + esc_(first_(o['Contact']) || 'you') + ' on ' + esc_(String(o['Phone']).replace(/^'/, '')) + '.',
    own ? 'Once approved, we send you how to pay ' + rwf_(o['Estimate (RWF)']) + ' (RWF 20,000 per child and RWF 10,000 per adult).'
      : half ? 'Once approved, your group covers half (RWF 15,000 per child), our sponsors cover the rest, and you earn the Toto Partner badge. You bring your children by your own transport, there and home.'
      : 'Sponsors' + "'" + ' gifts bring children from the waitlist. Once your places are sponsored, your children come at no cost to you.',
    'Every child gets a name wristband at the gate and goes home only with their group.']);
  if (o['List status'] === 'To send') extra += '<p style="margin:16px 0 0">When you are ready, and before 21 December, send us the children' + "'" + 's list: one row per child with name, age, class, a parent' + "'" + 's phone and their consent.</p>' + listBtn_(ref);
  extra += dayBlock_('The day');
  return { subject: 'Your application is waiting for approval (' + ref + ')',
    html: page_('Waiting for approval', 'Hello ' + esc_(first_(o['Contact'])) + ', thank you. <b>' + esc_(o['Name']) + '</b> has applied to bring ' + kidsTxt_(n) + ' to Toto Eve 2027 at BK Arena.', ref, rows, extra) };
}
function approvalMail_(o) {
  const ref = o['Reference'], half = half_(o), n = o['Children'], school = o['Type'] === 'School';
  const bring = [(school ? 'Every pupil on your list, in school uniform' : 'Every child on your list'),
    'The adults you listed, who stay with the children all day and take them home', 'This reference number'];
  let extra;
  if (half) {
    const x = { o: o, amount: Number(o['Half (RWF)']) || 0, back: '&n=' + n };
    bring.splice(2, 0, 'Your own transport, there and home');
    extra = '<h3 style="' + H3 + '">Your group' + "'" + 's half</h3>' +
      changoBlock_(ref, x.amount, 'Send it on Chango') +
      '<p style="margin:12px 0 0">Once it is in, you earn the Toto Partner badge and a poster to share, and your name joins the Wall of Badges.</p>';
  } else if (selfPay_(o)) {
    const ad = o['Own adults'] === 'No' ? 0 : Number(o['Adults']) || 0;
    extra = '<h3 style="' + H3 + '">Book your tickets</h3><p style="margin:0">Book <b>' + n + ' My Child' + "'" + 's Dream</b>' + (ad ? ' and <b>' + ad + ' Dream Guardian</b>' : '') + ' tickets, and pay with mobile money or a card. Total: <b>' + rwf_(o['Estimate (RWF)']) + '</b>.</p>' + btn_('Book your tickets', SINC_LINK) +
      '<p style="margin:10px 0 0;font-size:14px;color:#64708A">Paying by bank or invoice instead? Reply to this email.</p>';
  } else extra = '<p style="margin:18px 0 0">We will call you about getting your children to BK Arena.</p>';
  extra += '<h3 style="' + H3 + '">Please bring</h3>' + ul_(bring);
  if (o['List status'] === 'To send') extra += '<p style="margin:16px 0 0">We still need your children' + "'" + 's list, by 21 December.</p>' + listBtn_(ref);
  const rows = DAY_ROWS.concat([['Group', o['Name']], ['Children', n]]).concat(half ? [['Your group' + "'" + 's half', rwf_(o['Half (RWF)'])]] : []);
  return { subject: 'Your places at Toto Eve 2027 are approved (' + ref + ')',
    html: page_('Your places are approved!', 'Hello ' + esc_(first_(o['Contact'])) + ', good news. ' + (selfPay_(o) ? '<b>' + esc_(o['Name']) + '</b> is approved to bring ' + kidsTxt_(n) + ' to Toto Eve 2027.' : half
      ? '<b>' + esc_(o['Name']) + '</b> is approved to bring ' + kidsTxt_(n) + ' to Toto Eve 2027. Your group covers half of each child' + "'" + 's day, and our sponsors cover the rest.'
      : 'Sponsors have covered the places of <b>' + esc_(o['Name']) + '</b>. Your ' + kidsTxt_(n) + ' come to Toto Eve 2027 at no cost to you.'), ref, rows, extra) };
}
function partnerThankMail_(o) {
  const ref = o['Reference'], p = groupPoster_(o);
  const rows = [['Your badge', PARTNER], ['Received', rwf_(p.amt)], ['Children coming', p.kids]];
  if (o['Transaction ID']) rows.push(['Transaction ID', o['Transaction ID']]);
  const extra = btn_('Get your badge poster', posterLink_(ref)) +
    '<h3 style="' + H3 + '">Pass the challenge on</h3><p style="margin:0">Post your poster on your WhatsApp or Instagram story and tag three schools or groups. Here is a caption you can copy:</p>' +
    '<div style="white-space:pre-wrap;background:#EEF3FB;border-radius:12px;padding:14px;margin-top:10px;font-size:15px;line-height:1.45;color:#15284B">' + esc_(caption_(p)) + '</div>' +
    dayBlock_('See you at BK Arena') + '<p style="margin:10px 0 0">Show this email or your reference at the gate.</p>';
  return { subject: 'Your Toto Partner badge is ready! (' + ref + ')',
    html: page_('Thank you, ' + o['Name'] + '!', 'Your group' + "'" + 's half is in, and <b>' + esc_(o['Name']) + '</b> earned the <b>' + PARTNER + '</b> badge. Your name is now on the Wall of Badges.', ref, rows, extra) };
}
function parentMail_(o) {
  const ref = o['Reference'], n = o['Children sponsored'], amt = o['Gift (RWF)'];
  const rows = DAY_ROWS.concat([['Children', String(o['Children (age)']).split('; ').map(x => x.split(' (')[0]).join(', ')], ['Parent or guardian', o['Name']], ['To pay', rwf_(amt)]]);
  let extra = changoBlock_(ref, amt);
  extra += '<p style="margin:14px 0 0">Your places are confirmed once your payment is in. Your payment also helps bring a child who needs a sponsor.</p>' +
    '<h3 style="' + H3 + '">On the day</h3>' + ul_(['You come with your children as their guardian, at no extra cost, and stay with them all day.', 'Each child gets a name wristband at the gate and leaves only with you.', 'Bring this reference.']);
  return { subject: 'Your Toto Eve 2027 registration is saved (' + ref + ')',
    html: page_("You're registered", 'Hello ' + esc_(first_(o['Name'])) + ', thank you. Your registration for ' + kidsTxt_(n) + ' is saved.', ref, rows, extra) };
}
function seatsRows_(o) {
  const rows = DAY_ROWS.concat([['Parent or guardian', o['Parent or guardian']], ['Children', String(o['Children (sex, age)']).split('; ').map(x => x.replace(/(\d+)$/, '$1 years')).join('; ')]]);
  rows.push(['Your seat', rwf_(SEAT_ADULT)], [kidsTxt_(o['Children']), rwf_(Number(o['Children']) * SEAT_KID)]);
  if (Number(o['Sponsored seats'])) rows.push(['Sponsored seats (' + o['Sponsored seats'] + ')', rwf_(Number(o['Sponsored seats']) * CHILD_DAY)]);
  rows.push(['Total', rwf_(o['Total (RWF)'])]);
  return rows;
}
function seatsMail_(o) {
  const extra = changoBlock_(o['Reference'], o['Total (RWF)']) +
    '<p style="margin:12px 0 0">Your seats are confirmed once your payment is in.' + (o['Badge'] ? ' Your sponsored seats bring children who can' + "'" + 't afford the day, and earn you the <b>' + esc_(o['Badge']) + '</b> badge.' : '') + '</p>' +
    '<h3 style="' + H3 + '">On the day</h3>' + ul_(['You come with your children and stay beside them all day.', 'Each child gets a name wristband at the gate and leaves only with you.', 'Bring this reference.']);
  return { subject: 'Your seats for Toto Eve 2027 are saved (' + o['Reference'] + ')',
    html: page_('Your seats are saved', 'Hello ' + esc_(first_(o['Parent or guardian'])) + ', thank you. Your seats for you and ' + kidsTxt_(o['Children']) + ' are saved.', o['Reference'], seatsRows_(o), extra) };
}
function seatsPaidMail_(o) {
  return { subject: 'Payment confirmed: see you at Toto Eve 2027 (' + o['Reference'] + ')',
    html: page_('See you at BK Arena, ' + first_(o['Parent or guardian']) + '!', 'Your payment is in, and your seats are confirmed.' + (o['Badge'] ? ' Thank you for the sponsored seats: you earned the <b>' + esc_(o['Badge']) + '</b> badge, and your name is on the Wall of Badges.' : ''), o['Reference'],
      seatsRows_(o), '<p style="margin:16px 0 0">Show this email or your reference at the gate. Doors open at 9:00.</p>') };
}
function volunteerMail_(o) {
  return { subject: 'Thank you for applying to volunteer (' + o['Reference'] + ')',
    html: page_('Thank you for applying!', 'Hello ' + esc_(first_(o['Name'])) + ', thank you for applying to volunteer at Toto Eve 2027. We have your application, and our team will reach out to you very soon.', o['Reference'],
      [['Helping with', o['How they would like to help']], ['Time you can give', o['Time they can give']]],
      dayBlock_('The day') + '<p style="margin:14px 0 0">Every volunteer follows the Toto child-safety rules in every task with children.</p>') };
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
  const yes = /^(Yes|Yego)/i.test(String(f.attending || ''));
  return { subject: yes ? 'See you at Toto Eve 2027 (' + d.ref + ')' : 'Thank you for letting us know',
    html: page_(yes ? 'We look forward to welcoming you' : 'Thank you for your reply', 'Dear ' + esc_(f.fullName) + ', ' + (yes ? 'your attendance is confirmed. Your seat details will follow.' : 'we are sorry you cannot join us this time.'), d.ref, yes ? DAY_ROWS : [], '') };
}
function sponsorMail_(o, badge) {
  const ref = o['Reference'], t = TIERS[badge], amt = o['Gift (RWF)'], kids = o['Children sponsored'], yes = o['Coming on the day'] === 'Yes';
  const rows = (t ? [['Your badge', t.name]] : []).concat([['Your gift', rwf_(amt)]]);
  if (kids) rows.push(['Children you sponsor', kids]);
  if (o["Sponsors' Wall"]) rows.push(["Sponsors' Wall", o["Sponsors' Wall"]]);
  if (yes) rows.push(['Coming on the day', [o['Adults'], o['Children (age)']].filter(Boolean).join(', ')]);
  let extra = giveBlock_({ o: o, amount: amt, back: '&t=' + badge + '&n=' + kids }, !!t);
  if (yes) extra += dayBlock_('The day');
  return { subject: 'Thank you for joining Fill the Arena (' + ref + ')',
    html: page_(yes ? 'Your place is saved' : 'Your pledge is saved', 'Hello ' + esc_(first_(o['Name'])) + ', thank you' + (t ? ' for choosing the <b>' + esc_(t.name) + '</b> badge' : '') + '. Your gift of <b>' + rwf_(amt) + '</b> ' + giftTxt_(kids) + '.', ref, rows, extra) };
}
// How to pay, in every email: the amount, the reference, the Chango button, and the link to tell us it is done.
// How to pay, in every email: on Sinc, with mobile money or a card.
function changoBlock_(ref, amount, title) {
  return '<h3 style="' + H3 + '">' + (title || 'How to pay') + '</h3>' +
    '<p style="margin:0">Book and pay on Sinc with mobile money or a card. Your amount: <b>' + rwf_(amount) + '</b>.</p>' +
    btn_('Continue on Sinc', SINC_LINK) +
    '<p style="margin:10px 0 0;font-size:14px;color:#64708A">Need help? Call or WhatsApp ' + PHONE + ' and mention your reference ' + esc_(ref) + '.</p>';
}
function giveBlock_(x, badge) {
  const h = changoBlock_(x.o['Reference'], x.amount, 'How to give');
  return h + '<p style="margin:14px 0 0">' + (badge ? 'Once your gift is in, we send your receipt and your badge poster to post on your story, and your name joins the Wall of Badges.' : 'Once your gift is in, we send your receipt.') + '</p>';
}
function thankMail_(o) {
  const ref = o['Reference'], p = posterData_(o), t = TIERS[p.tier], name = o['Company'] || first_(o['Name']), coming = String(o['Coming on the day']).indexOf('Yes') === 0;
  const rows = (t ? [['Your badge', t.name]] : []).concat([['Gift received', rwf_(p.amt)]]);
  if (p.kids) rows.push(['Children you sponsor', p.kids]);
  if (o['Transaction ID']) rows.push(['Transaction ID', o['Transaction ID']]);
  if (o['Company'] && o['TIN']) rows.push(['TIN', o['TIN']]);
  let extra = (t ? btn_('Get your badge poster', posterLink_(ref)) : '') +
    '<h3 style="' + H3 + '">Pass the challenge on</h3><p style="margin:0">' + (t ? 'Post your badge poster on your WhatsApp or Instagram story and tag three friends. They have 48 hours to earn a badge and pass it on.' : 'Share it on your WhatsApp or Instagram story and tag three friends.') + ' Here is a caption you can copy:</p>' +
    '<div style="white-space:pre-wrap;background:#EEF3FB;border-radius:12px;padding:14px;margin-top:10px;font-size:15px;line-height:1.45;color:#15284B">' + esc_(caption_(p)) + '</div>';
  if (coming && t) extra += dayBlock_('See you at BK Arena') + '<p style="margin:10px 0 0">Show this email or your reference at the gate.</p>';
  if (o['Type'] === 'Parent registration') return { subject: 'Payment confirmed: see you at Toto Eve 2027 (' + ref + ')',
    html: page_('Thank you, ' + first_(o['Name']) + '!', 'Your payment is in, and your places are confirmed for ' + kidsTxt_(p.kids) + '. Your payment also helps bring a child who needs a sponsor.' + (t ? ' You earned the <b>' + esc_(t.name) + '</b> badge.' : ''), ref,
      DAY_ROWS.concat([['Paid', rwf_(p.amt)], ['Children', String(o['Children (age)']).split('; ').map(x => x.split(' (')[0]).join(', ')]]),
      (t ? btn_('Get your badge poster', posterLink_(ref)) : '') + '<p style="margin:16px 0 0">Show this email or your reference at the gate. You stay with your children all day.</p>') };
  return { subject: t ? 'Your ' + t.name + ' badge is ready! (' + ref + ')' : 'Thank you for your gift! (' + ref + ')',
    html: page_('Thank you, ' + name + '!', 'Your gift is in' + (t ? ', and you earned the <b>' + esc_(t.name) + '</b> badge' : '') + '. Your gift ' + giftTxt_(p.kids) + '.' + (t ? ' Your name is now on the Wall of Badges.' : ''), ref, rows, extra) };
}
function payAckMail_(d, name) {
  return { subject: 'We received your payment details (' + d.ref + ')',
    html: page_('Thank you, we are checking it', 'Hello ' + esc_(name) + ', thank you for donating through Chango. We match your donation and confirm it by email, usually the same day.', d.ref,
      [['Amount', rwf_(d.amount)], ['Chango transaction ID', d.txn], ['Phone used', d.phone]], '') };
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
// The address emails go out from: FROM_EMAIL when this account may send as it, otherwise '' (the account itself).
function sender_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('from');
  if (hit !== null) return hit;
  let from = '';
  try {
    const me = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
    if (me === FROM_EMAIL) from = FROM_EMAIL;
    else if (GmailApp.getAliases().some(a => String(a).toLowerCase() === FROM_EMAIL)) from = FROM_EMAIL;
  } catch (err) { console.error(err); }
  cache.put('from', from, 21600);
  return from;
}
function send_(to, subject, html) {
  const from = sender_();
  if (from) GmailApp.sendEmail(to, subject, 'Please open this email in an app that shows HTML.', { htmlBody: html, name: SENDER_NAME, replyTo: REPLY_TO, from: from });
  else MailApp.sendEmail({ to: to, subject: subject, htmlBody: html, name: SENDER_NAME, replyTo: REPLY_TO });
}
function sendMail_(ss, to, subject, html, ref, kind) {
  to = String(to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) return 'No email';
  try {
    if (MailApp.getRemainingDailyQuota() > 0) {
      send_(to, subject, html);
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
function eachRow_(ss, tab, fn) {
  const sh = ss.getSheetByName(tab);
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS[tab].length).getValues().forEach(v => fn(rowObj_(tab, v)));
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
function rowFrom_(tab, o) { return HEADERS[tab].map(h => o[h] == null ? '' : o[h]); }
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
function f_(d) { return (d && d.fields) || {}; }
function kidLine_(p) { return txt_(p.name) + ' (' + [p.sex, p.age ? p.age + ' years' : '', p.cls, txt_(p.school)].filter(Boolean).join(', ') + (txt_(p.medical) ? '; medical: ' + txt_(p.medical) : '') + (txt_(p.support) ? '; support: ' + txt_(p.support) : '') + ')'; }
function txt_(v) { return String(v == null ? '' : v).trim(); }
function int_(v) { return Math.round(Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0); }
function first_(s) { return String(s || '').trim().split(/\s+/)[0] || ''; }
function kidsTxt_(n) { n = Number(n) || 0; return n === 1 ? '1 child' : n + ' children'; }
function rowObj_(tab, v) { const o = {}; HEADERS[tab].forEach((h, i) => { o[h] = v[i]; }); return o; }
function rwf_(n) { return 'RWF ' + Number(n || 0).toLocaleString('en-US'); }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
