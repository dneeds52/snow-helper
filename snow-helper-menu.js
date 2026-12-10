/* SNOW Helper Menu — loaded by a single bookmarklet from any SN page.
   Bookmarklet: javascript:void(function(){var d=document;if(d.getElementById('snMenu'))return;var s=d.createElement('script');s.src='https://dneeds52.github.io/snow-helper/snow-helper-menu.js?'+Date.now();d.body.appendChild(s)}())
*/
(function(){
if(document.getElementById('snMenu'))return;

/* --- Session --- */
var tok=window.g_ck||'';
var gf=window.g_form||null;
if(!gf){try{for(var i=0;i<frames.length;i++){try{if(frames[i].g_form){gf=frames[i].g_form;if(!tok&&frames[i].g_ck)tok=frames[i].g_ck;break}}catch(e2){}}}catch(e){}}
if(!tok){try{for(var ti=0;ti<frames.length;ti++){try{if(frames[ti].g_ck){tok=frames[ti].g_ck;break}}catch(e3){}}}catch(e){}}
var Q='b0f881a7db916e00cdb372fc0f961973';
var OWNERS='5bcef6801bfb4950d96b531b234bcbb3,542e894edbddaa00cdb372fc0f961903,042e494edbddaa00cdb372fc0f9619cc,2e0e454edbddaa00cdb372fc0f9619c3,79a3054e47e95e9042f9ccdf016d431e';

/* --- Helpers --- */
function api(m,u,b){return fetch(u,{method:m,headers:{'Content-Type':'application/json',Accept:'application/json','X-UserToken':tok},body:b?JSON.stringify(b):undefined}).then(function(r){return r.json()})}

function confetti(){
  var c=['#a78bfa','#67e8f9','#f59e0b','#34d399','#f87171','#fb923c','#60a5fa'];
  for(var i=0;i<30;i++){
    var e=document.createElement('div');
    e.style.cssText='position:fixed;pointer-events:none;z-index:999999;width:'+(Math.random()*8+4)+'px;height:'+(Math.random()*8+4)+'px;background:'+c[Math.floor(Math.random()*c.length)]+';border-radius:'+(Math.random()>.5?'50%':'2px')+';left:'+(Math.random()*window.innerWidth)+'px;top:'+(Math.random()*window.innerHeight*.5+window.innerHeight*.25)+'px;opacity:1;transition:none';
    document.body.appendChild(e);
    var tx=(Math.random()-.5)*300,ty=(Math.random()-1)*300,r=Math.random()*720-360;
    setTimeout(function(el,x,y,ro){el.style.transition='transform 1s ease-out,opacity 1s ease-out';el.style.transform='translate('+x+'px,'+y+'px) rotate('+ro+'deg)';el.style.opacity='0';setTimeout(function(){if(el.parentNode)el.parentNode.removeChild(el)},1100)},10,e,tx,ty,r);
  }
}

function flash(btn,msg){
  if(!btn||!msg)return;
  var old=btn.textContent;
  btn.textContent=msg;
  setTimeout(function(){btn.textContent=old},1500);
}

function loadScript(url){var sc=document.createElement('script');sc.src=url+'?t='+Date.now();document.body.appendChild(sc)}

/* --- Tool Functions --- */
function grabTicket(btn){
  if(!gf){flash(btn,'No ticket open');return}
  var sd=gf.getValue('short_description')||'',desc=gf.getValue('description')||'';
  var txt=(sd+(desc?'\n'+desc:'')).trim();
  if(!txt){flash(btn,'No content');return}
  if(tok&&gf.getUniqueValue()){
    fetch('/api/now/table/sys_journal_field?sysparm_query=element_id='+gf.getUniqueValue()+'^elementINwork_notes,comments^ORDERBYDESCsys_created_on&sysparm_limit=20&sysparm_fields=element,value,sys_created_on,sys_created_by',{headers:{Accept:'application/json','X-UserToken':tok}})
    .then(function(r){return r.json()})
    .then(function(j){
      var a=(j.result||[]).map(function(e){return'['+(e.element==='work_notes'?'WN':'C')+' '+e.sys_created_on.substring(0,10)+' '+e.sys_created_by+'] '+e.value});
      navigator.clipboard.writeText(txt+(a.length?'\n\n--- ACTIVITY ---\n'+a.join('\n'):'')).then(function(){confetti()});
    }).catch(function(){navigator.clipboard.writeText(txt).then(function(){confetti()})});
  }else{navigator.clipboard.writeText(txt).then(function(){confetti()})}
}

function saveTicket(btn){
  if(!gf){flash(btn,'No ticket open');return}
  var num=gf.getValue('number')||'',sd=gf.getValue('short_description')||'';
  var fname=(num+(sd?' '+sd:'')).replace(/[\\/:*?"<>|.]/g,'').replace(/\s+/g,' ').trim()||'ticket';
  navigator.clipboard.writeText(fname).then(function(){confetti()});
}

function copyTicket(btn){
  if(!gf){flash(btn,'No ticket open');return}
  var num=gf.getValue('number')||'',sd=gf.getValue('short_description')||'';
  var sysId=gf.getUniqueValue()||'',tbl=gf.getTableName()||'sc_task';
  navigator.clipboard.writeText(num+' '+sd+'\n'+location.origin+'/nav_to.do?uri='+tbl+'.do?sys_id='+sysId).then(function(){confetti()});
}

function emailTicket(btn){
  if(!gf){flash(btn,'No ticket open');return}
  var num=gf.getValue('number')||'',sd=gf.getValue('short_description')||'',desc=gf.getValue('description')||'';
  var sysId=gf.getUniqueValue()||'',tbl=gf.getTableName()||'sc_task';
  var link=location.origin+'/nav_to.do?uri='+tbl+'.do?sys_id='+sysId;
  flash(btn,'Looking up name...');
  requesterInfo(tbl,sysId).then(function(info){
    var fn=(info.name.split(' ')[0])||'there';
    var nl='\r\n',subj=info.reqNum?(info.reqNum+' / '+num+' '+sd):(num+' '+sd);
    var body='Hi '+fn+'!'+nl+nl+'=== EMAIL INTRO GOES HERE ==='+nl+nl+'________________________________________'+nl+nl+num+' '+sd+nl+link+nl+nl+'Description:'+nl+nl+desc+nl+'________________________________________'+nl+nl;
    var text='SUBJECT: '+subj+nl+nl+body;
    navigator.clipboard.writeText(text).then(function(){confetti();flash(btn,info.name?'Copied for '+fn:'Copied (no name found)')},function(){prompt('Copy:',text)});
  });
}

/* Requester's name for the email greeting. Asks ServiceNow for the person's display name
   (g_form.getDisplayValue(field) returns the ticket NUMBER, which is why "Hi INC..." happened).
   Order: requested for (RITM / request), then caller, then requested by, then opened by. */
function requesterInfo(tbl,sysId){
  var looksLikeNumber=/^[A-Z]{2,}\d{5,}$/;
  function boxName(f){try{var b=gf.getDisplayBox&&gf.getDisplayBox(f);return b&&b.value||''}catch(e){return ''}}
  var fields=['request_item.requested_for','request.requested_for','requested_for','caller_id','requested_by','opened_by'];
  var fallback={name:'',reqNum:''};
  ['requested_for','caller_id','requested_by'].some(function(f){var n=boxName(f);if(n&&!looksLikeNumber.test(n)){fallback.name=n;return true}return false});
  fallback.reqNum=boxName('request');
  if(!tok||!sysId)return Promise.resolve(fallback);
  return api('GET','/api/now/table/'+tbl+'/'+sysId+'?sysparm_display_value=true&sysparm_exclude_reference_link=true&sysparm_fields='+fields.concat(['request.number','request_item.request.number']).join(','))
    .then(function(r){
      var rec=r&&r.result||{},name='';
      fields.some(function(f){var v=rec[f];if(v&&typeof v==='string'&&!looksLikeNumber.test(v)){name=v;return true}return false});
      return {name:name||fallback.name,reqNum:rec['request.number']||rec['request_item.request.number']||fallback.reqNum};
    }).catch(function(){return fallback});
}

function cleanTicket(btn){
  if(!gf){flash(btn,'No ticket open');return}
  var desc=gf.getValue('description')||'',nl='\n';
  gf.setValue('description','--- ADDITIONAL INFO NEEDED ---'+nl+'Department: '+nl+'Epic Security Template: '+nl+'Steps To Reproduce:'+nl+'  1. '+nl+'  2. '+nl+'  3. '+nl+nl+'--- ORIGINAL DESCRIPTION ---'+nl+desc);
  gf.setValue('short_description',(gf.getValue('short_description')||'').replace(/\w\S*/g,function(w){return w.charAt(0).toUpperCase()+w.substr(1)}));
  flash(btn,'Done!');
}

function fillTriage(btn){
  var p=prompt('Paste Triage Tagger payload:');if(!p)return;
  var d;try{d=JSON.parse(p)}catch(e){flash(btn,'Bad JSON');return}
  if(!gf){flash(btn,'No ticket open');return}
  var out=[];
  try{gf.setValue('short_description',d.short_description);out.push('Short desc: OK')}catch(e){out.push('Short desc: FAIL')}
  try{gf.setValue('description',d.description);out.push('Description: OK')}catch(e){out.push('Description: FAIL')}
  (d.extras||[]).forEach(function(x){try{gf.setValue(x.field,x.value);out.push(x.field.slice(0,20)+': set')}catch(e){out.push(x.field.slice(0,20)+': FAIL')}});
  if(d.set_ranking_from_order){try{var ord=gf.getValue('order')||'';var ones=ord.replace(/\D/g,'').slice(-1);if(ones){gf.setValue('u_ranking',ones);out.push('Ranking: '+ones)}}catch(e){}}
  if(d.ci){api('GET','/api/now/table/cmdb_ci?sysparm_limit=1&sysparm_fields=sys_id,name&sysparm_query=name='+encodeURIComponent(d.ci)).then(function(r){var rec=r.result&&r.result[0];if(rec){gf.setValue('cmdb_ci',rec.sys_id,rec.name);out.push('CI: '+rec.name)}}).catch(function(){})}
  if(d.tags&&d.tags.length&&tok&&gf.getUniqueValue()){
    var tbl=gf.getTableName(),key=gf.getUniqueValue();
    Promise.all(d.tags.map(function(name){
      return api('GET','/api/now/table/label?sysparm_limit=5&sysparm_fields=sys_id,name&sysparm_query=name='+encodeURIComponent(name)+'%5EownerIN'+OWNERS).then(function(r){
        var l=r.result&&r.result[0];
        if(!l)return api('GET','/api/now/table/label?sysparm_limit=5&sysparm_fields=sys_id,name&sysparm_query=nameLIKE'+encodeURIComponent(name)+'%5EownerIN'+OWNERS).then(function(r2){var l2=r2.result&&r2.result[0];if(!l2)throw 0;return api('POST','/api/now/table/label_entry',{label:l2.sys_id,table:tbl,table_key:key})});
        return api('POST','/api/now/table/label_entry',{label:l.sys_id,table:tbl,table_key:key})
      }).then(function(){return name+': applied'}).catch(function(){return name+': FAILED'})
    })).then(function(res){out=out.concat(res);alert(out.join('\n'))});
  }else{alert(out.join('\n'))}
}

function staleCheck(btn){
  if(!tok){flash(btn,'No SN session');return}
  var d=new Date();d.setDate(d.getDate()-7);
  var y=d.getFullYear(),mo=String(d.getMonth()+1).padStart(2,'0'),da=String(d.getDate()).padStart(2,'0');
  var hr=String(d.getHours()).padStart(2,'0'),mi=String(d.getMinutes()).padStart(2,'0'),se=String(d.getSeconds()).padStart(2,'0');
  var cutoff=y+'-'+mo+'-'+da+' '+hr+':'+mi+':'+se;
  var q='active=true^assignment_group='+Q+'^orderBETWEEN50@59^sys_updated_on<'+cutoff;
  var f='sys_id,number,short_description,order,sys_updated_on';
  Promise.all([
    api('GET','/api/now/table/sc_task?sysparm_query='+encodeURIComponent(q)+'&sysparm_fields='+f+'&sysparm_display_value=true&sysparm_limit=100'),
    api('GET','/api/now/table/incident?sysparm_query='+encodeURIComponent(q)+'&sysparm_fields='+f+'&sysparm_display_value=true&sysparm_limit=100'),
    api('GET','/api/now/table/change_request?sysparm_query='+encodeURIComponent(q)+'&sysparm_fields='+f+'&sysparm_display_value=true&sysparm_limit=100')
  ]).then(function(results){
    var items=[];results.forEach(function(r){if(r.result){r.result.forEach(function(t){items.push(t)})}});
    if(!items.length){flash(btn,'All clear!');return}
    var lines=items.map(function(t,i){var upd=(t.sys_updated_on||'unknown');if(upd.length>10)upd=upd.substring(0,10);return(i+1)+'. '+t.number+'\n   Order: '+(t.order||'?')+' | Updated: '+upd+'\n   '+(t.short_description||'').substring(0,50)});
    if(!confirm('Found '+items.length+' stale blocked item(s) (not updated since '+cutoff.substring(0,10)+'):\n\n'+lines.join('\n\n')+'\n\nOK = move to Update Needed\nCancel = leave as is'))return;
    Promise.all(items.map(function(t){
      var digits=(t.order||'50').toString().replace(/\D/g,'')||'50';var nw='1'+digits.slice(-1);
      var tbl=/^INC/.test(t.number)?'incident':(/^CHG/.test(t.number)?'change_request':'sc_task');
      return api('PATCH','/api/now/table/'+tbl+'/'+t.sys_id,{order:nw}).then(function(){return t.number+': done'}).catch(function(){return t.number+': FAILED'})
    })).then(function(res){alert('Done:\n\n'+res.join('\n'))});
  }).catch(function(e){flash(btn,'Error: '+e)});
}

/* --- Build Toolbar --- */
var menu=document.createElement('div');
menu.id='snMenu';
menu.style.cssText='background:#1a1a2e;border-bottom:2px solid #a78bfa;padding:5px 10px;font-family:system-ui,sans-serif;display:flex;align-items:center;gap:5px;z-index:99999;overflow-x:auto';

var lbl=document.createElement('span');
lbl.style.cssText='font-size:12px;font-weight:700;color:#a78bfa;letter-spacing:.08em;margin-right:4px;flex-shrink:0';
lbl.textContent='SNOW';
menu.appendChild(lbl);

var tools=[
  {name:'TaskMaster', icon:'🏅',color:'#fb923c',fn:function(){loadScript('https://dneeds52.github.io/snow-helper/snow-helper-taskmaster.js')}},
  {name:'Copy Info',  icon:'🔗',color:'#60a5fa',fn:copyTicket},
  {name:'Email',      icon:'✉️',color:'#fbbf24',fn:emailTicket},
  {name:'Save Title', icon:'💾',color:'#38bdf8',fn:saveTicket},
  {name:'Clean',      icon:'🧹',color:'#a78bfa',fn:cleanTicket},
  {name:'Stale',      icon:'⏰',color:'#f87171',fn:staleCheck},
  {name:'PC Review',  icon:'📋',color:'#34d399',fn:function(){loadScript('https://dneeds52.github.io/snow-helper/snow-helper-pc-review.js')}},
  {name:'PC Approval', icon:'🏛️',color:'#a78bfa',fn:function(){loadScript('https://dneeds52.github.io/snow-helper/snow-helper-council.js')}},
  {name:"What's Next",icon:'👉',color:'#67e8f9',fn:function(){loadScript('https://dneeds52.github.io/snow-helper/snow-helper-next.js')}},
  {name:'Huddle',     icon:'🗓️',color:'#a3e635',fn:function(){loadScript('https://dneeds52.github.io/snow-helper/snow-helper-huddle.js')}},
  {name:'_spacer'},
  {name:'_link',icon:'⚙️',color:'#a78bfa',url:'https://dneeds52.github.io/snow-helper/snow-helper-triage-tagger.html?popout=1'},
  {name:'Grabber',    icon:'📋',color:'#38bdf8',fn:grabTicket},
  {name:'Tagger',     icon:'🏷️',color:'#38bdf8',fn:fillTriage}
];

tools.forEach(function(t){
  if(t.name==='_spacer'){var sp=document.createElement('div');sp.style.flex='1';menu.appendChild(sp);return}
  if(t.name==='_link'){var a=document.createElement('a');a.href=t.url;a.target='_blank';a.style.cssText='font-size:15px;text-decoration:none;padding:4px 6px;border:1px solid '+t.color+';border-radius:4px;background:rgba(0,0,0,.2);display:inline-flex;align-items:center;flex-shrink:0';a.textContent=t.icon;a.title='Open Triage Tagger';a.onclick=function(e){e.stopPropagation();window.open(this.href,'triageTagger','width=430,height=960,resizable=yes,scrollbars=yes');e.preventDefault()};menu.appendChild(a);return}
  var b=document.createElement('button');
  b.style.cssText='font:13px system-ui,sans-serif;font-weight:500;padding:4px 8px;border:1px solid '+t.color+';border-radius:4px;background:rgba(0,0,0,.2);color:#e2e8f0;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:3px;line-height:1;flex-shrink:0';
  b.innerHTML='<span style="font-size:14px">'+t.icon+'</span> '+t.name;
  b.onmouseover=function(){this.style.opacity='.7'};
  b.onmouseout=function(){this.style.opacity='1'};
  b.onclick=function(e){e.preventDefault();e.stopPropagation();t.fn(this)};
  menu.appendChild(b);
});

document.body.insertBefore(menu,document.body.firstChild);
})();
