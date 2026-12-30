'use strict';
const $=s=>document.querySelector(s);
const rub=value=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(value)+' ₽';
const compare=$('#compare');
if(compare){compare.addEventListener('input',()=>{$('#scene').style.setProperty('--split',compare.value+'%');compare.setAttribute('aria-valuetext',compare.value+'% до');});compare.setAttribute('aria-valuetext',compare.value+'% до')}
const stage=$('#scene');
if(stage&&compare){
 let drag=null;
 const update=(e)=>{const r=stage.getBoundingClientRect();compare.value=Math.max(0,Math.min(100,Math.round((e.clientX-r.left)/r.width*100)));compare.dispatchEvent(new Event('input',{bubbles:true}))};
 stage.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;drag=e.pointerId;stage.setPointerCapture(e.pointerId);update(e)});
 stage.addEventListener('pointermove',e=>{if(e.pointerId===drag)update(e)});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,e=>{if(e.pointerId===drag)drag=null});
}
const area=$('#area');
const range=$('#areaRange');
let report='';
function recalc(){
 const a=area.valueAsNumber;
 const valid=area.validity.valid&&Number.isFinite(a);
 const status=$('#status');status.textContent='';
 if(!valid){$('#total').textContent='Укажите допустимую площадь';$('#total').dataset.invalid='true';$('#lines').replaceChildren();$('#download').disabled=true;return}
 delete $('#total').dataset.invalid;$('#download').disabled=false;
 const base=$('input[name=base]:checked'), addon=$('input[name=addon]:checked');
 const bName=base.nextElementSibling.firstChild.textContent,aName=addon.nextElementSibling.firstChild.textContent;
 const rows=[[bName+' · '+a+' м²',a*Number(base.value)],[aName,a*Number(addon.value)]];
 $('#total').textContent=rub(rows.reduce((s,x)=>s+x[1],0));
 $('#lines').replaceChildren(...rows.map(([label,value])=>{const li=document.createElement('li'),s=document.createElement('span'),n=document.createElement('strong');s.textContent=label;n.textContent=rub(value);li.append(s,n);return li}));
 report=['Демонстрационный расчёт / Fookix','Площадь: '+a+' м²',...rows.map(([l,v])=>l+': '+rub(v)),'Итого: '+$('#total').textContent,'Условные тарифы. Не коммерческое предложение.'].join('\n');
}
area.addEventListener('input',()=>{if(area.validity.valid)range.value=area.valueAsNumber;recalc()});
range.addEventListener('input',()=>{area.value=range.value;recalc()});
document.querySelectorAll('input[type=radio]').forEach(el=>el.addEventListener('change',recalc));
$('#download').addEventListener('click',()=>{if($('#download').disabled)return;const url=URL.createObjectURL(new Blob([report],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='fookix-raschet.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('#status').textContent='Расчёт подготовлен для скачивания.'});
recalc();
