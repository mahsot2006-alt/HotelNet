'use strict';
const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)];
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const cyan='#49d9ff',green='#3ae3b0',red='#ff7185',amber='#ffc573';
let state,d,s,tab=0,scenario=0,editing,points,zones,chart,bars,busy=false;
const icons={
 pc:'M2 3H22V17H2ZM12 17V21M7 21H17',
 laptop:'M4 5H20V17H4ZM2 20H22',
 phone:'M6 2H18V22H6ZM11 19H13',
 pos:'M5 2H19V22H5ZM8 6H16V10H8ZM9 14H10M14 14H15M9 18H10M14 18H15',
 camera:'M2 6H16V18H2ZM16 10L22 6V18L16 14',
 net:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M3 12H21M12 3Q4 12 12 21Q20 12 12 3',
 shield:'M12 2L21 6V12Q20 19 12 22Q4 19 3 12V6ZM8 12L11 15L16 9',
 sw:'M2 7H22V17H2ZM6 11V13M10 11V13M14 11V13M18 11V13',
 ap:'M2 8Q12 -1 22 8M5 12Q12 5 19 12M8 16Q12 12 16 16M12 20H12.2',
 block:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M6 6L18 18',
 alert:'M12 2L23 21H1ZM12 9V14M12 18H12.1'
};
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="'+icons[k]+'"/></svg>';
const option=(v,t,sel)=>`<option value="${v}" ${String(v)===String(sel)?'selected':''}>${esc(t)}</option>`;
function toast(t){$('toast').textContent=t;$('toast').hidden=false;setTimeout(()=>$('toast').hidden=true,3800)}
async function api(action='',body={}){
 if(busy)return false;
 busy=true;
 try{
  const response=await fetch('/api'+(action?'/'+action:''),action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  if(!response.ok)throw Error('Деректерді тексеріңіз немесе серверді қайта қосыңыз.');
  state=await response.json();d=state.data;s=d.settings;
  render();return true;
 }catch(e){console.error(e);toast(e.message);if(action)setTimeout(()=>api(),400);return false}
 finally{busy=false}
}
function save(){ $('verdict').innerHTML=$('outcome').innerHTML='';return api('save',{data:d}) }
function go(n){
 tab=n;document.body.dataset.tab=n;
 $('title').textContent=['Желі қауіпсіздігі','Желі және қатынас ережелері','Wi-Fi қауіпсіздігі','Шабуыл симуляторы','Сынақ нәтижелері'][n];
 all('section').forEach((el,i)=>el.hidden=i!==n);
 all('nav button').forEach((el,i)=>el.classList.toggle('active',n===i));
 document.querySelector('.workspace').hidden=n===4||n===2;
 $('stats').hidden=n!==0;
 if(state)render();
}
all('[data-tab],[data-go]').forEach(el=>el.onclick=()=>{go(+(el.dataset.go??el.dataset.tab));window.scrollTo(0,0)});
function stats(){
 $('stats').innerHTML=[['pc','Белсенді құрылғылар',d.devices.length,cyan],['block','Бұғатталған әрекеттер',state.counts.block||0,amber],['alert','Оқиғалар • инциденттер',state.counts.incident||0,red],['shield','Қорғаныс индексі',state.score+' / 100',green]].map(([k,name,v,c],i)=>
 `<div class="stat" style="color:${c}">${icon(k)}<div><label>${name}</label><div class="value">${v}</div>${i===3?'<div class="meter"><div style="width:'+state.score+'%"></div></div>':''}</div></div>`).join('');
}
function range(k,t,min,max){
 return `<label class="range"><output>${s[k]}</output>${t}<input type="range" data-key="${k}" min="${min}" max="${max}" value="${s[k]}"></label>`;
}
function settings(){
 const toggle=(k,t)=>`<label class="toggle">${t}<input type="checkbox" data-key="${k}" ${s[k]?'checked':''} ${k==='pmf'&&s.mode==='WPA3'?'disabled':''}></label>`;
 $('settings').innerHTML=toggle('vlan','VLAN бөлу')+'<label class="toggle">Wi-Fi<select data-key="mode">'+['WPA2','WPA2/WPA3','WPA3'].map(m=>option(m,m,s.mode)).join('')+'</select></label>'+toggle('isolate','Қонақтарды оқшаулау')+toggle('pmf','PMF'+(s.mode==='WPA3'?' · міндетті':''))+toggle('verify','Профильді тексеру')+range('length','Құпиясөз ұзындығы',8,63)+range('classes','Таңба топтары',1,4);
 $('cards').innerHTML=['WPA2','WPA3','WPA2/WPA3'].map((m,i)=>`<article class="panel ${m===s.mode?'selected':''}"><h2>${m}</h2><p>${['PSK · Ескі жабдықпен үйлеседі','SAE · PMF міндетті','PSK және SAE · уақытша көшу'][i]}</p><button data-mode="${m}">${m===s.mode?'✓ Таңдалды':'Қолдану'}</button></article>`).join('');
 all('[data-mode]').forEach(b=>b.onclick=()=>{s.mode=b.dataset.mode;save()});
 $('common').innerHTML=range('limit','Әр сценарийдің шегі, с',1,60)+range('repeats','Қайталау саны',2,30);
 $('params').innerHTML=[range('rank','Таныс үлгінің шартты орны',1,50000)+range('length','Ұзындық',8,63)+range('classes','Таңба топтары',1,4),range('port','Мақсатты TCP порты',1,65535),range('signal','Жалған нүкте сигналы, %',0,100),range('frames','Жалған кадр саны',1,50),range('arp','ARP хабарламалары',1,50)][scenario];
 $('explain').textContent=['1–4 топ — цифр, кіші әріп, бас әріп және арнайы таңба ретімен қосылады. 8–9 цифр таныс үлгі ретінде алынады. Шартты жылдамдық 1 000 болжам/с. Нақты құпиясөз қолданылмайды.','Қонақтан қызметкерлер сегментіне TCP пакеті жіберіледі.','Заңды нүктенің сигналы 50%. Тек нүктені таңдау модельденеді.','PMF орнатылған байланысты ажыратуға бағытталған жалған кадрларды сүзеді. Бір кадр жеткілікті деп алынады.','Екі қонақ бір желіде. Модельде бір жалған хабарлама жеткілікті. VLAN жалғыз өзі клиенттерді оқшауламайды.'][scenario];
 all('[data-case]').forEach((b,i)=>{b.classList.toggle('active',i===scenario);b.onclick=()=>{scenario=i;$('outcome').innerHTML='';settings()}});
 all('[data-key]').forEach(el=>{
  el.oninput=()=>{if(el.type==='range')el.previousElementSibling.value=el.value};
  el.onchange=()=>{s[el.dataset.key]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value;save()};
 });
}
const byId=id=>d.devices.find(v=>v.id===+id);
const ip=v=>'192.168.'+(s.vlan?v.vlan:0)+'.'+(v.id+9);
function map(){
 const box=$('map'),w=box.clientWidth;if(!w)return;
 const half=(w-16)/2,cols=Math.min(4,Math.max(2,Math.floor(half/85)));
 let rows=Math.max(...[10,20].map(n=>Math.ceil(d.devices.filter(v=>v.vlan===n).length/cols)));
 const h=233+rows*84;box.style.height=h+'px';
 points={};zones={};let nodes='',lines='',areas='';
 function node(id,x,y,k,t,c,device=false){
  points[id]=[x,y];const tag=device?'button':'div';
  nodes+=`<${tag} class="node ${device?'device':''}" data-id="${id}" style="left:${x}px;top:${y+(device?17:10)}px;color:${c};width:${device?half/cols:130}px" title="${esc(t)}">${icon(k)}<b>${esc(t)}</b>${device?'<div class="ip">'+ip(byId(id))+'</div>':''}</${tag}>`;
 }
 function wire(a,b,c){
  let [x,y]=points[a],[u,v]=points[b],mid=y+(v-y)*(y===169 ? .61 : .46);
  let path=y===v?'M'+x+' '+y+'H'+u:`M${x} ${y}V${mid}H${u}V${v}`;
  lines+=`<path d="${path}" fill="none" stroke="${c}" opacity=".55" stroke-width="1.5"/><circle r="2.6" fill="${c}"><animateMotion dur="3.8s" path="${path}" repeatCount="indefinite"/></circle>`;
 }
 node('net',w*.17,32,'net','Интернет',cyan);node('fw',w*.5,32,'shield','Желіаралық экран',cyan);node('sw',w*.83,32,'sw','Коммутатор',cyan);
 wire('net','fw',cyan);wire('fw','sw',cyan);
 for(let n of [10,20]){
  let left=n===10?0:half+16,c=!s.vlan?amber:n===10?cyan:green;
  areas+=`<div class="zone" style="top:99px;left:${left}px;width:${half}px;height:${h-100}px;color:${c}">${s.vlan?'VLAN '+n:'Ортақ'} · ${n===10?'Қызметкерлер':'Қонақтар'}<small>192.168.${s.vlan?n:0}.0/24</small></div>`;
  node('ap'+n,left+half/2,169,'ap','AP–'+n,c);wire('sw','ap'+n,c);
  const group=d.devices.filter(v=>v.vlan===n);
  zones[n]={left,half,rows,cols};
  let occupied=new Set();
  for(let v of group){
   let slot=Array.from({length:cols*rows},(_,i)=>i).filter(i=>!occupied.has(i)).sort((a,b)=>distance(a)-distance(b))[0];
   function distance(i){return Math.abs((i%cols+.5)/cols-v.x)+Math.abs((Math.floor(i/cols)+.5)/rows-v.y)}
   occupied.add(slot);
   node(v.id,left+half*(slot%cols+.5)/cols,250+Math.floor(slot/cols)*84,v.kind,v.name,c,true);wire('ap'+n,v.id,c);
  }
 }
 box.innerHTML=areas+'<svg>'+lines+'</svg>'+nodes;
 all('.device').forEach(el=>{
  const v=byId(el.dataset.id);
  el.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')edit(v)};
  el.onpointerdown=e=>{
   const rect=box.getBoundingClientRect();el.setPointerCapture(e.pointerId);el.style.zIndex=4;
   let moved=false;
   el.onpointermove=p=>{
    if(Math.hypot(p.clientX-e.clientX,p.clientY-e.clientY)>5)moved=true;
    if(moved){el.style.left=p.clientX-rect.left+'px';el.style.top=p.clientY-rect.top+'px'}
   };
   el.onpointercancel=map;
   el.onpointerup=p=>{
    el.onpointermove=null;if(!moved){edit(v);return}
    const x=p.clientX-rect.left,y=p.clientY-rect.top,n=x<w/2?10:20,z=zones[n];
    if(y<99||y>h||x<0||x>w){map();return}
    const target=Object.entries(points).find(([id,[u,t]])=>+id!==v.id&&byId(id)?.vlan===n&&Math.abs(x-u)<half/cols/2&&Math.abs(y-t-17)<42);
    if(target&&v.vlan===n){let other=byId(target[0]);other.x=v.x;other.y=v.y}
    v.vlan=n;v.x=Math.max(0,Math.min(1,(x-z.left)/half));v.y=Math.max(0,Math.min(1,(y-223)/(84*rows)));save();
   };
  };
 });
}
function edit(v){
 editing=v;$('name').value=v?.name||'';$('kind').value=v?.kind||'phone';$('group').value=v?.vlan||20;$('editor').showModal();
}
$('add').onclick=()=>d.devices.length<30?edit(null):toast('Ең көбі 30 құрылғы');
$('cancel').onclick=()=>$('editor').close();
$('device').onsubmit=e=>{
 e.preventDefault();if(!$('name').value.trim())return;
 let v=editing||{id:Math.max(...d.devices.map(t=>t.id))+1,x:.5,y:1};
 Object.assign(v,{name:$('name').value.trim(),kind:$('kind').value,vlan:+$('group').value});
 if(!editing)d.devices.push(v);$('editor').close();save();
};
function trace(ids,ok){
 const svg=document.querySelector('#map>svg'),coords=ids.map(id=>points[id]).filter(Boolean);
 if(!svg||coords.length<2)return;
 let path='M'+coords[0].join(' ');
 for(let i=1;i<coords.length;i++){
  const [x,y]=coords[i-1],[u,v]=coords[i];
  path+='V'+(y<v?y+(y===169 ? .61 : .46)*(v-y):v+(v===169 ? .61 : .46)*(y-v))+'H'+u+'V'+v;
 }
 const c=ok?green:red;
 svg.insertAdjacentHTML('beforeend',`<path d="${path}" stroke="${c}" stroke-width="3" fill="none"/><circle fill="white" r="5"><animateMotion begin="indefinite" dur="1.9s" repeatCount="3" path="${path}"/></circle>`);
 svg.lastElementChild.firstElementChild.beginElement();
}
function acl(){
 for(let id of ['src','dst']){
  let old=$(id).value||(id==='src'?5:'net');
  $(id).innerHTML=(id==='dst'?option('net','Интернет',old):'')+d.devices.map(v=>option(v.id,v.name+' · '+ip(v),old)).join('');
 }
 const options=[{'*':'Барлығы',10:'10',20:'20'},{'*':'Барлығы',10:'10',20:'20',net:'Интернет'},{'*':'Барлығы',TCP:'TCP',UDP:'UDP'},null,{allow:'Рұқсат',deny:'Тыйым'}];
 $('rules').innerHTML=d.rules.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+r.map((v,j)=>'<td>'+(j===3?'<input type="number" min="0" max="65535" required value="'+v+'">':'<select>'+Object.entries(options[j]).map(([k,t])=>option(k,t,v)).join('')+'</select>')+'</td>').join('')+'<td><button title="Жоғары">↑</button> <button title="Төмен">↓</button> <button title="Жою" class="red">×</button></td></tr>').join('');
 all('#rules tr').forEach((tr,i)=>{
  [...tr.querySelectorAll('select,input')].forEach((el,j)=>el.onchange=()=>{
   if(!el.reportValidity())return;d.rules[i][j]=j===3?+el.value:el.value;save()
  });
  tr.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>{
   let k=i+(j===0?-1:1);
   if(j===2)d.rules.splice(i,1);
   else if(d.rules[k])[d.rules[k],d.rules[i]]=[d.rules[i],d.rules[k]];
   else return;save();
  });
 });
}
$('newRule').onclick=()=>{d.rules.push(['*','*','TCP',443,'deny']);save()};
$('preset').onchange=e=>{
 let n=e.target.selectedIndex;if(!n)return;
 let src=d.devices.find(v=>v.vlan===(n===4?10:20)),dst=[0,'net',2,3,'net'][n];
 if(!src||src.id===dst){toast('Топтағы құрылғыларды тексеріңіз');return}
 $('src').value=src.id;$('dst').value=dst;$('proto').value='TCP';$('port').value=443;
};
function path(a,b,ok){
 const x=byId(a)?.vlan||20,y=byId(b)?.vlan||10;
 const ids=[a,'ap'+x];
 if(b==='net'||(s.vlan&&x!==y))ids.push('sw','fw');
 else if(ok&&x!==y)ids.push('sw');
 if(ok&&b==='net')ids.push('net');
 else if(ok){if(x!==y)ids.push(...(s.vlan?['sw']:[]),'ap'+y);ids.push(b)}
 return ids;
}
$('packet').onsubmit=async e=>{
 e.preventDefault();const a=+$('src').value,b=+$('dst').value||'net';
 if(a===b)return toast('Екі бөлек құрылғыны таңдаңыз');
 if(!await api('packet',{packet:[a,b,$('proto').value,+$('port').value]}))return;
 const {ok,msg}=state.result;
 $('verdict').innerHTML='<b class="'+(ok?'green':'red')+'">'+(ok?'Рұқсат берілді':'Бұғатталды')+'</b> · '+esc(msg);
 trace(path(a,b,ok),ok);$('network').scrollIntoView({block:'nearest'});
};
const verdict=r=>r.success?'<b class="red">Сәтті</b>':'<b class="green">Бұғатталды</b>';
async function run(n){
 if(!await api('run',{scenario:n}))return;
 const group=state.runs.filter(r=>r.batch===state.runs[0].batch).reverse();
 $('outcome').innerHTML='<div class="result">'+group.map(r=>`<p>${r.name} · ${r.phase} · ${verdict(r)} · ${r.reason} · ${r.mean} мкс</p>`).join('')+'</div>';
 const guests=d.devices.filter(v=>v.vlan===20),a=guests[0]?.id,b=d.devices.find(v=>v.vlan===10)?.id;
 const r=group[scenario*2+1]||group[1];
 if(scenario===2){
  const x=points.ap20[0]+zones[20].half*.32;
  points.fake=[x,169];
  $('map').insertAdjacentHTML('beforeend','<div class="node red" style="top:179px;left:'+x+'px">'+icon('ap')+'Жалған AP</div>');
 }
 const paths=[['ap20',a,'ap20'],path(a,b,r.success),[a,'fake'],['ap20',a],[a,'ap20',...(r.success?[guests[1]?.id]:[])]];
 trace(paths[scenario],!r.success);
 $('network').scrollIntoView({block:'nearest'});
}
$('run').onclick=()=>run(scenario);$('all').onclick=()=>run(-1);
const graph=(el,type,labels,datasets)=>new Chart($(el),{type,data:{labels,datasets},options:{
 maintainAspectRatio:false,animation:false,plugins:{legend:{position:'bottom',labels:{usePointStyle:true,boxHeight:7}}},
 scales:{x:{grid:{display:false}},y:{beginAtZero:true,suggestedMax:type==='bar'?1:3,ticks:{precision:0}}}}});
Chart.defaults.color='#a2b8ce';Chart.defaults.borderColor='#213043';
const series=(label,data,c)=>({label,data,backgroundColor:c,borderColor:c,borderWidth:2,tension:.32,pointRadius:2,borderRadius:4});
let heartbeat=[];
function live(){
 if(tab!==0||!state)return;
 const events=[...heartbeat,...state.events].sort((a,b)=>Date.parse(b.t)-Date.parse(a.t));
 $('events').innerHTML=events.slice(0,32).map(e=>`<div class="event"><time>${e.t.slice(11,19)}</time><span class="${({block:'cyan',incident:'red',ok:'green'})[e.kind]||''}">${esc(e.msg)}</span></div>`).join('');
 const slots=Array.from({length:12},(_,i)=>Math.floor(Date.now()/10000)-11+i);
 const count=kind=>slots.map(k=>events.filter(e=>Math.floor(Date.parse(e.t)/10000)===k&&(kind?kind===e.kind:true)).length);
 chart?.destroy();chart=graph('timeline','line',slots.map(k=>new Date(k*10000).toTimeString().slice(3,8)),[series('Барлығы',count(),cyan),series('Бұғатталды',count('block'),green),series('Инцидент',count('incident'),red)]);
}
function reports(){
 let rows=state.runs,group=rows.filter(r=>r.batch===rows[0].batch);
 let now=group.filter(r=>r.phase==='Қазір'),before=group.filter(r=>r.phase==='Бұрын');
 let num=arr=>arr.filter(r=>r.success).length;
 bars?.destroy();bars=graph('compare','bar',now.map(r=>r.name),[series('Бұрын',before.map(r=>+r.success),amber),series('Қазір',now.map(r=>+r.success),cyan)]);
 $('summary').innerHTML='<p>'+(rows.length?`Сәтті шабуылдар саны бұрын ${num(before)}/${now.length}, соңғы сынақта ${num(now)}/${now.length}. Индекс ${before[0].score} → ${now[0].score}.`:'Әзірге сынақ жоқ.')+'</p><p>Ағымдағы баптаулар · '+state.tips.join(' ')+'</p><button id="again">Барлығын сынау</button>';
 $('again').onclick=()=>api('run',{scenario:-1});
 $('hardware').textContent='Ағымдағы жүйе · '+Object.entries(state.machine).map(([k,v])=>k+' '+v).join(' · ');
 $('history').innerHTML=rows.map(r=>`<tr><td>${r.batch}<br>${r.t.slice(0,19)}</td><td>${r.name}</td><td>${r.phase}</td><td>${verdict(r)}</td><td>${r.score}</td><td>${r.samples.length}</td><td>${r.mean}</td><td>${r.reason}<details><summary>Өлшемдер</summary>${esc(Object.values(r.machine).join(' · '))}<br>${r.samples.join(' / ')} мкс</details></td></tr>`).join('');
}
function render(){stats();settings();if(!document.querySelector('.workspace').hidden)map();if(tab===1)acl();if(tab===4)reports();live()}
window.onresize=()=>{if(state)map()};
function tick(){$('clock').textContent=new Date().toLocaleString('kk-KZ')}
tick();setInterval(tick,1000);
setInterval(()=>{
 if(!state||tab!==0)return;
 heartbeat.unshift({kind:'ok',msg:'Модель · '+d.devices[Math.floor(Math.random()*d.devices.length)].name+' · байланыс тұрақты',t:new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,19)});
 heartbeat=heartbeat.slice(0,24);live();
},5000);
go(0);api();
