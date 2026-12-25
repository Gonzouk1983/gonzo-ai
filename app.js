'use strict';
const $ = id => document.getElementById(id);
const all = selector => document.querySelectorAll(selector);
const show = (el,visible) => {el.hidden=!visible;};
const make = (tag,value,cls) => {
  const el=document.createElement(tag);
  if(value!=null) el.textContent=value;
  if(cls) el.className=cls;
  return el;
};
let server='';
const storageKey='gonzo:'+location.pathname;
const hostPattern=/^https:\/\/[a-z0-9-]+\.[a-z0-9.-]+\.ts\.net:8443\/?$/i;
const safeText=/^[a-zA-Z0-9_-]{43}$/;
const randomKey=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  .replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
let token='', expiry, view='chat', waiting=false, checking=false, records=[];
let memorySerial=0;
const q=$('prompt'), main=document.querySelector('main');

function reset(reason=''){
  token='';clearTimeout(expiry);
  document.body.classList.remove('signed');
  $('settings').close();
  $('login').reset();$('server').value=server;restoreAddress();
  $('loginError').textContent=reason;
  records=[]; memorySerial++;
  $('records').replaceChildren();$('query').value='';$('category').length=1;
  $('feed').replaceChildren();$('count').textContent='';
  for(const id of ['core','ollama','modelName','total','duration','checked']) $(id).textContent='—';
  $('model').querySelector('span').textContent='Checking model';
  $('state').querySelector('span').textContent='Checking';
  $('state').removeAttribute('data-status');
  waiting=false;checking=false;q.value='';resize();
  $("clear").disabled=false;
  for(const el of all('nav,#tools,#intro,#thread,#dock,.page')) show(el,false);
  show($('welcome'),true);show($('signin'),true);
  main.scrollTop=0;
}
async function api(path,body,timeout=16000){
  const session=token;
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeout);
  const opts={headers:{},credentials:'omit',signal:controller.signal,redirect:'error'};
  if(session)opts.headers.Authorization='Bearer '+session;
  if(body){
    opts.method='POST';opts.headers['Content-Type']='application/json';
    opts.body=JSON.stringify(body);
  }
  try{
    const response=await fetch(server+'/api/'+path,opts);
    if(session!==token)throw Error('Session changed.');
    if(response.status===401 && session){reset('Please sign in again.');throw Error('Session expired.');}
    const data=await response.json();
    if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Request failed ('+response.status+').');
    return data;
  }catch(err){
    if(err.name==='AbortError')throw Error('Timed out. Check the system before resending.');
    if(err instanceof TypeError || err instanceof SyntaxError)throw Error('Cannot reach Debian. Check Tailscale, the address and browser network permission.');
    throw err;
  }finally{clearTimeout(timer);}
}
function restoreAddress(){
  try{
    const remembered=localStorage.getItem(storageKey);
    if(remembered&&hostPattern.test(remembered)){
      $('server').value=remembered;$('remember').checked=true;
    }
  }catch(_){}
}
restoreAddress();
$('login').onsubmit=async e=>{
  e.preventDefault();
  const submit=e.target.querySelector('button');
  submit.disabled=true;
  try{
    const address=$('server').value.trim();
    if(!hostPattern.test(address))throw Error('Paste the private HTTPS address ending in .ts.net:8443');
    server=new URL(address).origin;
    try{
      if($('remember').checked)localStorage.setItem(storageKey,server);
      else localStorage.removeItem(storageKey);
    }catch(_){}
    const verifier=randomKey(), state=randomKey();
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
    const challenge=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    sessionStorage.setItem(storageKey+':pending',JSON.stringify({server,verifier,state,until:Date.now()+600000}));
    $('loginError').textContent='Opening your private server…';
    location.assign(server+'/#'+new URLSearchParams({challenge,state}));
  }catch(err){
    $('loginError').textContent=err.message||'Enable tab storage and use HTTPS.';
    submit.disabled=false;
  }
};
async function finish(){
  const params=new URLSearchParams(location.hash.slice(1));
  if(!params.has('code'))return;
  history.replaceState(null,'',location.pathname);
  const button=$('login').querySelector('button');
  button.disabled=true;
  try{
    const pending=JSON.parse(sessionStorage.getItem(storageKey+':pending')||'null');
    sessionStorage.removeItem(storageKey+':pending');
    if(!pending||!hostPattern.test(pending.server)||!safeText.test(pending.verifier)||
       pending.until<Date.now()||pending.state!==params.get('state')||!safeText.test(params.get('code')))
      throw Error('Start a new sign-in from this tab.');
    server=pending.server;
    $('server').value=server;
    $('loginError').textContent='Connecting to your server…';
    const data=await api('exchange',{code:params.get('code'),verifier:pending.verifier,state:pending.state});
    token=data.token;expiry=setTimeout(()=>reset('Session expired. Please sign in.'),data.expires_in*1000);
    $('loginError').textContent='';
    document.body.classList.add('signed');
    show($('signin'),false);show($('tools'),true);show(document.querySelector('nav'),true);
    navigate('chat');health();
  }catch(err){$('loginError').textContent=err.message;}
  finally{button.disabled=false;}
}
window.addEventListener('pageshow',e=>{if(e.persisted){$('login').querySelector('button').disabled=false;$('loginError').textContent='';}});
$('logout').onclick=()=>{
  const old=token;
  reset();
  fetch(server+'/api/logout',{method:'POST',headers:{Authorization:'Bearer '+old,'Content-Type':'application/json'},body:'{}',credentials:'omit',keepalive:true}).catch(()=>{});
};
window.addEventListener('pageshow',e=>{if(e.persisted)reset();});
function navigate(next){
  view=next;
  all('nav button').forEach(b=>{
    if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
  const chat=view==='chat', empty=!$('feed').childElementCount;
  show($('welcome'),chat&&empty);show($('intro'),chat&&empty);show($('thread'),chat&&!empty);
  show($('dock'),chat);show($('memoryPage'),view==='memory');show($('systemPage'),view==='system');
  main.scrollTop=0;
  if(chat){resize();scrollThread();}
  if(view==='memory')loadMemory();
  if(view==='system')health();
}
all('nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view));
$('settingsBtn').onclick=()=>$('settings').showModal();
$('close').onclick=()=>$('settings').close();
$('clear').onclick=()=>{
  $('feed').replaceChildren();$('settings').close();navigate('chat');
};
$('state').onclick=$('model').onclick=()=>navigate('system');
$('refresh').onclick=health;
async function health(){
  if(checking||!token)return;
  checking=true;
  const session=token;
  $('refresh').disabled=true;$('checked').textContent='Checking…';
  let data={},error='';
  try{data=await api('health');}catch(e){error=e.message;}
  if(session!==token)return;
  checking=false;$('refresh').disabled=false;
  const ok=data.core==='online'&&data.ollama==='ready';
  $('state').dataset.status=ok?'on':'off';
  $('state').querySelector('span').textContent=ok?'Online':error?'Unavailable':'Not ready';
  $('core').textContent=data.core||'Unknown';
  $('ollama').textContent=data.ollama||'Unknown';
  $('modelName').textContent=data.model||'—';
  $('model').querySelector('span').textContent=data.model?.replace(/:latest$/,'').toUpperCase()||'Check connection';
  $('total').textContent=data.memory_count??'—';
  $('checked').textContent=error||('Last checked at '+new Date().toLocaleTimeString('en-GB'));
}
setInterval(()=>{if(!document.hidden)health();},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)health();});
function filter(){
  const search=$('query').value.trim().toLowerCase(), category=$('category').value;
  const filtered=records.filter(row=>(!category||row.category===category)&&
    (row.content+' '+row.category).toLowerCase().includes(search));
  $('records').replaceChildren();
  for(const row of filtered){
    const item=make('div');
    item.append(make('b',row.category),make('p',row.content));
    $('records').append(item);
  }
  $('count').textContent=records.length?filtered.length+' of '+records.length+' shown':'No saved memories.';
}
$('query').oninput=$('category').onchange=filter;
$('reloadMemory').onclick=loadMemory;
async function loadMemory(){
  const serial=++memorySerial;
  $('records').replaceChildren();$('count').textContent='Loading memories…';
  $('reloadMemory').disabled=$('query').disabled=$('category').disabled=true;
  try{
    const data=await api('memory');
    if(serial!==memorySerial)return;
    if(!Array.isArray(data))throw Error('Unexpected memory format.');
    records=data;
    const previously=$('category').value;
    $('category').length=1;
    for(const name of [...new Set(records.map(m=>m.category))].sort()){
      $('category').add(new Option(name,name));
    }
    $('category').value=previously;$('category').selectedIndex=Math.max(0,$('category').selectedIndex);
    filter();
  }catch(e){if(serial===memorySerial){records=[];$('count').textContent=e.message;}}
  finally{if(serial===memorySerial)$('reloadMemory').disabled=$('query').disabled=$('category').disabled=false;}
}
function scrollThread(){ $('thread').scrollTop=$('thread').scrollHeight; }
function resize(){
  q.style.height='auto';q.style.height=Math.max(24,q.scrollHeight)+'px';
  $('counter').textContent=q.value.length>=1800?q.value.length+'/2000':'';
  $('send').disabled=waiting||!q.value.trim();
}
q.oninput=resize;
q.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey&&$('enter').checked){
    e.preventDefault(); if(!waiting&&q.value.trim())$('composer').requestSubmit();
  }
};
all('.ideas button').forEach(b=>b.onclick=()=>{
  q.value=b.dataset.prompt;resize();q.focus();q.setSelectionRange(q.value.length,q.value.length);
});
function post(kind,value,seconds){
  const item=make('article',null,kind);
  if(kind!=='me'){
    const name=make('small');
    const mark=make('img');mark.src='./mark.svg';mark.alt='';
    name.append(mark,kind==='error'?'Message not confirmed':'GONZO AI');
    if(Number.isFinite(seconds))name.append(make('time',seconds.toFixed(2)+' s'));
    item.append(name);
  }
  item.append(make('div',value));$('feed').append(item);
  return item;
}
$('composer').onsubmit=async e=>{
  e.preventDefault();
  const message=q.value.trim(),session=token;
  if(!message||waiting||!session)return;
  waiting=true;$('clear').disabled=true;
  q.value='';resize();post('me',message);
  const pending=post('ai','Thinking…'); pending.id='pending';
  navigate('chat');scrollThread();
  if(matchMedia('(pointer:fine)').matches)q.focus();else q.blur();
  try{
    const data=await api('chat',{message},137000);
    if(token!==session)return;
    if(!data.response?.trim())throw Error('No answer returned. Try a shorter prompt.');
    pending.remove();post('ai',data.response,data.duration_seconds);
    $('duration').textContent=Number.isFinite(data.duration_seconds)?data.duration_seconds.toFixed(2)+' s':'—';
  }catch(err){
    if(token!==session)return;
    pending.remove();
    const row=post('error',err.message);
    const restore=make('button','Restore draft');
    restore.onclick=()=>{
      if(q.value&&!confirm('Replace your current draft?'))return;
      q.value=message;resize();q.focus();
    };
    row.append(restore);
  }finally{
    if(token===session){
      waiting=false;$('clear').disabled=false;resize();scrollThread();
    }
  }
};

finish();
