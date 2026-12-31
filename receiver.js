const file=document.getElementById('file'),sheet=document.getElementById('sheet'),rows=document.getElementById('rows'),stat=document.getElementById('stat');let id=0;
file.onchange=async()=>{const ticket=++id;sheet.hidden=true;rows.replaceChildren();const f=file.files[0];if(!f){stat.textContent='Файл пока не выбран.';return}if(f.size>20000){stat.textContent='Файл слишком большой. Выберите небольшой TXT из конструктора.';return}
try{const text=(await f.text()).replace(/\r/g,'').trim();if(ticket!==id)return;
const frame=text.match(/^Рама: (3 камеры|5 камер)\. Стеклопакет: ([23]) стекла, (1 камера|2 камеры)\.$/m),w=text.match(/^Ширина проёма: (уточнить на замере|\d{3,4} мм)\.$/m),h=text.match(/^Высота проёма: (уточнить на замере|\d{3,4} мм)\.$/m),pri=text.match(/^(?:Особенно важно|Приоритеты): (.+)\.$/m);
const newer=text.startsWith('Черновик. Запрос мастеру по окну.'),older=text.startsWith('Черновик. Прошу предложить');
const reason=text.match(/^Причина обращения: (.+)\.$/m),question=text.match(/^Вопрос мастеру: (.+)$/m),noSample=/^Образец: не добавлен;/m.test(text);
if(!w||!h||!pri||(!older&&!newer)||(older&&!frame)||(newer&&(!reason||!question||(!frame&&!noSample)))){stat.textContent='Формат не распознан. Скачайте TXT из «Контур» и откройте его здесь.';return}
const entries=[];
if(newer)entries.push(['Причина обращения',reason[1]],['Вопрос мастеру',question[1]]);
if(frame){if(newer)entries.push(['Условный образец',reason[1]==='Нужно новое окно'?'Для обсуждения конструкции':'Только на случай необходимости замены']);entries.push(['Рама',frame[1]],['Стеклопакет',frame[2]+' стекла · '+frame[3]])}else entries.push(['Образец','Не добавлен']);
entries.push(['Ширина',w[1]],['Высота',h[1]],['Что уточнить',pri[1]]);
for(const [k,v] of entries){const wrap=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;wrap.append(dt,dd);rows.append(wrap)}
sheet.hidden=false;stat.textContent='Открыт файл '+f.name+'.';}catch{stat.textContent='Не удалось прочитать файл. Выберите TXT снова.'}};