/* Huddle - builds the weekly ASAP huddle "Team updates" view from ServiceNow.
   Loaded by the SNOW menu bookmarklet (snow-helper-menu.js) on any ServiceNow page.
   READ-ONLY: it only reads ServiceNow (with your own login, like What's Next) and never changes anything.
   Shows, per person: active projects they have a resource plan on (with project name and Next Go Live),
   and their Top 5 tickets (Ranking 1-5) with each ticket's latest work note. "Copy for OneNote" copies it as formatted text to paste into OneNote.
   Show/hide uses element.style.display only (repo rule). */
(function () {
  'use strict';
  var OV_ID = 'snHuddleOverlay';
  if (document.getElementById(OV_ID)) { document.getElementById(OV_ID).remove(); return; }

  /* ---------------- config ---------------- */
  var GROUP = 'b0f881a7db916e00cdb372fc0f961973'; // EPIC-ASAP assignment group
  var TEAM = [                                     // name shown on the huddle page, ServiceNow user sys_id
    { name: 'Darcy',    id: '5bcef6801bfb4950d96b531b234bcbb3' },
    { name: 'Kelsy',    id: '542e894edbddaa00cdb372fc0f961903' },
    { name: 'David',    id: '042e494edbddaa00cdb372fc0f9619cc' },
    { name: 'Gui',      id: '2e0e454edbddaa00cdb372fc0f9619c3' },
    { name: 'Victoria', id: '79a3054e47e95e9042f9ccdf016d431e' }
  ];
  var SHOW_TOP = 5;      // ranked items shown per person before "Show N more"
  var GOLIVE_DAYS = 30;  // go-lives within this many days AFTER the huddle date
  var HUDDLE_DAY = 3;    // huddle weekday (0=Sun .. 3=Wed); the go-live window is counted from the next one

  var MOCK = window.SNHUDDLE_MOCK || null; // preview/testing only
  var tok = MOCK ? 'mock' : window.g_ck;
  if (!tok) { for (var i = 0; i < frames.length; i++) { try { if (frames[i].g_ck) { tok = frames[i].g_ck; break; } } catch (e) {} } }
  if (!tok) { window.alert('Open a ServiceNow page first.'); return; }
  var BASE = MOCK ? (MOCK.base || '') : location.origin;

  /* ---------------- helpers ---------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function v(f) { return f && typeof f === 'object' ? f.value : f; }
  function dv(f) { return f && typeof f === 'object' ? (f.display_value || f.value) : f; }
  function api(path) {
    if (MOCK) return Promise.resolve(MOCK.route(path));
    return fetch(BASE + path, { headers: { Accept: 'application/json', 'X-UserToken': tok } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { return j.result || []; });
  }
  function q(table, query, fields, limit) {
    return api('/api/now/table/' + table + '?sysparm_query=' + encodeURIComponent(query) +
      (fields ? '&sysparm_fields=' + fields : '') +
      '&sysparm_display_value=all&sysparm_exclude_reference_link=true&sysparm_limit=' + (limit || 500));
  }
  function shorten(t) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > 300 ? t.slice(0, 300) + '…' : t; }
  function link(table, id) { return BASE + '/' + table + '.do?sys_id=' + id; }
  function listLink(table, query) { return BASE + '/' + table + '_list.do?sysparm_query=' + encodeURIComponent(query); }
  // the person's lists in ServiceNow, so the headings can open them for updating
  function projectsLink(uid) { return listLink('pm_project', 'active=true^RLQUERYresource_plan.task,>=1^members_listLIKE' + uid + '^ENDRLQUERY'); }
  function top5Link(uid) {
    var h = function (c) { return 'sys_class_name=' + c + '^active=true^assignment_group=' + GROUP + '^u_rankingBETWEEN1@5^assigned_to=' + uid; };
    return listLink('task', 'NQ' + h('sc_task') + '^NQ' + h('incident') + '^ORDERBYu_ranking');
  }
  function ymd(s) { var m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? m[1] + '-' + m[2] + '-' + m[3] : ''; }
  function mdy(s) { var d = ymd(s); if (!d) return ''; var p = d.split('-'); return (+p[1]) + '/' + (+p[2]) + '/' + p[0].slice(2); }
  function huddleDate() { var n = new Date(); n.setHours(0, 0, 0, 0); n.setDate(n.getDate() + ((HUDDLE_DAY - n.getDay() + 7) % 7)); return n; }
  function ymdOf(dt) { return dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2); }
  function daysUntil(s) { var d = ymd(s); if (!d) return null; var t = new Date(d + 'T00:00:00'), n = new Date(); n.setHours(0, 0, 0, 0); return Math.round((t - n) / 86400000); }
  // the "Next Go Live" field is a custom field; find it by name so we don't depend on its exact name
  function goLiveOf(p) { var k = Object.keys(p).filter(function (k) { return /go_?live/i.test(k); }); for (var i = 0; i < k.length; i++) { var x = v(p[k[i]]); if (ymd(x)) return x; } return ''; }


  /* Latest work note per ticket. First try the notes table (sys_journal_field); many accounts can't read it
     (it just comes back empty), so for anything still missing, read the ticket's own Work notes text,
     which ServiceNow returns newest first as "2026-12-09 14:00:00 - Kelsy Hodde (Work notes)\nthe note...". */
  function lastWorkNotes(rows) {
    var out = {}, ids = rows.map(function (x) { return v(x.sys_id); }).filter(Boolean);
    if (!ids.length) return Promise.resolve(out);
    return q('sys_journal_field', 'element=work_notes^element_idIN' + ids.join(',') + '^ORDERBYDESCsys_created_on',
      'element_id,value,sys_created_on,sys_created_by', 2000).catch(function () { return []; }).then(function (r) {
      r.forEach(function (n) { var id = v(n.element_id); if (id && !out[id]) out[id] = { when: v(n.sys_created_on), who: v(n.sys_created_by), text: shorten(v(n.value)) }; });
      var byTable = {};
      rows.forEach(function (x) { var id = v(x.sys_id); if (id && !out[id]) (byTable[v(x.sys_class_name)] = byTable[v(x.sys_class_name)] || []).push(id); });
      return Promise.all(Object.keys(byTable).map(function (tb) {
        return q(tb, 'sys_idIN' + byTable[tb].join(','), 'sys_id,work_notes', 500).then(function (rr) {
          rr.forEach(function (x) { var n = firstEntry(dv(x.work_notes)); if (n) out[v(x.sys_id)] = n; });
        }).catch(function () {});
      }));
    }).then(function () { return out; });
  }
  function firstEntry(text) {
    var re = /(\d{1,4})[-\/.](\d{1,2})[-\/.](\d{2,4})\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\s+-\s+([^\n(]*?)\s*\((?:Work notes)\)\s*\n?/i;
    var m = re.exec(String(text || '')); if (!m) return null;
    var rest = String(text).slice(m.index + m[0].length);
    var next = rest.search(/\n\s*\d{1,4}[-\/.]\d{1,2}[-\/.]\d{2,4}\s+\d{1,2}:\d{2}[^\n]*\((?:Work notes|Additional comments|Comments)\)/i);
    var y = m[1].length === 4 ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : (m[3].length === 4 ? m[3] : '20' + m[3]) + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
    return { when: y, who: m[4], text: shorten(next >= 0 ? rest.slice(0, next) : rest) };
  }

  /* ---------------- data ---------------- */
  function loadAll() {
    var memberQ = TEAM.map(function (t) { return 'members_listLIKE' + t.id; }).join('^OR');
    var plans = q('resource_plan', memberQ + '^task.active=true', 'members_list,task', 500);
    var topQ = function (cls) { return 'sys_class_name=' + cls + '^active=true^assignment_group=' + GROUP + '^u_rankingBETWEEN1@5'; };
    var tops = q('task', 'NQ' + topQ('sc_task') + '^NQ' + topQ('incident') + '^ORDERBYu_ranking', 'sys_id,sys_class_name,number,short_description,assigned_to,u_ranking,state', 500);
    return Promise.all([plans, tops]).then(function (r) {
      var planRows = r[0], topRows = r[1];
      var tIds = topRows.map(function (x) { return v(x.sys_id); }).filter(Boolean);
      var notesP = lastWorkNotes(topRows);
      var projIds = {}; planRows.forEach(function (p) { var t = v(p.task); if (t) projIds[t] = true; });
      var ids = Object.keys(projIds);
      var projP = ids.length ? q('pm_project', 'sys_idIN' + ids.join(',') + '^active=true', '', 500) : Promise.resolve([]);
      return Promise.all([projP, notesP]).then(function (pn) {
        var projects = pn[0], lastNote = pn[1];
        var byId = {}; projects.forEach(function (p) { byId[v(p.sys_id)] = p; });
        var people = TEAM.map(function (t) {
          var seen = {}, proj = [];
          planRows.forEach(function (pl) {
            var mem = String(v(pl.members_list) || ''), pid = v(pl.task);
            if (mem.indexOf(t.id) < 0 || !byId[pid] || seen[pid]) return;
            seen[pid] = true; var p = byId[pid];
            proj.push({ id: pid, number: dv(p.number), name: dv(p.short_description), state: dv(p.state), golive: goLiveOf(p) });
          });
          proj.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
          var top = topRows.filter(function (x) { return v(x.assigned_to) === t.id; }).map(function (x) {
            return { note: lastNote[v(x.sys_id)] || null, id: v(x.sys_id), table: v(x.sys_class_name), number: dv(x.number), name: dv(x.short_description), rank: +v(x.u_ranking) || 0, state: dv(x.state) };
          }).sort(function (a, b) { return a.rank - b.rank; });
          return { name: t.name, id: t.id, projects: proj, top: top };
        });
        var lives = [];
        people.forEach(function (pp) { pp.projects.forEach(function (p) { var d = daysUntil(p.golive); if (d !== null && d >= 0 && d <= GOLIVE_DAYS + daysUntil(ymdOf(huddleDate()))) lives.push({ when: p.golive, name: p.name, number: p.number, who: pp.name }); }); });
        var lv = {}; lives = lives.filter(function (l) { var k = l.number; if (lv[k]) { lv[k].who += ', ' + l.who; return false; } lv[k] = l; return true; });
        lives.sort(function (a, b) { return ymd(a.when) < ymd(b.when) ? -1 : 1; });
        return { people: people, lives: lives };
      });
    });
  }

  /* ---------------- render (same HTML is used on screen and for OneNote) ---------------- */
  function buildHtml(d, forCopy) {
    var h = '<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt">';
    var hd = huddleDate(), end = new Date(hd); end.setDate(end.getDate() + GOLIVE_DAYS);
    h += '<p><b>Upcoming LIVES (through ' + mdy(ymdOf(end)) + ', 30 days after the ' + mdy(ymdOf(hd)) + ' huddle)</b></p><ul>';
    h += d.lives.length ? d.lives.map(function (l) { return '<li>' + esc(mdy(l.when)) + ' – ' + esc(l.name) + ' (' + esc(l.number) + ') – ' + esc(l.who) + '</li>'; }).join('') : '<li>None in that window</li>';
    h += '</ul><p><b>Team updates</b></p><ul>';
    d.people.forEach(function (p, i) {
      h += '<li><b>' + esc(p.name) + '</b><ul>';
      h += '<li><a href="' + esc(projectsLink(p.id)) + '"><u>Projects</u></a><ul>' + (p.projects.length ? p.projects.map(function (x) {
        return '<li><a href="' + esc(link('pm_project', x.id)) + '">' + esc(x.name) + '</a> (' + esc(x.number) + ') – ' + esc(x.state) + (x.golive ? ' – Next go-live ' + esc(mdy(x.golive)) : '') + '<ul><li>&nbsp;</li></ul></li>';
      }).join('') : '<li>No active projects</li>') + '</ul></li>';
      var item = function (x) {
        return '<li>#' + x.rank + ' <a href="' + esc(link(x.table, x.id)) + '">' + esc(x.number) + '</a> – ' + esc(x.name) + ' – ' + esc(x.state) + '<ul><li>' + (x.note ? '<i>' + esc(mdy(x.note.when)) + ' ' + esc(x.note.who) + ':</i> ' + esc(x.note.text) : '&nbsp;') + '</li></ul></li>';
      };
      // first 5 by ranking; the rest sit behind "Show N more" on screen, and become a link to ServiceNow in the OneNote copy
      var first = p.top.slice(0, SHOW_TOP), rest = p.top.slice(SHOW_TOP), more = '';
      if (rest.length) more = forCopy
        ? '<li><a href="' + esc(top5Link(p.id)) + '">+' + rest.length + ' more ranked in ServiceNow</a></li>'
        : '<li><a href="#" data-more="' + i + '">Show ' + rest.length + ' more</a><ul id="snHuddleMore' + i + '" style="display:none">' + rest.map(item).join('') + '</ul></li>';
      h += '<li><a href="' + esc(top5Link(p.id)) + '"><u>Top 5</u></a><ul>' + (p.top.length ? first.map(item).join('') + more : '<li>Nothing ranked</li>') + '</ul></li>';
      h += '</ul></li>';
    });
    return h + '</ul></div>';
  }

  function copyHtml(html, btn) {
    var text = html.replace(/<li>/g, '\n- ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
    var done = function () { btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = 'Copy for OneNote'; }, 2000); };
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var div = document.createElement('div'); div.innerHTML = html; div.style.position = 'fixed'; div.style.left = '-9999px';
      document.body.appendChild(div); var r = document.createRange(); r.selectNodeContents(div);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); try { document.execCommand('copy'); done(); } catch (e) {} s.removeAllRanges(); div.remove();
    }
  }

  /* ---------------- overlay ---------------- */
  var ov = document.createElement('div'); ov.id = OV_ID;
  ov.style.cssText = 'position:fixed;top:48px;right:16px;width:640px;max-height:80vh;overflow:auto;background:#fff;color:#111;border:2px solid #a78bfa;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.35);z-index:100000;font-family:system-ui,sans-serif';
  var bar = document.createElement('div');
  bar.style.cssText = 'position:sticky;top:0;background:#1a1a2e;color:#e2e8f0;padding:8px 12px;display:flex;align-items:center;gap:8px';
  bar.innerHTML = '<b style="color:#a78bfa;flex:1">🗓️ Huddle – team projects &amp; Top 5</b>';
  function mkBtn(label) { var b = document.createElement('button'); b.textContent = label; b.style.cssText = 'font:13px system-ui;padding:4px 10px;border:1px solid #a78bfa;border-radius:4px;background:rgba(0,0,0,.2);color:#e2e8f0;cursor:pointer'; bar.appendChild(b); return b; }
  // "Show" picker: one person or Everyone, remembered in this browser
  var PICK_KEY = 'snHuddle_who';
  var pick = document.createElement('select');
  pick.style.cssText = 'font:13px system-ui;padding:3px 6px;border:1px solid #a78bfa;border-radius:4px;background:#1a1a2e;color:#e2e8f0';
  pick.innerHTML = '<option value="all">Everyone</option>' + TEAM.map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + '</option>'; }).join('');
  pick.value = (function () {
    var saved = ''; try { saved = localStorage.getItem(PICK_KEY) || ''; } catch (e) {}
    if (saved === 'all' || TEAM.some(function (t) { return t.id === saved; })) return saved;
    // first time: start on you, if you're on the team
    var me = ''; try { me = (window.g_user && (g_user.userID || g_user.userId)) || ''; } catch (e) {}
    return TEAM.some(function (t) { return t.id === me; }) ? me : 'all';
  })();
  bar.appendChild(pick);
  var copyBtn = mkBtn('Copy for OneNote'), refBtn = mkBtn('Refresh'), xBtn = mkBtn('✕');
  var body = document.createElement('div'); body.style.cssText = 'padding:10px 16px';
  ov.appendChild(bar); ov.appendChild(body); document.body.appendChild(ov);
  copyBtn.style.display = 'none';
  xBtn.onclick = function () { ov.remove(); };
  var html = '', data = null;
  // keep only the picked person (and the go-lives they're on); Everyone keeps it all
  function picked(d) {
    if (pick.value === 'all') return d;
    var who = TEAM.filter(function (t) { return t.id === pick.value; })[0];
    return { people: d.people.filter(function (p) { return p.id === pick.value; }),
             lives: d.lives.filter(function (l) { return (', ' + l.who + ',').indexOf(', ' + who.name + ',') >= 0; }) };
  }
  function show() { if (!data) return; var d = picked(data); html = buildHtml(d, true); body.innerHTML = buildHtml(d, false); }
  pick.onchange = function () { try { localStorage.setItem(PICK_KEY, pick.value); } catch (e) {} show(); };
  function run() {
    copyBtn.style.display = 'none';
    body.innerHTML = '<p>Loading from ServiceNow…</p>';
    loadAll().then(function (d) { data = d; show(); copyBtn.style.display = 'inline-block'; })
      .catch(function (e) { body.innerHTML = '<p style="color:#b91c1c">Couldn’t load (' + esc(e && e.message) + '). Make sure you’re signed in to ServiceNow and try Refresh.</p>'; });
  }
  copyBtn.onclick = function () { copyHtml(html, copyBtn); };
  body.onclick = function (e) {
    var a = e.target.closest && e.target.closest('a[data-more]'); if (!a) return;
    e.preventDefault();
    var ul = document.getElementById('snHuddleMore' + a.getAttribute('data-more')), open = ul.style.display !== 'none';
    ul.style.display = open ? 'none' : 'block';
    a.textContent = open ? 'Show ' + ul.children.length + ' more' : 'Show less';
  };
  refBtn.onclick = run;
  run();
})();
