'use strict';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],E=id=>document.getElementById(id),read=n=>$('input[name="'+n+'"]:checked').value,integer=n=>Math.round(n*100)/100;
const topic={
 frame:{index:'01',name:'Камеры рамы',highlight:'Выделены камеры рамы.',text:'Полости внутри неподвижной ПВХ-рамы. На схемах выделены 3 или 5 полостей; полости створки и стеклопакета в этот счёт не входят.',caveat:'Большее число камер само по себе не означает, что окно теплее. Сравнивайте характеристики всей конструкции.'},
 glass:{index:'02',name:'Стеклопакет',highlight:'Выделен стеклопакет.',text:'Два или три стекла разделяют герметичные промежутки. У края стеклопакета дистанционные рамки отделяют стёкла друг от друга.',caveat:'Два стекла образуют одну камеру, три стекла — две. Это не те же камеры, которые находятся внутри ПВХ-профиля.'},
 seal:{index:'03',name:'Уплотнения',highlight:'Выделены уплотнения.',text:'Мягкие элементы в пазах прижимаются к стеклу и поверхностям притвора. На схемах показаны уплотнения у стеклопакета и между рамой и створкой.',caveat:'Расположение и число контуров зависят от системы. Здесь не показаны все детали узла; схема не является монтажным чертежом.'}};
const color={pvc:'#eeeeea',outline:'#243239',chamber:'#d1dce0',amber:'#eea38b',soft:'#3b505b',glass:'#7bc8d6',deep:'#294453',rubber:'#1a221e',dark:'#384a45'};
let last='';
function rect(x,y,w,h,fill,attrs=''){return '<rect x="'+integer(x)+'" y="'+integer(y)+'" width="'+integer(w)+'" height="'+integer(h)+'" fill="'+fill+'" '+attrs+'/>'}
function path(d,fill='none',attrs=''){return '<path d="'+d+'" fill="'+fill+'" '+attrs+'/>'}
function line(d,c,w=1,more=''){return path(d,'none','stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" '+more)}
function text(x,y,t,attrs=''){return '<text x="'+x+'" y="'+y+'" '+attrs+'>'+t+'</text>'}
// The selected geometry and its dark outline are present immediately. An interior
// cover retracts along the material, without moving edges, labels, or other layers.
const coverAttrs=(axis)=>'class="layer-reveal '+axis+'" aria-hidden="true" pointer-events="none"';
function makeProfile(count,n,part,motion={part:false,panes:false}){
const id='k'+count,w=count===3?268:336,left=(524-w)/2,right=left+w;
const sl=left+45,sr=right-33,gapWidth=14,gthick=6,gwidth=n*gthick+(n-1)*gapWidth,g0=262-gwidth/2,g1=g0+gwidth;
const gTop=29,gBot=191;
let a='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 524 397" role="img" aria-labelledby="'+id+'title '+id+'desc"><title id="'+id+'title">Разрез '+count+'-камерной рамы</title><desc id="'+id+'desc">'+count+' пронумерованных полостей неподвижной рамы, створка, '+n+' стекла и '+(n===2?'1 герметичный промежуток':'2 герметичных промежутка')+', уплотнения у стекла и в притворе. '+topic[part].highlight+' Условная иллюстрация.</desc><defs><pattern id="'+id+'dash" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v6" stroke="#85928a" stroke-width="1" opacity=".46"/></pattern><pattern id="'+id+'grid" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M13 11v4m-2 -2h4" stroke="#adbcc2" stroke-width=".65" opacity=".58"/></pattern><linearGradient id="'+id+'shine" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#558b93"/><stop offset=".49" stop-color="#a4dce3"/><stop offset="1" stop-color="#6db1bf"/></linearGradient></defs>';
const outline='stroke="'+color.outline+'" stroke-width="1.75" stroke-linejoin="round"';
a+=rect(0,6,524,372,'url(#'+id+'grid)');
a+=line('M262 9V392','#a4b3b8',.7,'stroke-dasharray="9 4 2 4" opacity=".5"');
// Fixed frame. Multiple hollow profile chambers form a real, countable section; illustrative geometry only.
let frameD='M'+left+' 243h32v40h'+(w-60)+'v-18h28v99h-'+w+'z';
a+=path(frameD,color.pvc,outline);
a+=line('M'+(left+3)+' 360H'+(right-3),'#9ca39a',.85);
const inL=left+7,inR=right-7,cw=(inR-inL-(count-1)*6)/count;
for(let i=0;i<count;i++){
 let x=inL+i*(cw+6),xr=x+cw,d;
 if(i===0)d='M'+x+' 250h18v40H'+xr+'v65H'+x+'z';
 else if(i===count-1)d='M'+x+' 290H'+(xr-17)+'v-18H'+xr+'v83H'+x+'z';
 else d='M'+x+' 290H'+xr+'v65H'+x+'z';
 const active=part==='frame';
 a+=path(d,active?color.amber:color.chamber,outline+' data-part="frame" class="physical chamber '+(active?'on':'')+'"');
 if(active&&motion.part)a+=path(d,color.chamber,outline+' '+coverAttrs('reveal-x'));
 // The numbering unambiguously shows the cavities that are included in the count.
 a+='<foreignObject x="'+integer(x+cw/2-14)+'" y="311" width="28" height="28"><div xmlns="http://www.w3.org/1999/xhtml" class="numBadge" aria-label="Камера '+(i+1)+'">'+(i+1)+'</div></foreignObject>';
}
// Sash: the light polymer walls surround its separate three cavities (not counted as frame).
const sashD='M'+sl+' 127H'+(g0-11)+'v65H'+(g1+12)+'v-65H'+sr+'v122h-18v20H'+(sl+16)+'v-20H'+sl+'z';
a+=path(sashD,color.pvc,outline);
let innerSL=sl+7, innerSR=sr-7,sashw=innerSR-innerSL,c2=(sashw-12)/3;
for(let i=0;i<3;i++){const x=integer(innerSL+i*(c2+6));a+=rect(x,207,c2,48,color.chamber,outline)}
a+=line('M'+(sl+2)+' 192H'+(sr-2),'#a0a79d',1);
a+=rect(g0-3,191,gwidth+6,7,'#697d68',outline);
a+=rect(g0-3,131,3,61,color.pvc,outline);
a+=rect(g1,131,3,61,color.pvc,outline);
// Distinct glazing bead following the inner pane and clipping to the sash.
a+=path('M'+(g1+4)+' 131h25v63h-25v-9h9v-42h-9z',color.pvc,outline);
a+=line('M'+(g1+29)+' 133v57','#788980',1.15);
// Transparent panes are separate, with explicit intervening sealed gaps and bottom spacers.
for(let i=0;i<n-1;i++){
 const x=g0+gthick+i*(gthick+gapWidth);
 a+=rect(x,gTop+1,gapWidth,gBot-gTop-1,part==='glass'?'#e29779':'#94b3bc','data-part="glass" opacity="'+(part==='glass'?'.46':'.32')+'"');
 a+=rect(x,179,gapWidth,10,part==='glass'?color.amber:'#687972',outline);
 if(part==='glass'&&(motion.part||motion.panes))a+=rect(x,179,gapWidth,10,'#687972',outline+' '+coverAttrs('reveal-x'));
 a+=line('M'+(x+2)+' 183h'+(gapWidth-4),part==='glass'?'#825223':'#9da99e',1,'stroke-dasharray="1.4 2"');
}
for(let i=0;i<n;i++){
 const x=g0+i*(gthick+gapWidth),active=part==='glass';
 const paneStroke='stroke="'+(active?'#c86c50':'#a8d6d8')+'" stroke-width="1"';
 a+=rect(x,gTop,gthick,gBot-gTop,active?color.amber:'url(#'+id+'shine)',paneStroke+' data-part="glass" class="physical pane"');
 if((active&&motion.part)||motion.panes)a+=rect(x,gTop,gthick,gBot-gTop,active?'url(#'+id+'shine)':'#e3f0f1',paneStroke+' '+coverAttrs('reveal-y'));
 a+=line('M'+(x+1.2)+' '+(gTop+4)+'V'+(gBot-5),active?'#fff4ee':'#d5ecea',.8);
 // Short fracture notation indicates panes continue beyond the cropped drawing.
 a+=line('M'+(x-.3)+' '+(gTop+6)+'l'+(gthick+1)+' -4','#f9faf7',1.2)
}
// Elastomer details located at physical contacts, both at glass and at frame/sash interface.
const elast=part==='seal'?color.amber:color.rubber,edge=part==='seal'?'#a9513a':'#a5ab9e';
const pads=[
 'M'+(g0-10)+' 138q9 -6 10 2v17q-7 -5 -10 -3z',
 'M'+g1+' 140q4 -4 11 -2v16q-6 -3 -11 2z',
 'M'+(left+31)+' 251q6 -12 14 -14v14q-5 -1 -11 8z',
 'M'+(sr-18)+' 269q8 -3 12 2v12q-7 0 -12 -6z'
];
const sealStroke='stroke="'+edge+'" stroke-width="1.1" stroke-linejoin="round"';
for(const dd of pads){
 a+=path(dd,elast,sealStroke+' data-part="seal" class="physical seal"');
 if(part==='seal'&&motion.part)a+=path(dd,color.rubber,sealStroke+' '+coverAttrs('reveal-y'));
}
// One active callout layer remains legible at phone size; details follow their actual positions.
const leader='stroke-linecap="round" stroke-dasharray="3 3"';
if(part==='frame'){
 a+=line('M'+(left+cw*.5)+' 320 H34 V306','#a43e2b',1.1,leader);
 a+=text(23,299,'РАМА','font-size="17" font-weight="700" style="fill:#9b3724"');
 a+=line('M'+(sr-10)+' 223 H'+(right+21)+'V207','#6b7d83',1,'stroke-dasharray="2 3"');
 a+=text(499,201,'СТВОРКА','text-anchor="end" font-size="16" font-weight="600"');
 a+=text(262,386,count+' '+(count===3?'КАМЕРЫ РАМЫ':'КАМЕР РАМЫ'),'text-anchor="middle" font-size="16" class="callout" font-weight="700" style="fill:#9b3724;letter-spacing:.04em"');
}else if(part==='glass'){
 a+=line('M'+(g0+2)+' 59H126V43','#9b3724',1.2,leader);a+=text(123,38,n+' СТЕКЛА','font-size="16" font-weight="700" text-anchor="end" style="fill:#9b3724"');
 a+=line('M'+(g1-9)+' 184H398V174','#9b3724',1.2,leader);a+=text(401,169,'РАМКИ','font-size="17" font-weight="700" style="fill:#9b3724"');
 a+=line('M'+(g0+gthick+gapWidth/2)+' 104H161V90','#9b3724',1.2,leader);
 a+=text(158,85,n===2?'1 КАМЕРА':'2 КАМЕРЫ','text-anchor="end" font-size="17" font-weight="700" style="fill:#9b3724"');
 a+=text(262,386,'СТЕКЛОПАКЕТ','text-anchor="middle" font-size="16" font-weight="700" style="fill:#9b3724;letter-spacing:.04em"');
}else{
 a+=line('M'+(g0-5)+' 145H110V120','#9b3724',1.2,leader);
 a+=text(109,112,'У СТЕКЛА','text-anchor="middle" font-size="17" font-weight="700" style="fill:#9b3724"');
 a+=line('M'+(sr-12)+' 273H'+(right+21)+'V254','#9b3724',1.2,leader);a+=text(500,249,'В ПРИТВОРЕ','text-anchor="end" font-size="17" font-weight="700" style="fill:#9b3724"');
 a+=text(262,386,'УПЛОТНЕНИЯ','text-anchor="middle" font-weight="700" font-size="16" style="fill:#9b3724;letter-spacing:.04em"');
}
a+='</svg>';
return a
}
function dimensions(){
 const width=E('width'),height=E('height');const fields=[width,height];const valid=fields.every(e=>!e.validity.badInput&&(!e.value||(e.validity.valid&&Number.isInteger(Number(e.value)))));
 let message=valid?'':'Укажите целое число от 300 до 5000 мм или оставьте поле пустым.';
 E('dimensions-error').textContent=message; for(const e of fields)e.setAttribute('aria-invalid',String(!!(e.validity.badInput||e.value&&!e.validity.valid)));
 E('download').disabled=!valid;
 return{valid,w:width.value,h:height.value}
}
const cases={
 cold:{label:'В комнате холодно',question:'Здравствуйте! В комнате холодно. Поможете выяснить, связано ли это с окном или другой причиной?'},
 noise:{label:'Слышно улицу',question:'Здравствуйте! При закрытом окне слышно улицу. Что стоит проверить и как улучшить звукоизоляцию?'},
 draft:{label:'Дует из окна',question:'Здравствуйте! Из закрытого окна дует. Можно проверить прижим створки, уплотнения и монтажный шов до замены окна?'},
 new:{label:'Нужно новое окно',question:'Здравствуйте! Нужно новое окно. Поможете выбрать конструкцию под мой проём и задачи?'}
};
const order=['cold','noise','draft'];function setCase(key,updatePriority){if(!cases[key])return;E('situation').value=key;if(updatePriority){const p=order.indexOf(key);$$('input[name=priority]').forEach((i,j)=>i.checked=p===j)}render();}
const caseButtons=$$('button[data-q]');caseButtons.forEach((b,i)=>b.addEventListener('click',()=>{setCase(order[i],true);document.dispatchEvent(new Event('kontur:case'))}));E('situation').addEventListener('change',e=>{setCase(e.target.value,true);document.dispatchEvent(new Event('kontur:case'))});
function render(announce=false){
 const count=Number(read('profile')),n=Number(read('panes')),part=read('part'),t=topic[part],key=n+'-'+part;
 if(last!==key){
   const previous=last.split('-'), animate=last!==''&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
   const motion={part:animate&&previous[1]!==part,panes:animate&&previous[0]!==String(n)};
   for(const c of [3,5])E('profile'+c).innerHTML=makeProfile(c,n,part,motion);
   last=key;
 }
 for(const c of [3,5]){E('sample'+c).classList.toggle('active',c===count);$('input[name=profile][value="'+c+'"]').parentElement.querySelector('small').textContent=c===count?'В запросе':'Выбрать'}
 E('partindex').textContent=t.index;E('partname').textContent=t.name;E('parttext').textContent=t.text;E('partcaveat').textContent=t.caveat;
 E('selected-profile').textContent=(count===3?'А · 3 камеры рамы':'Б · 5 камер рамы');E('selected-panes').textContent=n+' стекла / '+(n===2?'1 камера стеклопакета':'2 камеры стеклопакета');
 const ck=E('situation').value,cs=cases[ck],include=E('include-sample').checked;caseButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(order[i]===ck)));E('diMessage').textContent=cs.question;E('current-question').textContent=cs.question;
 E('sample-selection').hidden=!include;$$('input[name=profile]').forEach(r=>r.parentElement.querySelector('small').textContent=r.checked?(include?'В запросе':'Выбран для просмотра'):'Выбрать');
 const dims=dimensions(),pri=$$('input[name=priority]:checked').map(x=>x.value);
 const value=(s)=>s?s+' мм':'уточнить на замере';
 const sample='Рама: '+count+' '+(count===3?'камеры':'камер')+'. Стеклопакет: '+n+' стекла, '+(n-1)+' '+(n===2?'камера':'камеры')+'.';
 const txt=['Черновик. Запрос мастеру по окну.','', 'Причина обращения: '+cs.label+'.','Вопрос мастеру: '+cs.question,'','Ширина проёма: '+value(dims.w)+'.','Высота проёма: '+value(dims.h)+'.','',pri.length?'Особенно важно: '+pri.join('; ')+'.':'Приоритеты: уточнить при обсуждении.','',include?(ck==='new'?'Образец для обсуждения конструкции (условный):':'Образец только на случай необходимости замены; это не рекомендация к покупке.'):'Образец: не добавлен; сначала обсудить задачу.',...(include?[sample]:[]),'','Параметры ориентировочные. Это не заказ и не чертёж для изготовления.'].join('\n');

 E('request-preview').textContent=dims.valid?txt:'Исправьте размер проёма, чтобы подготовить текст.';
 E('download-msg').textContent='';
 if(announce)E('live').textContent=(count===3?'Образец А, ':'Образец Б, ')+count+' '+(count===3?'камеры':'камер')+' рамы, '+n+' стекла. '+t.highlight;
}
document.querySelector('.drawings').addEventListener('click',event=>{const item=event.target.closest('[data-part]');if(!item)return;const input=$('input[name=part][value="'+item.dataset.part+'"]');if(input&&!input.checked)input.click()});
$$('input').forEach(i=>i.addEventListener(i.type==='number'?'input':'change',()=>{if(['profile','panes'].includes(i.name))E('include-sample').checked=true;render(i.type==='radio')}));
E('download').addEventListener('click',()=>{if(!dimensions().valid)return;const blob=new Blob([E('request-preview').textContent+'\r\n'],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='kontur-zapros.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);E('download-msg').textContent='Текст запроса подготовлен.'});
render();
