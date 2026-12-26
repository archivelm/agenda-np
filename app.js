'use strict';
/* Agenda de fuentes – Nueva Presencia. Los datos viven en la hoja de Google; aquí solo se muestran. */
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const norm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const archivo=t=>norm(t).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const ESTADOS=['Vigente','Por verificar','Excargo'];
const IC={wa:'<path d="M4 20l1.3-4A8 8 0 1 1 8.400 19z"/><path d="M9 9c0 3.500 2.500 6 6 6"/>',tel:'<path d="M6 3h4l1.500 5L9 10a12 12 0 0 0 5 5l2-2.500 5 1.500v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>',copia:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>',baja:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'};
const ico=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
let yo=null,V='',TEMAS=[],C=[],P=[],E=[],X=[],sel=0,emSel=0;

let reloj;const avisa=(t,deshacer)=>{const a=$('aviso');a.textContent=t;if(deshacer){const b=document.createElement('button');b.textContent='Deshacer';b.onclick=()=>{a.hidden=true;deshacer()};a.append(b)}
 (document.querySelector('dialog[open]')||document.body).append(a);a.hidden=false;clearTimeout(reloj);reloj=setTimeout(()=>a.hidden=true,deshacer?9000:6000)};

/* ===== Sesión de Google ===== */
let token='';
const datosToken=t=>{try{return JSON.parse(decodeURIComponent(escape(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))))}catch{return{}}};
const vigente=t=>t&&datosToken(t).exp*1000>Date.now()+30000;
try{token=sessionStorage.getItem('np_agenda')||''}catch{}
let pausado=null; // formulario a medias: se guarda mientras vuelve a entrar
let motivo='',sinGoogle=false;
function pideEntrada(msg){
 if(msg)motivo=msg;
 const d=document.querySelector('dialog[open]');if(d){pausado=d;d.close()}
 $('entrada').hidden=false;$('entMsg').textContent=motivo||'Entra con tu cuenta de Google autorizada.';
 if(!window.google?.accounts){$('entMsg').textContent=sinGoogle?'No cargó el ingreso de Google. Revisa tu conexión y recarga la página.':motivo||'Cargando…';return}
 $('gboton').innerHTML='';google.accounts.id.renderButton($('gboton'),{theme:'outline',size:'large',text:'continue_with',locale:'es',width:280});
}
function conGoogle(r){
 motivo=''; token=r.credential;try{sessionStorage.setItem('np_agenda',token)}catch{}
 if(yo&&datosToken(token).email?.toLowerCase()!==yo.correo)return location.reload(); // entró otra persona
 if(yo){$('entrada').hidden=true;if(pausado){pausado.showModal();pausado=null}consulta()}else entra();
}
function iniciaGoogle(){
 if(!window.google?.accounts||iniciaGoogle.ya)return;iniciaGoogle.ya=true;
 google.accounts.id.initialize({client_id:CONFIG.ID_CLIENTE,callback:conGoogle,auto_select:true});
}
async function entra(){
 $('entrada').hidden=false;$('gboton').innerHTML='';$('entMsg').textContent='Abriendo la agenda…';
 try{
  const r=await api('entrar');yo=r.usuario;TZ.MX=r.zonaMx;zona=yo.zona;$('quien').textContent=(yo.nombre||yo.correo)+', hora de '+LUGAR[zona];
  recibe(r.estado);$('entrada').hidden=true;ciclo();
 }catch(e){if(!e.sesion)pideEntrada(e.message)}
}
$('salir').onclick=async()=>{try{sessionStorage.removeItem('np_agenda')}catch{}window.google?.accounts?.id.disableAutoSelect();try{indexedDB.deleteDatabase('np_agenda')}catch{}location.hash='';location.reload()};

/* ===== Conexión con el servidor ===== */
async function api(fn,...args){return pide(fn,args)}
async function pide(fn,args,op){
 if(!vigente(token)){const e=new Error('Tu sesión venció. Entra de nuevo y vuelve a guardar.');e.sesion=true;pideEntrada(yo?e.message:'');throw e}
 let j;try{const r=await fetch(CONFIG.SERVIDOR,{method:'POST',body:JSON.stringify({token,fn,args,op}),signal:AbortSignal.timeout(90000)});j=await r.json()}
 catch{const e=new Error('No hay conexión con la agenda. Revisa tu internet.');e.red=true;throw e}
 if(j.ok)return j.r;
 const e=new Error(j.error||'No se pudo completar.');
 if(j.sesion===false){e.sesion=true;token='';try{sessionStorage.removeItem('np_agenda')}catch{}pideEntrada(j.error)}
 throw e;
}
/** Guarda y devuelve el id, o null si no se pudo. Si falla la señal reintenta una vez el mismo pedido, sin duplicar. */
let ocupado=0;
async function guarda(boton,fn,args,mal){
 const t=boton?.textContent;if(boton){if(boton.disabled)return null;boton.disabled=true;boton.textContent='Guardando…'}ocupado++;
 const op=crypto.randomUUID();
 try{let r;try{r=await pide(fn,args,op)}catch(e){if(!e.red)throw e;await new Promise(z=>setTimeout(z,1500));r=await pide(fn,args,op)}
  recibe(r.estado);return r.id}
 catch(e){(mal||avisa)(e.message);if(!e.red&&!e.sesion)setTimeout(consulta,50);return null}
 finally{ocupado--;if(boton){boton.disabled=false;boton.textContent=t}}
}
function recibe(s){({v:V,temas:TEMAS,C,P,E,X}=s);opciones();ruta();traeMinis()}
/** Pregunta si hubo cambios de la otra persona. Se detiene cuando la página está oculta. */
let consultando=false,tic;
async function consulta(){
 if(consultando||ocupado||!yo||document.hidden)return;consultando=true;
 try{const r=await api('cambios',V);if(!ocupado&&r.estado)recibe(r.estado);$('red').hidden=true}
 catch(e){if(e.red)$('red').hidden=false}finally{consultando=false}
}
function ciclo(){clearInterval(tic);tic=setInterval(consulta,10000)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)consulta()});addEventListener('online',consulta);

/* ===== Fotos: miniaturas guardadas en este equipo; vista y original se piden cuando hacen falta ===== */
const MINI={},VISTA={};
const bd=new Promise(r=>{try{const q=indexedDB.open('np_agenda',1);q.onupgradeneeded=()=>q.result.createObjectStore('minis');q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}});
const almacen=async(modo,f)=>{const b=await bd;if(!b)return null;return new Promise(r=>{try{const q=f(b.transaction('minis',modo).objectStore('minis'));q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}})};
let trayendo=false;
async function traeMinis(){
 if(trayendo)return;trayendo=true;let nuevas=false;
 try{
  const usa=new Set(C.map(c=>c.foto).filter(Boolean));let f=[...usa].filter(x=>!MINI[x]);if(!f.length)return;
  for(const k of f){const d=await almacen('readonly',s=>s.get(k));if(d){MINI[k]=d;nuevas=true}}
  f=f.filter(x=>!MINI[x]);
  while(f.length){const l=f.splice(0,40),r=await api('minis',l);for(const k in r.minis){MINI[k]=r.minis[k];nuevas=true;almacen('readwrite',s=>s.put(MINI[k],k))}}
  for(const k of await almacen('readonly',s=>s.getAllKeys())||[])if(!usa.has(k))almacen('readwrite',s=>s.delete(k));
 }catch{}finally{trayendo=false;if(nuevas)ruta()}
}
const vista=c=>VISTA[c.foto]??=api('foto',c.id,false).then(r=>`data:${r.mime};base64,${r.datos}`).catch(()=>{delete VISTA[c.foto];return null});

/* ===== Contactos ===== */
const ini=n=>n.replace(/^(Dra?|Lic|Ing)\.\s*/i,'').split(/\s+/).slice(0,2).map(p=>p[0]||'').join('').toUpperCase();
const foto=c=>`<div class="foto">${MINI[c.foto]?`<img src="${esc(MINI[c.foto])}" alt="">`:esc(ini(c.nombre||'?'))}</div>`;
const etq=c=>(c.estado!=='Vigente'?`<span class="et ${c.estado==='Por verificar'?'ver':''}">${esc(c.estado)}</span> `:'')+(c.citar?'<span class="et res">Reservada</span>':'');
const num=v=>{v=String(v||'').trim();const d=v.replace(/\D/g,'').replace(/^00/,'');return !d?'':v.startsWith('+')||v.startsWith('00')||d.length>8?d:'591'+d};
const ver=v=>{const n=num(v);return !n?'':n.startsWith('591')?'+591 '+n.slice(3):'+'+n};
const contacto=id=>C.find(c=>c.id===id);
/** Dibuja sin perder el lugar si es la misma ficha (cuando llega un cambio de la otra persona). */
const pinta=(el,clave,html)=>{const y=el.dataset.k===String(clave)?el.scrollTop:0;el.innerHTML=html;el.dataset.k=clave;el.scrollTop=y};

function opciones(){
 const t=$('ftema').value,e=$('festado').value;
 $('ftema').innerHTML='<option value="">Tema: todos</option>'+TEMAS.map(x=>`<option>${esc(x)}</option>`).join('');$('ftema').value=t;
 if(!$('festado').options.length)$('festado').innerHTML='<option value="">Estado: todos</option>'+ESTADOS.map(x=>`<option>${x}</option>`).join('')+'<option value="res">Reservadas</option>';$('festado').value=e;
}
function lista(){
 const q=norm($('q').value).split(/\s+/).filter(Boolean),t=$('ftema').value,e=$('festado').value;
 const r=C.filter(c=>{const h=norm([c.nombre,c.cargo,c.inst,c.ciudad,c.cel,c.temas.join(' '),c.notas,c.antes.map(a=>a.t).join(' ')].join(' '));return q.every(p=>h.includes(p))&&(!t||c.temas.includes(t))&&(!e||(e==='res'?c.citar:c.estado===e))}).sort((a,b)=>norm(a.nombre).localeCompare(norm(b.nombre)));
 $('cuenta').innerHTML=`<span>${r.length} ${r.length===1?'contacto':'contactos'}</span>`+(q.length||t||e?'<button id="limpia">Quitar filtros</button>':'');
 if($('limpia'))$('limpia').onclick=()=>{$('q').value=$('ftema').value=$('festado').value='';lista()};
 pinta($('lista'),'l',r.map(c=>`<li><a href="#c-${c.id}" aria-current="${c.id===sel}">${foto(c)}<div><b>${esc(c.nombre)}</b><span>${esc([c.cargo,c.inst].filter(Boolean).join(', '))}</span>${etq(c)}</div></a></li>`).join('')||`<li class="vacio">${C.length?'Ningún contacto coincide con la búsqueda.':'Todavía no hay contactos. Agrega el primero con el botón rojo.'}</li>`);
}
const fila=(k,v)=>v?`<div><dt>${k}</dt><dd>${v}</dd></div>`:'';
function ficha(){
 const c=contacto(sel);
 if(!c)return pinta($('ficha'),0,'<p class="vacio">Elige un contacto de la lista.</p>');
 const prox=X.filter(x=>x.inv.includes(c.id)&&fin(x)>Date.now()).sort((a,b)=>a.ini-b.ini);
 pinta($('ficha'),c.id,`<div class="cab"><button class="volver" data-a="volver">Volver a la lista</button>${foto(c)}<div><h2>${esc(c.nombre)}</h2><p>${esc(c.cargo)}${c.cargo&&c.inst?'<br>':''}${esc(c.inst)}</p>${etq(c)}</div>
 <div class="acc ancho">${c.cel?`<button class="wa" data-a="wa">${ico('wa')}WhatsApp</button><a class="bt" href="tel:+${num(c.cel)}">${ico('tel')}Llamar</a><button data-a="copia">${ico('copia')}Copiar número</button>`:''}${c.foto?`<button data-a="baja">${ico('baja')}Descargar foto</button>`:''}</div></div>
 <div class="cuerpo">${c.citar?'<p class="ancho alerta">Fuente reservada: no publicar su nombre ni datos que la identifiquen.</p>':''}
 <section><h3>Contacto</h3><dl>${fila('Celular',esc(ver(c.cel)))}${fila('Correo',esc(c.correo))}${fila('Ciudad',esc(c.ciudad))}${fila('Mejor horario',esc(c.hora))}${fila('Último contacto',esc(c.ult)||'Sin anotar')}</dl></section>
 <section><h3>Para la nota</h3><dl>${fila('Temas',c.temas.length?`<div class="temas">${c.temas.map(t=>`<span class="et">${esc(t)}</span>`).join('')}</div>`:'')}${fila('Estado',esc(c.estado))}${fila('Citar',c.citar?'Sin nombre':'Con nombre y cargo')}${c.foto?fila('Publicar foto',esc(c.uso))+fila('Crédito foto',esc(c.credito)||'Sin anotar'):''}</dl></section>
 ${prox.length?`<section class="ancho"><h3>Próximas entrevistas</h3><dl>${prox.map(x=>fila(esc(diaLargo(x.ini,zona)),`<a href="#e-${x.em}">${hora(x.ini,zona)}, ${esc(x.tema)}</a>`)).join('')}</dl></section>`:''}
 ${c.antes.length?`<section class="ancho"><h3>Cargos anteriores</h3><dl>${c.antes.map(a=>fila('Hasta '+esc(a.a),esc(a.t))).join('')}</dl></section>`:''}
 ${c.notas?`<section class="ancho"><h3>Notas internas</h3><p class="notas">${esc(c.notas)}</p></section>`:''}
 <div class="pie ancho"><button data-a="invita">Invitar a un programa</button><button data-a="edita">Editar</button><button data-a="hoy">Anotar contacto de hoy</button><button data-a="borra">Eliminar</button></div></div>`);
 if(c.foto){const el=$('ficha').querySelector('.cab .foto');vista(c).then(s=>{if(s&&el.isConnected)el.innerHTML=`<img src="${esc(s)}" alt="">`})}
}
function ruta(){
 const m=/^#([ce])-(\d+)$/.exec(location.hash),ag=location.hash==='#agenda'||!!m&&m[1]==='e';
 if(m){if(ag)emSel=+m[2];else sel=+m[2]}
 document.body.classList.toggle('abierta',!!m&&(ag?E.some(e=>e.id===emSel):!!contacto(sel)));
 $('mCo').hidden=ag;$('mAg').hidden=!ag;
 for(const [i,si] of[['nCo',!ag],['nAg',ag]])si?$(i).setAttribute('aria-current','page'):$(i).removeAttribute('aria-current');
 $('nuevoT').textContent=ag?'Nueva emisión':'Nuevo contacto';$('nuevo').setAttribute('aria-label',$('nuevoT').textContent);
 if(ag)refresca();else{lista();ficha()}
}
const deshaz=(tipo,id,donde)=>async()=>{if(await guarda(null,'restaurar',[tipo,id])){if(donde)location.hash=donde;avisa('Recuperado.')}};
$('ficha').onclick=async ev=>{
 const b=ev.target.closest('[data-a]');if(!b)return;const c=contacto(sel),a=b.dataset.a;if(a==='volver')return location.hash='lista';if(!c)return;
 if(a==='edita')abre(c);
 if(a==='hoy'){if(await guarda(b,'guardarContacto',[{...c,ult:new Intl.DateTimeFormat('es-BO',{timeZone:TZ[zona],day:'2-digit',month:'2-digit',year:'numeric'}).format(Date.now())},null]))avisa('Contacto de hoy anotado.')}
 if(a==='copia'){try{await navigator.clipboard.writeText(ver(c.cel));avisa('Número copiado.')}catch{avisa('No se pudo copiar. El número es '+ver(c.cel))}}
 if(a==='baja'){b.disabled=true;avisa('Descargando la foto original…');try{const r=await api('foto',c.id,true);baja(await(await fetch(`data:${r.mime};base64,${r.datos}`)).blob(),archivo(c.nombre)+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[r.mime]||'jpg'));avisa('Foto descargada.')}catch(e){avisa(e.message)}b.disabled=false}
 if(a==='wa'){const h=+partes(Date.now(),'BO').hour,s=h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches';abreWa(c,`${s}. Le escribe ${yo.nombre||'el equipo'}, de Nueva Presencia. Quisiera hacerle una consulta para una nota.`)}
 if(a==='invita')abreEnt(null,E.filter(e=>e.fin>Date.now()).sort((x,y)=>x.ini-y.ini)[0],0,[c.id]);
 if(a==='borra'){const n=X.filter(x=>x.inv.includes(c.id)&&fin(x)>Date.now()).length;$('bTxt').textContent='Se quitará la ficha de '+c.nombre+' con su foto y sus notas.'+(n?` Está en ${n} ${n===1?'entrevista próxima':'entrevistas próximas'}.`:'');$('dBorrar').showModal()}
};
function abreWa(c,txt){
 $('waPara').textContent='Para '+c.nombre+', '+ver(c.cel);$('waTxt').value=txt;$('waNota').textContent='Puedes cambiar el texto antes de abrir el chat. Nada se envía hasta que lo mandes en WhatsApp.';
 const enlaza=()=>$('waIr').href='https://wa.me/'+num(c.cel)+'?text='+encodeURIComponent($('waTxt').value);enlaza();$('waTxt').oninput=enlaza;$('dWa').showModal();
}
$('waIr').onclick=()=>$('dWa').close();
$('bSi').onclick=async()=>{const id=sel;if(await guarda($('bSi'),'eliminar',['Contactos',id])){$('dBorrar').close();location.hash='lista';sel=0;ruta();avisa('Contacto eliminado.',deshaz('Contactos',id,'c-'+id))}else $('dBorrar').close()};
for(const b of document.querySelectorAll('[data-cerrar]'))b.onclick=()=>b.closest('dialog').close();

const CAMPOS=['nombre','cargo','inst','cel','correo','ciudad','hora','estado','citar','credito','uso','notas'];
let edita=null,fotoNueva=null; // null: sin cambios; 'quitar'; o {mime,original,vista,mini}
const pintaFoto=()=>{const s=fotoNueva==='quitar'?'':fotoNueva?fotoNueva.mini:edita&&MINI[edita.foto];$('fFoto').innerHTML=s?`<img src="${esc(s)}" alt="">`:esc(ini($('nombre').value||'?'));$('fQuitar').hidden=!(fotoNueva&&fotoNueva!=='quitar'||edita?.foto&&!fotoNueva)};
function abre(c){
 edita=c||null;fotoNueva=null;const v=c||{estado:'Vigente',uso:'Falta confirmar',temas:[]};
 $('fTit').textContent=c?'Editar contacto':'Nuevo contacto';for(const k of CAMPOS)$(k).value=v[k]||'';
 $('fTemas').innerHTML=TEMAS.map((t,i)=>`<label><input type="checkbox" id="t${i}" value="${esc(t)}" ${v.temas.includes(t)?'checked':''}>${esc(t)}</label>`).join('');
 $('fErr').hidden=true;$('fArch').value='';pintaFoto();repe();$('dForm').showModal();
}
function repe(){
 const n=num($('cel').value),m=norm($('nombre').value).trim(),d=C.find(c=>c.id!==edita?.id&&((n&&num(c.cel)===n)||(m&&norm(c.nombre)===m)));
 $('dup').hidden=!d;if(d)$('dup').textContent='Posible repetido: ya existe '+d.nombre+(d.cel?' ('+ver(d.cel)+')':'')+'.';
}
$('cel').oninput=repe;$('nombre').oninput=()=>{repe();pintaFoto()};
const b64=b=>new Promise((r,x)=>{const f=new FileReader();f.onload=()=>r(f.result);f.onerror=x;f.readAsDataURL(b)});
/** Reduce la foto. Con "cuadro" la recorta al cuadrado, dejando la parte de arriba (la cara). */
function reduce(im,max,cal,cuadro){
 const c=document.createElement('canvas'),g=c.getContext('2d');let w=im.naturalWidth,h=im.naturalHeight;const l=Math.min(w,h),e=Math.min(1,max/(cuadro?l:Math.max(w,h)));
 if(cuadro){c.width=c.height=Math.max(1,Math.round(l*e));g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,(w-l)/2,(h-l)*.25,l,l,0,0,c.width,c.height)}
 else{c.width=Math.max(1,Math.round(w*e));c.height=Math.max(1,Math.round(h*e));g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height)}
 return c.toDataURL('image/jpeg',cal)}
let leyendo=0;
$('fArch').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;if(f.size>18e6)return avisa('La foto pesa más de 18 MB. Usa una más liviana.');
 const n=++leyendo;
 try{
  const im=new Image();im.src=URL.createObjectURL(f);await im.decode();
  let mime=f.type,orig;if(['image/jpeg','image/png','image/webp'].includes(mime))orig=(await b64(f)).split(',')[1];else{orig=reduce(im,6000,.95).split(',')[1];mime='image/jpeg'}
  let mini=reduce(im,240,.8,true);if(mini.length>44000)mini=reduce(im,180,.7,true);
  if(n===leyendo){fotoNueva={mime,original:orig,vista:reduce(im,1400,.86).split(',')[1],mini};pintaFoto()}
  URL.revokeObjectURL(im.src);
 }catch{avisa('Ese archivo no se puede abrir como foto. Usa JPG o PNG.')}
};
$('fQuitar').onclick=()=>{leyendo++;fotoNueva=edita?.foto?'quitar':null;$('fArch').value='';pintaFoto()};
$('form').onsubmit=async e=>{
 e.preventDefault();const mal=t=>{$('fErr').textContent=t;$('fErr').hidden=false;$('fErr').scrollIntoView({block:'nearest'})};$('fErr').hidden=true;
 if(!$('nombre').value.trim()){$('nombre').focus();return mal('Escribe el nombre para guardar.')}
 const n={id:edita?.id||0,rev:edita?.rev||0,antes:edita?.antes||[],ult:edita?.ult||''};for(const k of CAMPOS)n[k]=$(k).value.trim();n.temas=[...$('fTemas').querySelectorAll(':checked')].map(x=>x.value);
 if(edita){const de=[edita.cargo,edita.inst].filter(Boolean).join(', '),a=[n.cargo,n.inst].filter(Boolean).join(', ');if(de&&de!==a)n.antes=[{t:de,a:String(new Date().getFullYear())},...n.antes]}
 const id=await guarda(e.submitter||$('fGuarda'),'guardarContacto',[n,fotoNueva],mal);
 if(id){sel=id;$('dForm').close();if(location.hash==='#c-'+id)ruta();else location.hash='c-'+id;avisa('Contacto guardado.')}
};
$('nuevo').onclick=()=>$('mAg').hidden?abre():abreEm();
$('q').oninput=$('ftema').onchange=$('festado').onchange=lista;

/* ===== Horas: todo se guarda como un instante único (UTC) y se muestra en la hora de cada quien ===== */
const TZ={BO:'America/La_Paz',MX:'America/Mexico_City'},LUGAR={BO:'Bolivia',MX:'México'},MIN=60000;let zona='BO';
const partes=(ms,z)=>Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:TZ[z],hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(ms).map(p=>[p.type,p.value]));
const hora=(ms,z)=>{const p=partes(ms,z);return p.hour+':'+p.minute};
const dia=(ms,z)=>{const p=partes(ms,z);return p.year+'-'+p.month+'-'+p.day};
const diaLargo=(ms,z)=>new Intl.DateTimeFormat('es',{timeZone:TZ[z],weekday:'long',day:'numeric',month:'long'}).format(ms).replace(',','');
const diaCorto=(ms,z)=>new Intl.DateTimeFormat('es',{timeZone:TZ[z],weekday:'short'}).format(ms).replace('.','');
const instante=(f,h,z)=>{const [a,m,d]=f.split('-').map(Number),[H,M]=h.split(':').map(Number),t=Date.UTC(a,m-1,d,H,M);let u=t;for(let i=0;i<2;i++){const p=partes(u,z);u+=t-Date.UTC(+p.year,p.month-1,+p.day,+p.hour,+p.minute)}return u};
const otra=z=>z==='BO'?'MX':'BO';
const cruza=(a,b,c,d)=>a<d&&c<b;
const sabado=()=>{let u=Date.now();while(new Date(dia(u,zona)+'T12:00Z').getUTCDay()!==6)u+=1440*MIN;return dia(u,zona)};
const quien=id=>contacto(id)||{id:0,nombre:'Contacto eliminado',cargo:'',inst:'',temas:[],foto:''};
const prog=e=>P.find(p=>p.id===e.prog)||{nombre:'Programa eliminado',tipo:'',con:'',don:''},delDia=e=>X.filter(x=>x.em===e.id).sort((a,b)=>a.ini-b.ini),fin=x=>x.ini+x.dur*MIN;
const dos=(ms,z)=>{const o=otra(z);return `${hora(ms,z)} (${LUGAR[z]}) / ${hora(ms,o)} (${LUGAR[o]}${dia(ms,o)!==dia(ms,z)?', '+diaCorto(ms,o):''})`};
const horaOtra=ms=>{const o=otra(zona);return hora(ms,o)+' '+LUGAR[o]+(dia(ms,o)!==dia(ms,zona)?' ('+diaCorto(ms,o)+')':'')};

function listaEm(){
 const h=Date.now(),v=E.filter(e=>e.fin>h).sort((a,b)=>a.ini-b.ini),p=E.filter(e=>e.fin<=h).sort((a,b)=>b.ini-a.ini);
 const li=e=>{const p=prog(e),n=delDia(e).length;return `<li><a href="#e-${e.id}" aria-current="${e.id===emSel}"><div class="hora">${hora(e.ini,zona)}<small>${LUGAR[zona]}</small></div><div><b>${esc(p.nombre)}</b><span>${esc(diaLargo(e.ini,zona))}</span><span>${esc(p.tipo)}, ${n} ${n===1?'entrevista':'entrevistas'}</span></div></a></li>`};
 pinta($('lEm'),'l',(v.map(li).join('')||'<li class="vacio">No hay emisiones próximas. Crea una con el botón rojo.</li>')+(p.length?'<li class="sep">Anteriores</li>'+p.map(li).join(''):''));
}
function pantallaEm(){
 const e=E.find(x=>x.id===emSel);if(!e)return pinta($('fEm'),0,'<p class="vacio">Elige o crea una emisión.</p>');
 const p=prog(e),o=otra(zona),l=delDia(e);let t=e.ini,h='';
 const libre=(a,b)=>`<li class="libre"><time>${hora(a,zona)}<small>${horaOtra(a)}</small></time><div class="bloque"><span>Libre: ${Math.round((b-a)/MIN)} min</span><button data-b="en" data-t="${a}">Agregar aquí</button></div></li>`;
 for(const x of l){
  if(x.ini>t)h+=libre(t,x.ini);t=Math.max(t,fin(x));
  h+=`<li><time>${hora(x.ini,zona)}<small>${horaOtra(x.ini)}</small></time><div class="bloque" style="min-height:${Math.min(240,x.dur*4)}px"><div><h3>${esc(x.tema)}</h3><p>${x.dur} min, hasta las ${hora(fin(x),zona)}</p></div>
  <div class="inv">${x.inv.map(i=>{const c=quien(i);return `<div>${foto(c)}<div><b>${esc(c.nombre)}</b><span>${esc(c.cargo)}</span></div></div>`}).join('')}</div>
  <div class="bot"><select data-est="${x.id}" class="${x.est==='Confirmado'?'Confirmado':'Invitado'}" aria-label="Estado"><option ${x.est==='Invitado'?'selected':''}>Invitado</option><option ${x.est==='Confirmado'?'selected':''}>Confirmado</option></select>${x.inv.filter(i=>quien(i).cel).map(i=>`<button data-b="wa" data-x="${x.id}" data-c="${i}">${ico('wa')}${x.inv.length>1?'Avisar a '+esc(quien(i).nombre.replace(/^(Dra?|Lic|Ing)\.\s*/i,'').split(' ')[0]):'Avisar'}</button>`).join('')}<button data-b="arte" data-x="${x.id}">Arte</button><button data-b="edx" data-x="${x.id}">Editar</button><button data-b="bx" data-x="${x.id}">Quitar</button></div></div></li>`}
 if(t<e.fin)h+=libre(t,e.fin);
 pinta($('fEm'),e.id,`<div class="cabe"><button class="volver" data-b="volver">Volver a la lista</button><h2>${esc(p.nombre)}</h2><p>${esc([p.tipo,p.con&&'conduce '+p.con,p.don].filter(Boolean).join(', '))}</p>
 <div class="relojes">${[zona,o].map(z=>`<div><b>${hora(e.ini,z)} a ${hora(e.fin,z)}</b><span>${LUGAR[z]}, ${esc(diaLargo(e.ini,z))}</span></div>`).join('')}</div>
 <div class="acc"><button data-b="en">Agregar entrevista</button><button data-b="arte">Crear arte del día</button><button data-b="copia">Copiar agenda</button><button data-b="ed">Editar emisión</button><button data-b="be">Eliminar</button></div></div><ol class="linea">${h}</ol>`);
}
const refresca=()=>{listaEm();pantallaEm()};

$('fEm').onchange=async ev=>{const s=ev.target,x=X.find(y=>y.id===+s.dataset.est);if(x){s.disabled=true;if(!await guarda(null,'guardarEntrevista',[{...x,est:s.value},false]))pantallaEm()}};
$('fEm').onclick=async ev=>{
 const b=ev.target.closest('[data-b]');if(!b)return;const a=b.dataset.b,e=E.find(x=>x.id===emSel),x=X.find(y=>y.id===+b.dataset.x);
 if(a==='volver')return location.hash='agenda';if(!e)return;
 if(a==='en')abreEnt(null,e,+b.dataset.t||0);
 if(a==='edx')abreEnt(x,e);
 if(a==='bx'){if(await guarda(b,'eliminar',['Entrevistas',x.id]))avisa('Entrevista quitada.',deshaz('Entrevistas',x.id))}
 if(a==='ed')abreEm(e);
 if(a==='be'){if(await guarda(b,'eliminar',['Emisiones',e.id])){location.hash='agenda';avisa('Emisión eliminada con sus entrevistas.',deshaz('Emisiones',e.id,'e-'+e.id))}}
 if(a==='arte')abreArte(e,x);
 if(a==='wa'){const c=quien(+b.dataset.c),p=prog(e);abreWa(c,`Hola. Le escribimos de Nueva Presencia para la entrevista en «${p.nombre}» (${p.tipo}).\n\nTema: ${x.tema}\nDía: ${diaLargo(x.ini,'BO')}\nHora: ${dos(x.ini,'BO')}\nDuración: ${x.dur} minutos${p.don?'\nTransmisión: '+p.don:''}\n\n¿Nos confirma su participación?`)}
 if(a==='copia'){const p=prog(e),t=`${p.nombre}\n${diaLargo(e.ini,zona)}, ${dos(e.ini,zona)}\n\n`+delDia(e).map(y=>`${hora(y.ini,zona)} / ${horaOtra(y.ini)}: ${y.tema} (${y.inv.map(i=>quien(i).citar?'fuente reservada':quien(i).nombre).join(', ')})`).join('\n');try{await navigator.clipboard.writeText(t);avisa('Agenda copiada con las dos horas.')}catch{avisa('El navegador no dejó copiar.')}}
};

/* ===== Emisiones ===== */
let emEd=null,enEd=null;
const leeEm=()=>{const f=$('emFecha').value,z=$('emZona').value;if(!f||!$('emIni').value||!$('emFin').value)return null;const i=instante(f,$('emIni').value,z);let n=instante(f,$('emFin').value,z);if(n<=i)n+=1440*MIN;return{ini:i,fin:n}};
function verEm(){const np=$('emProg').value==='nuevo';for(const l of document.querySelectorAll('[data-np]'))l.hidden=!np;const r=leeEm(),z=otra($('emZona').value);$('emEq').textContent=r?`En ${LUGAR[z]}: ${diaLargo(r.ini,z)}, de ${hora(r.ini,z)} a ${hora(r.fin,z)}.`:'';$('emErr').hidden=true}
function abreEm(e){
 emEd=e||null;$('emTit').textContent=e?'Editar emisión':'Nueva emisión';
 $('emProg').innerHTML=P.map(p=>`<option value="${p.id}">${esc(p.nombre)}</option>`).join('')+'<option value="nuevo">Crear un programa nuevo</option>';
 $('emProg').value=e?e.prog:P.length?P[0].id:'nuevo';for(const i of['pNom','pCon','pDon'])$(i).value='';
 $('emZona').value=zona;$('emFecha').value=e?dia(e.ini,zona):sabado();$('emIni').value=e?hora(e.ini,zona):'10:00';$('emFin').value=e?hora(e.fin,zona):'12:00';
 verEm();$('dEm').showModal();
}
$('formEm').oninput=verEm;
$('formEm').onsubmit=async ev=>{
 ev.preventDefault();const mal=t=>{$('emErr').textContent=t;$('emErr').hidden=false};
 const r=leeEm(),np=$('emProg').value==='nuevo';if(!r)return mal('Completa la fecha y las dos horas.');
 if(np&&!$('pNom').value.trim())return mal('Escribe el nombre del programa.');
 const id=await guarda(ev.submitter||$('emGuarda'),'guardarEmision',[{id:emEd?.id||0,rev:emEd?.rev||0,prog:np?0:+$('emProg').value,...r},np?{nombre:$('pNom').value,tipo:$('pTipo').value,con:$('pCon').value,don:$('pDon').value}:null],mal);
 if(id){emSel=id;$('dEm').close();location.hash='e-'+id;refresca();avisa('Emisión guardada.')}
};

/* ===== Entrevistas: aquí se avisa al escribir; el servidor lo vuelve a comprobar al guardar ===== */
const DUR=[5,10,15,20,25,30,40,45,60,90];
const emDe=()=>E.find(e=>e.id===+$('enEm').value);
function hueco(e,dur,no){let t=e.ini;for(const x of delDia(e)){if(x.id===no)continue;if(x.ini-t>=dur*MIN)return t;t=Math.max(t,fin(x))}return t+dur*MIN<=e.fin?t:null}
function leeEnt(){const e=emDe();if(!e||!$('enHora').value)return null;let i=instante(dia(e.ini,zona),$('enHora').value,zona);if(i<e.ini&&i+1440*MIN<e.fin)i+=1440*MIN;return{id:enEd?.id||0,rev:enEd?.rev||0,em:e.id,ini:i,dur:+$('enDur').value,inv:[...$('enInv').querySelectorAll(':checked')].map(c=>+c.value),tema:$('enTema').value.trim(),est:$('enEst').value}}
/** Devuelve {t: mensaje, corre: se arregla corriendo las siguientes, h: hueco libre} o null si no hay choque. */
function choque(r){
 const e=emDe(),f=r.ini+r.dur*MIN;
 if(r.ini<e.ini||f>e.fin)return{t:`Queda fuera de la emisión, que va de ${hora(e.ini,zona)} a ${hora(e.fin,zona)} (${LUGAR[zona]}).`};
 const c=delDia(e).find(x=>x.id!==r.id&&cruza(r.ini,f,x.ini,fin(x)));
 if(c){const h=hueco(e,r.dur,r.id);let t=f;for(const x of delDia(e))if(x.id!==r.id&&x.ini>=r.ini&&x.ini<t)t+=x.dur*MIN;return{t:`Choca con «${c.tema}», de ${hora(c.ini,zona)} a ${hora(fin(c),zona)}.`+(h!==null?` Hay lugar a las ${hora(h,zona)}.`:' No queda un hueco de ese tamaño.'),corre:c.ini>=r.ini&&t<=e.fin,h}}
 for(const x of X)if(x.id!==r.id&&x.em!==r.em&&cruza(r.ini,f,x.ini,fin(x))){const i=x.inv.find(k=>r.inv.includes(k));if(i)return{t:`${quien(i).nombre} ya tiene otra entrevista a esa hora: «${x.tema}».`}}
 return null}
function verEnt(){
 const r=leeEnt(),o=otra(zona);$('enErr').hidden=true;$('enCorre').hidden=true;if(!r){$('enEq').textContent='';return}
 $('enEq').textContent=`De ${hora(r.ini,zona)} a ${hora(r.ini+r.dur*MIN,zona)} en ${LUGAR[zona]}. En ${LUGAR[o]}: de ${hora(r.ini,o)} a ${hora(r.ini+r.dur*MIN,o)}.`;
 const c=choque(r);if(!c)return;$('enErr').textContent=c.t+' ';$('enErr').hidden=false;
 if(c.h!=null){const b=document.createElement('button');b.type='button';b.textContent='Usar las '+hora(c.h,zona);b.onclick=()=>{$('enHora').value=hora(c.h,zona);verEnt()};$('enErr').append(b)}
 $('enCorre').hidden=!c.corre;
}
function abreEnt(x,e,t,pre){
 if(!e)return avisa('Primero crea una emisión en la pestaña Entrevistas.');
 if(!C.length)return avisa('Primero agrega un contacto.');
 enEd=x;$('enTit').textContent=x?'Editar entrevista':'Agregar entrevista';$('enEmL').hidden=!pre;
 $('enEm').innerHTML=E.filter(y=>y.fin>Date.now()||y.id===e.id).sort((a,b)=>a.ini-b.ini).map(y=>`<option value="${y.id}">${esc(prog(y).nombre)}, ${esc(diaLargo(y.ini,zona))}</option>`).join('');$('enEm').value=e.id;
 $('enDur').innerHTML=[...new Set([...DUR,x?x.dur:20])].sort((a,b)=>a-b).map(d=>`<option value="${d}">${d} min</option>`).join('');
 let d=x?x.dur:20;if(!x&&!t)d=[20,15,10,5].find(k=>hueco(e,k)!==null)||20;const h=x?x.ini:t||hueco(e,d)||e.ini;
 if(t){const sig=delDia(e).find(y=>y.ini>=t),lib=((sig?sig.ini:e.fin)-t)/MIN;d=DUR.filter(k=>k<=Math.min(20,lib)).pop()||5}
 $('enDur').value=d;$('enHora').value=hora(h,zona);$('enHoraT').textContent='Empieza (hora de '+LUGAR[zona]+')';
 $('enTema').value=x?x.tema:'';$('enEst').value=x?x.est:'Invitado';$('enQ').value='';
 const el=x?x.inv:pre||[];
 $('enInv').innerHTML=[...C].sort((a,b)=>el.includes(b.id)-el.includes(a.id)||norm(a.nombre).localeCompare(norm(b.nombre))).map(c=>`<label><input type="checkbox" id="inv${c.id}" value="${c.id}" ${el.includes(c.id)?'checked':''}>${foto(c)}<div>${esc(c.nombre)}<span>${esc(c.cargo)}${c.citar?' (reservada: no sale en las artes)':''}</span></div></label>`).join('');
 verEnt();$('dEnt').showModal();
}
$('formEnt').oninput=ev=>{if(ev.target===$('enQ')){const q=norm($('enQ').value);for(const l of $('enInv').children)l.hidden=!norm(l.textContent).includes(q);return}if(ev.target===$('enEm')){const h=hueco(emDe(),+$('enDur').value);$('enHora').value=hora(h??emDe().ini,zona)}verEnt()};
async function guardaEnt(boton,mover){
 const r=leeEnt(),mal=t=>{$('enErr').textContent=t;$('enErr').hidden=false;$('enErr').scrollIntoView({block:'nearest'})};
 if(!r)return mal('Pon la hora de inicio.');if(!r.inv.length)return mal('Elige al menos un invitado.');if(!r.tema)return mal('Escribe el tema de la entrevista.');
 if(!mover&&choque(r)){verEnt();return $('enErr').scrollIntoView({block:'nearest'})}
 if(await guarda(boton,'guardarEntrevista',[r,mover],mal)){emSel=r.em;$('dEnt').close();location.hash='e-'+emSel;refresca();avisa(mover?'Guardada. Las siguientes se corrieron.':'Entrevista guardada.')}
}
$('formEnt').onsubmit=ev=>{ev.preventDefault();guardaEnt(ev.submitter||$('enGuarda'),false)};$('enCorre').onclick=()=>guardaEnt($('enCorre'),true);

/* ===== Artes ===== */
const LOGO=new Image();LOGO.src=document.querySelector('header img').src;
const RC='"Roboto Condensed","Arial Narrow",sans-serif';
const PLAN={panel:'Panel rojo',blanco:'Blanco',cartel:'Cartel'};
let ar={e:null,plan:'panel',pag:0},turno=0;const cacheF={};
const carga=src=>cacheF[src]??=new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src});
/** Parte un texto en líneas y baja la letra hasta que entre. */
function ajusta(g,t,w,lin,max,min,peso=800){
 let z=max,L;for(;;z-=2){g.font=`${peso} ${z}px ${RC}`;L=[];let a='',larga=false;
  for(const p of String(t).split(/\s+/)){if(g.measureText(p).width>w)larga=true;const n=a?a+' '+p:p;if(a&&g.measureText(n).width>w){L.push(a);a=p}else a=n}
  if(a)L.push(a);if((L.length<=lin&&!larga)||z<=min)break}
 if(L.length>lin){L=L.slice(0,lin);let u=L[lin-1];while(u&&g.measureText(u+'…').width>w)u=u.slice(0,-1);L[lin-1]=u.trim()+'…'}
 return{L,z,h:L.length*z*1.1,peso}}
function pon(g,a,x,y,color,al='left'){g.font=`${a.peso} ${a.z}px ${RC}`;g.fillStyle=color;g.textAlign=al;g.textBaseline='alphabetic';a.L.forEach((l,i)=>g.fillText(l,x,y+a.z*.9+i*a.z*1.1));return y+a.h}
function cubre(g,im,x,y,w,h,r,c){
 g.save();g.beginPath();g.roundRect(x,y,w,h,r);g.clip();
 if(im){const e=Math.max(w/im.width,h/im.height),W=im.width*e,H=im.height*e;g.drawImage(im,x+(w-W)/2,y+(h-H)*.25,W,H)}
 else{g.fillStyle='#5c0205';g.fillRect(x,y,w,h);g.fillStyle='#fff';g.font=`700 ${Math.min(w,h)*.38}px ${RC}`;g.textAlign='center';g.textBaseline='middle';g.fillText(ini(c.nombre),x+w/2,y+h/2)}
 g.restore()}
/** Varias fotos en un mismo recuadro (entrevista grupal). */
function fotos(g,it,x,y,w,h,r){const n=it.p.length;if(n===1)return cubre(g,it.im[0],x,y,w,h,r,it.p[0]);
 g.save();g.beginPath();g.roundRect(x,y,w,h,r);g.clip();const k=Math.min(n,4),co=k>2?2:w>=h*.8?2:1,fi=Math.ceil(k/co);
 for(let i=0;i<k;i++){const ult=k%co&&i===k-1,cw=ult?w:w/co;cubre(g,it.im[i],x+(ult?0:(i%co)*w/co),y+Math.floor(i/co)*h/fi,cw-(ult||i%co===co-1?0:4),h/fi-(Math.floor(i/co)===fi-1?0:4),0,it.p[i])}g.restore()}
/** Elige columnas para que las fotos queden lo más grandes posible con n invitados. */
function reparte(n,w,h,esp,mosaico){let m=null;for(let c=1;c<=n;c++){const f=Math.ceil(n/c),cw=(w-esp*(c-1))/c,ch=(h-esp*(f-1))/f;if(cw<230)break;const lado=cw>ch*1.35,pu=mosaico?Math.min(cw,ch)-(c*f-n)*30:lado?Math.min(ch,cw*.42):Math.min(cw,ch-150);if(!m||pu>m.pu)m={c,f,cw,ch,lado,pu}}return m}
const celdas=(n,m,x,y,w,esp)=>Array.from({length:n},(_,i)=>{const f=Math.floor(i/m.c),en=f===m.f-1?n-m.c*(m.f-1):m.c,cw=(w-esp*(en-1))/en;return{x:x+(i%m.c)*(cw+esp),y:y+f*(m.ch+esp),w:cw,h:m.ch}});
const horaArte=(ms,corta)=>{const v=$('arHora').value;if(v!=='2')return corta?hora(ms,v):`${hora(ms,v)} ${LUGAR[v]}`;const d=dia(ms,'MX')!==dia(ms,'BO')?' ('+diaCorto(ms,'MX')+')':'';return corta?`${hora(ms,'BO')} BO / ${hora(ms,'MX')} MX${d}`:`${hora(ms,'BO')} Bolivia / ${hora(ms,'MX')} México${d}`};
const zArte=()=>$('arHora').value==='MX'?'MX':'BO';
const puede=c=>c.foto&&c.uso==='Sí';

async function datosArte(){
 const e=ar.e,v=$('arQue').value,H=+$('arFor').value,x=X.find(y=>y.id===+v),pub=y=>y.inv.map(quien).filter(c=>!c.citar&&c.id);
 let it=x?pub(x).map(c=>({p:[c],h:''})):delDia(e).map(y=>({p:pub(y),h:horaArte(y.ini,true),tema:y.tema})).filter(i=>i.p.length);
 const tope=H===1080?6:H===1350?8:10,pags=Math.max(1,Math.ceil(it.length/tope)),porPag=Math.ceil(it.length/pags)||1;ar.pag=Math.min(ar.pag,pags-1);
 const omit=(x?[x]:delDia(e)).flatMap(y=>y.inv.map(quien)),todos=omit.filter(c=>!c.citar&&c.id);
 it=it.slice(ar.pag*porPag,(ar.pag+1)*porPag);
 for(const i of it)i.im=await Promise.all(i.p.map(c=>puede(c)?vista(c).then(s=>s&&carga(s)):null));
 const ms=x?x.ini:e.ini;
 return{H,it,pags,uno:!!x,prog:prog(e).nombre,don:prog(e).don,tit:x?x.tema:prog(e).nombre,sub:x?prog(e).nombre:prog(e).tipo,dia:diaLargo(ms,zArte()),hora:horaArte(ms),llama:$('arLlama').value.trim(),res:omit.some(c=>c.citar),sinFoto:[...new Set(todos.filter(c=>c.foto&&c.uso!=='Sí').map(c=>c.nombre))]}}
const nombreIt=i=>i.p.length>3?i.p[0].nombre+' y '+(i.p.length-1)+' más':i.p.map(c=>c.nombre).join(i.p.length===2?' y ':', ');
const pieIt=(i,uno)=>uno||i.p.length===1&&!i.tema?i.p[0].cargo+(i.p[0].inst?', '+i.p[0].inst:''):i.tema;

function dibuja(cv,d,plan){
 const W=1080,H=d.H,g=cv.getContext('2d'),n=d.it.length,M=60;cv.width=W;cv.height=H;
 const deg=(y,h)=>{const q=g.createLinearGradient(0,y,0,y+h);q.addColorStop(0,'#220002');q.addColorStop(1,'#8e0307');return q};
 const logo=(x,y,w,placa)=>{const h=w*LOGO.height/LOGO.width;if(placa){g.fillStyle='#fff';g.beginPath();g.roundRect(x,y,w+44,h+32,10);g.fill();x+=22;y+=16}g.drawImage(LOGO,x,y,w,h)};
 const alto=H===1920?90:0; // margen de las historias: arriba y abajo quedan los botones de la red
 const abajo=[d.llama,d.don].filter(Boolean);
 if(plan==='panel'){
  g.fillStyle=deg(0,H);g.fillRect(0,0,W,H);
  const t=ajusta(g,d.tit,W-2*M,2,d.uno?84:96,48),s=ajusta(g,d.sub,W-2*M,1,40,28,600),f=ajusta(g,d.dia[0].toUpperCase()+d.dia.slice(1),W-2*M,1,42,28,600),q=ajusta(g,d.hora,W-2*M,1,60,34,800),l=ajusta(g,abajo.join(' | '),W-2*M,1,38,24,600);
  const ph=75+t.h+s.h+f.h+q.h+l.h+80,fh=H-ph-alto,esp=6,m=reparte(n||1,W,fh,esp,true);
  celdas(n,m,0,0,W,esp).forEach((c,i)=>{const it=d.it[i];
   const pad=20,nm=ajusta(g,nombreIt(it),c.w-2*pad,2,n===1?58:n<5?40:32,20,700),pi=ajusta(g,pieIt(it,d.uno),c.w-2*pad,n<5?2:1,n===1?36:26,18,600),ho=it.h?ajusta(g,it.h,c.w-2*pad,1,34,20,800):{h:0};
   const uf=c.y+c.h>fh-2?46:0,bh=nm.h+pi.h+ho.h+26+uf,y=c.y+c.h-bh;fotos(g,it,c.x,c.y,c.w,c.h-bh,0);g.fillStyle='#8e0307';g.fillRect(c.x,y,c.w,bh);let yy=y+12;if(it.h)yy=pon(g,ho,c.x+pad,yy,'#ffd0d0');yy=pon(g,nm,c.x+pad,yy,'#fff');pon(g,pi,c.x+pad,yy,'#fff')});
  logo((W-270)/2-22,fh-54,270,true);
  let y=fh+75;y=pon(g,s,W/2,y,'#ffd0d0','center')+6;y=pon(g,t,W/2,y,'#fff','center')+12;y=pon(g,f,W/2,y,'#fff','center');y=pon(g,q,W/2,y,'#fff','center')+14;pon(g,l,W/2,y,'#ffd0d0','center');
 }else{
  const cart=plan==='cartel',tx=cart?'#fff':'#1c1212',ac=cart?'#fff':'#c10f14';g.fillStyle=cart?'#c10f14':'#fff';g.fillRect(0,0,W,H);
  let y=50+alto;logo(M,y,cart?230:290,cart);const fe=ajusta(g,d.dia[0].toUpperCase()+d.dia.slice(1),W-2*M-400,2,46,30,700);pon(g,fe,W-M,y+8,tx,'right');y+=135;
  const s=ajusta(g,d.sub,W-2*M,1,40,28,600);y=pon(g,s,M,y,tx)+2;const t=ajusta(g,d.tit,W-2*M,2,104,52);y=pon(g,t,M,y,ac)+10;const q=ajusta(g,d.hora,W-2*M,1,56,34,700);y=pon(g,q,M,y,tx)+28;
  const ph=104,yf=H-ph-alto;g.fillStyle=cart?'#220002':deg(yf,H-yf);g.fillRect(0,yf,W,H-yf);const l=ajusta(g,abajo.join(' | '),W-2*M,1,42,24,700);pon(g,l,W/2,yf+(ph-l.h)/2,'#fff','center');
  const esp=22,h=yf-y-30,w=W-2*M,m=reparte(n||1,w,h,esp);
  celdas(n,m,M,y,w,esp).forEach((c,i)=>{const it=d.it[i];
   if(cart){g.fillStyle='#fff';g.beginPath();g.roundRect(c.x,c.y,c.w,c.h,18);g.fill()}
   const p=cart?16:0,col='#1c1212';
   if(c.w>c.h*1.35){const f=Math.min(c.h-2*p,c.w*(n===1?.5:.42)),fa=Math.min(c.h-2*p,f*1.25);fotos(g,it,c.x+p,c.y+(c.h-fa)/2,f,fa,14);const X0=c.x+p+f+24,tw=c.w-f-p*2-30,z=Math.min(60,c.h*.2);
    const ho=it.h?ajusta(g,it.h,tw,1,z,20):{h:0},nm=ajusta(g,nombreIt(it),tw,2,z*.9,20,700),pi=ajusta(g,pieIt(it,d.uno),tw,2,Math.max(22,z*.6),18,600);
    let yy=c.y+(c.h-ho.h-nm.h-pi.h)/2;if(it.h)yy=pon(g,ho,X0,yy,'#c10f14');yy=pon(g,nm,X0,yy,col);pon(g,pi,X0,yy,'#554848')}
   else{const tw=c.w-2*p-4,ho=it.h?ajusta(g,it.h,tw,1,36,18):{h:0},nm=ajusta(g,nombreIt(it),tw,2,n===1?60:36,20,700),pi=ajusta(g,pieIt(it,d.uno),tw,2,n===1?38:26,18,600),th=ho.h+nm.h+pi.h+14;
    fotos(g,it,c.x+p,c.y+p,c.w-2*p,c.h-2*p-th,14);let yy=c.y+c.h-p-th+12;if(it.h)yy=pon(g,ho,c.x+p+2,yy,'#c10f14');yy=pon(g,nm,c.x+p+2,yy,col);pon(g,pi,c.x+p+2,yy,'#554848')}});
 }
}
async function pintaArte(){
 const yo=++turno;await Promise.all([LOGO.decode().catch(()=>{}),...[600,700,800].map(w=>document.fonts.load(`${w} 40px "Roboto Condensed"`,'aáñ').catch(()=>{}))]);
 const d=await datosArte();if(yo!==turno)return;dibuja($('cv'),d,ar.plan);
 for(const b of $('arPlan').children){b.setAttribute('aria-pressed',b.dataset.p===ar.plan);const q=document.createElement('canvas');dibuja(q,d,b.dataset.p);const c=b.querySelector('canvas');c.width=216;c.height=d.H/5;c.getContext('2d').drawImage(q,0,0,216,d.H/5)}
 $('arPag').innerHTML=d.pags>1?`<button type="button" data-p="-1" ${ar.pag?'':'disabled'}>Anterior</button><span>Imagen ${ar.pag+1} de ${d.pags}</span><button type="button" data-p="1" ${ar.pag<d.pags-1?'':'disabled'}>Siguiente</button>`:'';
 $('arNota').textContent=[d.res?'Las fuentes reservadas no aparecen en el arte.':'',d.sinFoto.length?'Sale con iniciales, porque su foto no está autorizada para publicarse: '+d.sinFoto.join(', ')+'.':''].filter(Boolean).join(' ');
 $('arBaja').disabled=!d.it.length;if(!d.it.length)$('arNota').textContent='No hay invitados que se puedan mostrar en este arte.';
}
$('arPlan').innerHTML=Object.entries(PLAN).map(([k,v])=>`<button type="button" data-p="${k}"><canvas></canvas><span>${v}</span></button>`).join('');
$('arPlan').onclick=e=>{const b=e.target.closest('[data-p]');if(b){ar.plan=b.dataset.p;pintaArte()}};
$('arPag').onclick=e=>{const b=e.target.closest('[data-p]');if(b){ar.pag+=+b.dataset.p;pintaArte()}};
$('arQue').onchange=$('arFor').onchange=$('arHora').onchange=()=>{ar.pag=0;pintaArte()};$('arLlama').oninput=pintaArte;
function abreArte(e,x){
 if(!delDia(e).length)return avisa('Agrega una entrevista antes de crear el arte.');
 ar.e=e;ar.pag=0;$('arQue').innerHTML='<option value="0">Toda la agenda del día</option>'+delDia(e).map(y=>`<option value="${y.id}">${hora(y.ini,zona)}, ${esc(y.tema)}</option>`).join('');$('arQue').value=x?x.id:0;
 $('arLlama').value='Conéctate y participa';$('dArte').showModal();pintaArte();
}
function baja(blob,nombre){const l=document.createElement('a');l.href=URL.createObjectURL(blob);l.download=nombre;document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(l.href),30000)}
$('arBaja').onclick=()=>$('cv').toBlob(b=>baja(b,archivo(prog(ar.e).nombre+' '+$('arQue').selectedOptions[0].text+(ar.pag?' '+(ar.pag+1):'')).slice(0,70)+'.png'),'image/png');

addEventListener('hashchange',()=>{if(yo)ruta()});
/* ===== Arranque ===== */
if(vigente(token))entra();else pideEntrada();
const esperaGoogle=(n=0)=>{if(window.google?.accounts){iniciaGoogle();if(!vigente(token)){const primera=!motivo;pideEntrada();if(primera)google.accounts.id.prompt()}}else if(n<60)setTimeout(esperaGoogle,250,n+1);else{sinGoogle=true;if(!vigente(token))pideEntrada()}};esperaGoogle();
// La sesión de Google dura una hora: se renueva sola unos minutos antes, si el navegador lo permite
setInterval(()=>{if(yo&&token&&!document.hidden&&datosToken(token).exp*1000<Date.now()+300000)window.google?.accounts?.id.prompt()},60000);
