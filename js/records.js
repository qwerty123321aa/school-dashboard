import {local,daily,minute,add} from './calendar.js';
import {activity,subjects,priorities,planKinds} from './model.js';
import {btn,esc,field,select,options,save,empty,dateText,fmtMin} from './ui.js';
export const titles={task:'Задание',note:'Заметка',grade:'Оценка',mock:'Пробник',event:'Событие',goal:'Цель',log:'Время учёбы'};
export function allSubjects(s){return [...new Set([...subjects,...s.week.flat().filter(Boolean).map(x=>x.name),...s.records.map(x=>x.subject).filter(Boolean)])].sort()}
export function row(r){
 const secondary=[r.subject,r.type==='event'?r.start+' · '+fmtMin(r.minutes):r.type==='note'?r.category:r.type==='log'?fmtMin(r.minutes):r.type==='task'?r.kind:'',dateText(r.date)].filter(Boolean).join(' · ');
 const tag=r.type==='mock'||r.type==='grade'?r.score:r.star?'★':r.done?'✓':r.priority==='Высокий'?'↑':'›';
 return btn('record', '<span><strong>'+esc(r.title)+'</strong><small>'+esc(secondary)+'</small></span><b>'+esc(tag)+'</b>',r.id,'entry '+(r.done?'finished':'')+(r.type==='task'&&!r.done&&r.date<local().date?' late':''))
}
export const rows=(list,msg)=>list.length?'<div class="entries">'+list.map(row).join('')+'</div>':empty(msg);
export function conflicts(s,r){
 const blocks=[...daily(s,r.date).entries.map(x=>({title:x.name,a:minute(x.start),b:minute(x.end)})),...s.records.filter(x=>x.type==='event'&&x.date===r.date&&x.id!==r.id).map(x=>({title:x.title,a:minute(x.start),b:minute(x.start)+x.minutes}))];
 return blocks.find(x=>minute(r.start)<x.b&&minute(r.start)+r.minutes>x.a)
}
export function editor(ctx,type,id='',preset={}){
 const s=ctx.data(),old=s.records.find(r=>r.id===id);
 const r=old??{title:'',subject:'',body:'',date:ctx.date(),kind:type==='event'?'Учёба':activity[0],priority:priorities[0],minutes:45,start:'16:00',...preset};
 const subj= '<label>Предмет<input maxlength="70" name="subject" list="subject-list" value="'+esc(r.subject)+'" '+(['grade','task'].includes(type)?'required':'')+'><datalist id="subject-list">'+options(allSubjects(s),'')+'</datalist></label>';
 let fields='';
 if(!['mock','grade','log'].includes(type))fields+=field('title','Название','text',r.title,'required maxlength="180"');
 fields+=field('date',['task','goal'].includes(type)?'Срок':'Дата','date',r.date,'required min="1900-01-01" max="2299-12-31"');
 if(type!=='goal')fields+=(r.ege&&type==='task'||type==='mock'?select('subject','Предмет ЕГЭ',subjects,r.subject):subj);
 if(type==='task')fields+=select('kind','Вид задания',activity,r.kind)+select('priority','Приоритет',priorities,r.priority)+'<label class="check"><input type="checkbox" name="ege" '+(r.ege?'checked':'')+'>Подготовка к ЕГЭ</label><label class="check"><input type="checkbox" name="done" '+(r.done?'checked':'')+'>Выполнено / просмотрено</label>';
 if(type==='event')fields+=select('kind','Вид события',planKinds,r.kind)+select('priority','Приоритет',priorities,r.priority)+field('start','Начало','time',r.start,'required')+field('minutes','Длительность, мин','number',r.minutes,'required min="1" max="1440"');
 if(type==='note')fields+=field('category','Категория','text',r.category,'maxlength="80"')+'<label class="check"><input name="star" type="checkbox" '+(r.star?'checked':'')+'>В избранное</label>';
 if(type==='grade'||type==='mock')fields+=field('score',type==='grade'?'Оценка от 1 до 5':'Результат пробника','number',r.score??'','required min="'+(type==='grade'||r.subject===subjects[3]?1:0)+'" max="'+(type==='grade'||r.subject===subjects[3]?5:100)+'"');
 if(type==='goal')fields+='<label class="check"><input name="done" type="checkbox" '+(r.done?'checked':'')+'>Цель достигнута</label>';
 if(type==='log')fields+=field('minutes','Фактически занимался, мин','number',r.minutes,'required min="0.016" max="1440" step="any"')+'<label class="check"><input type="checkbox" name="ege" '+(r.ege?'checked':'')+'>Подготовка к ЕГЭ</label>';
 fields+='<label>'+({note:'Текст',grade:'Комментарий'}[type]||'Описание')+'<textarea name="body" maxlength="12000" rows="3">'+esc(r.body)+'</textarea></label>';
 if(type==='task'){fields+=field('estimate','Оценка времени, мин','number',r.estimate||'','min="1" max="600"');if(old)fields+=btn('task-plan','Шаги, время и фокус',id,'primary')}
 if(type==='event'&&!old)fields+=field('weeks','Повторять еженедельно, всего занятий','number',1,'required min="1" max="52"');
 if(old&&type==='mock')fields+=btn('mock-error','Записать ошибку пробника',id);
 if(old&&type==='task'&&r.ege)fields+=btn('task-review','Повторить тему позже',id);
 if(old)fields+=btn('erase','Удалить запись',id,'danger');
 ctx.modal(titles[type],fields+save,f=>{
  const item={...old,id:old?.id??crypto.randomUUID(),type,title:f.get('title')?.trim()||titles[type],subject:(f.get('subject')||'').trim(),date:f.get('date'),body:f.get('body').trim()};
  if(type==='grade'||type==='mock'){item.score=Number(f.get('score'));item.title=type==='grade'?'Оценка · '+item.subject:'Пробник · '+item.subject}
  if(type==='task'||type==='event'){item.kind=f.get('kind');item.priority=f.get('priority')}
  if(type==='task'||type==='log')item.ege=f.has('ege');
  if(type==='task'&&item.ege&&!subjects.includes(item.subject))throw Error('Выберите один из четырёх предметов ЕГЭ.');
  if(type==='event'||type==='log')item.minutes=Number(f.get('minutes'));
  if(type==='goal'||type==='task')item.done=f.has('done');
  if(type==='task'&&f.get('estimate'))item.estimate=Number(f.get('estimate'));
  if(type==='task')item.finished=item.done?(old?.finished||local().date):'';
  if(type==='note'){item.category=f.get('category').trim();item.star=f.has('star')}
  if(type==='event'){
   item.start=f.get('start');if(minute(item.start)+item.minutes>1440)throw Error('Событие должно закончиться до полуночи.');
   const clash=conflicts(ctx.data(),item);if(clash)throw Error('В это время уже запланировано: '+clash.title+'. Выберите другой интервал.')
  }
  return ctx.update(n=>{const i=n.records.findIndex(x=>x.id===item.id);if(i<0)n.records.push(item);else n.records[i]=item;
   if(type==='event'&&!old){const weeks=Number(f.get('weeks'));for(let w=1;w<weeks;w++){const copy={...item,id:crypto.randomUUID(),date:add(item.date,7*w)};const overlap=conflicts(n,copy);if(overlap)throw Error(copy.date+' · занято: '+overlap.title);n.records.push(copy)}}
  },titles[type]+' · '+item.title)
 });
 if(type==='mock'){const sub=document.querySelector('dialog [name=subject]');sub.onchange=()=>{const input=document.querySelector('dialog [name=score]');input.max=sub.value===subjects[3]?5:100;input.min=sub.value===subjects[3]?1:0}}
}
export function dailyMinutes(s,date){
 const events=s.records.filter(r=>r.date===date);
 return {actual:events.filter(r=>r.type==='log').reduce((a,r)=>a+r.minutes,0),ege:events.filter(r=>r.type==='log'&&r.ege).reduce((a,r)=>a+r.minutes,0),planned:daily(s,date).entries.reduce((a,r)=>a+minute(r.end)-minute(r.start),0)+events.filter(r=>r.type==='event'&&r.kind!=='Личное').reduce((a,r)=>a+r.minutes,0)}
}

