'use strict';
const $=id=>document.getElementById(id);
const rub=x=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(x)+' ₽';
const windowTypes=[
 {id:'standard',name:'Двустворчатое окно',width:1300,height:1400},
 {id:'triple',name:'Трёхстворчатое окно',width:2100,height:1400},
 {id:'block',name:'Балконный блок',width:2100,height:2200}
];
const profiles=[
 {id:'p1',name:'Профиль 58 мм / базовый',chambers:3,rate:5900},
 {id:'p2',name:'Профиль 58 мм / расширенный',chambers:3,rate:6400},
 {id:'p3',name:'Профиль 70 мм / базовый',chambers:5,rate:7800},
 {id:'p4',name:'Профиль 70 мм / расширенный',chambers:5,rate:9200}
];
const windowGroups=[
 ['Комплектация и отделка',[['sill','Откосы и подоконник',2100],['net','Москитная сетка',1500],['valve','Приточный клапан',1500],['fridge','Короб на балконе',15000]]],
 ['Безопасность и удобство',[['limiter','Ограничитель открывания',300],['microvent','Микропроветривание',1000],['childlock','Детский замок с ключом',1000],['antiburglar','Дополнительная запорная фурнитура',3500]]],
 ['Стеклопакет',[['energy','Энергосберегающий',700],['noise','Стекло увеличенной толщины',2000],['tinted','Тонированный',5600]]],
 ['Дополнительные створки',[['turn','Поворотная створка',{3:4000,5:6900}],['turntilt','Поворотно-откидная',{3:5400,5:8300}],['double','Две открывающиеся створки',{3:7800,5:12100}]]]
];
const kinds=[{id:'bal',name:'Балкон',sides:1},{id:'lod',name:'Лоджия',sides:0}];
const balTypes=[
 {id:'cold',name:'Холодное, алюминий',rate:8900},
 {id:'sliding',name:'Панорамное раздвижное',rate:13200},
 {id:'warm',name:'Тёплый профиль ПВХ',rate:15400},
 {id:'panorama',name:'Тёплый ПВХ, широкие секции',rate:18900}
];
const balGroups=[
 ['Отделка',[['ext','Наружная отделка',3200,true],['int','Внутренняя отделка вагонкой',2800,true],['ceiling','Обшивка потолка',1200,true]]],
 ['Утепление',[['floor','Утепление пола',1800,true],['wall','Утепление стен и потолка',2500,true],['heat','Электрический тёплый пол',6500,false]]],
 ['Дополнительно',[['roof','Крыша',4500,true],['parapet','Парапет из панелей',3000,true],['electrics','Электрика',3500,false],['wardrobe','Встроенный шкаф',14000,false]]]
];
let active='windows', report='';
function element(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n}
function mkChoice(item,name,checked,detail,priceText){
 const label=element('label','choice');const input=element('input');input.type='radio';input.name=name;input.value=item.id;input.checked=checked;const info=element('span',null,item.name);if(detail)info.append(element('small',null,detail));if(priceText)info.append(element('small',null,priceText));label.append(input,info);return label;
}
for(const x of windowTypes)$('windowTypes').append(mkChoice(x,'windowType',x.id==='standard',x.width+' × '+x.height+' мм'));
for(const x of profiles)$('profiles').append(mkChoice(x,'profile',x.id==='p2',x.chambers+(x.chambers===5?' камер':' камеры'),rub(x.rate)+'/м²'));
for(const x of kinds)$('balKinds').append(mkChoice(x,'balKind',x.id==='bal',x.id==='bal'?'Выступающий':'Утопленный в фасад'));
for(const x of balTypes)$('balTypes').append(mkChoice(x,'balType',x.id==='cold',rub(x.rate)+'/пог. м'));
function val(name){return document.querySelector('input[name="'+name+'"]:checked').value}
function currentProfile(){return profiles.find(x=>x.id===val('profile'))}
function optionPrice(x){return typeof x[2]==='object'?x[2][currentProfile().chambers]:x[2]}
function addOptions(groups,id,isWindow){
 for(const [title,list] of groups){
  const f=element('fieldset'),legend=element('legend','category',title),container=element('div','options');
  const exclusive=isWindow&&title==='Дополнительные створки';
  if(exclusive){
   legend.textContent=title+' (один режим)';
   container.append(mkChoice({id:'none',name:'Не добавлять створки'},'extraSash',true));
  }
  for(const opt of list){
   const [key,label]=opt;
   const line=element('label','choice'),control=element('input');
   control.type=exclusive?'radio':'checkbox';
   if(exclusive)control.name='extraSash';
   control.value=key;control.id=(isWindow?'w-':'b-')+key;
   const info=element('span',null,label);
   info.append(element('b',null,rub(isWindow?optionPrice(opt):opt[2])+(isWindow?' / шт.':opt[3]?' / пог. м':' / комплект')));
   line.append(control,info);container.append(line)
  }
  f.append(legend,container);$(id).append(f)
 }
}
addOptions(windowGroups,'windowOptions',true);addOptions(balGroups,'balOptions',false);
function refreshPrices(){for(const [,list] of windowGroups)for(const opt of list)$('w-'+opt[0]).parentElement.querySelector('b').textContent=rub(optionPrice(opt))+' / шт.'}
function valid(id){const e=$(id);return e.validity.valid&&Number.isFinite(e.valueAsNumber)}
function num(id){return $(id).valueAsNumber}
function recalc(){
 $('status').textContent='';
 const ids=active==='windows'?['width','height','qty']:['length','sides'];
 const validAll=ids.every(valid);
 $('download').disabled=!validAll;$('total').dataset.invalid=String(!validAll);$('lines').replaceChildren();
 if(!validAll){$('total').textContent='Проверьте размеры и количество';$('dimensions').textContent='';return}
 let rows=[],desc=[];
 if(active==='windows'){
  const type=windowTypes.find(x=>x.id===val('windowType'));const pro=currentProfile();const qty=num('qty');const area=num('width')*num('height')/1e6;
  desc=[type.name,pro.name,num('width')+' × '+num('height')+' мм',qty+' шт.'];
  rows.push([type.name+' × '+qty,area*pro.rate*qty]);
  for(const [,list] of windowGroups)for(const opt of list)if($('w-'+opt[0]).checked)rows.push([opt[1]+' × '+qty,optionPrice(opt)*qty]);
 }else{
  const kind=kinds.find(x=>x.id===val('balKind')),type=balTypes.find(x=>x.id===val('balType')),length=num('length'),sides=num('sides');
  desc=[kind.name,type.name,length+' пог. м',sides+' боковин'];
  rows.push([type.name+' · '+length+' м',length*type.rate]);if(sides)rows.push(['Боковая стенка × '+sides,sides*4700]);
  for(const [,list] of balGroups)for(const [key,label,price,perM] of list)if($('b-'+key).checked)rows.push([label+(perM?' · '+length+' м':''),price*(perM?length:1)]);
 }
 const total=rows.reduce((a,[,v])=>a+v,0);$('total').textContent=rub(total);$('dimensions').textContent=desc.join(' · ');
 for(const [label,value] of rows){const li=element('li');li.append(element('span',null,label),element('strong',null,rub(value)));$('lines').append(li)}
 report=['Демонстрационный подробный расчёт / Fookix',...desc,...rows.map(([a,b])=>a+': '+rub(b)),'Итого: '+rub(total),'Условные тарифы. Не коммерческое предложение.'].join('\n');
}
function selectTab(which){active=which;for(const [tab,panel] of [['tabWin','windows'],['tabBal','balcony']]){$(tab).setAttribute('aria-selected',String(active===panel));$(tab).tabIndex=active===panel?0:-1;$(panel).hidden=active!==panel}recalc()}
const tabs=[$('tabWin'),$('tabBal')];tabs.forEach((item,i)=>{item.addEventListener('click',()=>selectTab(i===0?'windows':'balcony'));item.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?1:1-i;tabs[j].click();tabs[j].focus()}})});
document.querySelectorAll('input').forEach(e=>{if(e.type==='number'){e.addEventListener('input',recalc)}else{e.addEventListener('change',()=>{if(e.name==='windowType'){const t=windowTypes.find(x=>x.id===e.value);$('width').value=t.width;$('height').value=t.height}if(e.name==='balKind')$('sides').value=kinds.find(x=>x.id===e.value).sides;if(e.name==='profile')refreshPrices();recalc()})}});
$('download').addEventListener('click',()=>{if($('download').disabled)return;const url=URL.createObjectURL(new Blob([report],{type:'text/plain;charset=utf-8'}));const a=element('a');a.href=url;a.download='fookix-okna-raschet.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('status').textContent='Расчёт подготовлен для скачивания.'});
recalc();
