import {BackgroundAlerts} from './push';
import {useState, useEffect, useRef} from 'react';
import {useAuth} from './auth/AuthContext';
import {useI18n} from './i18n/I18nContext';
import {useToast} from './ui/Toast';

type Row = {id:number; title:string; alert_type:string; severity:string; read:boolean};
const defaults = {risk:true, review:true, escalation:true, device:false};
type Prefs = typeof defaults;
function read(key:string):Prefs {
  try {
    const p=JSON.parse(localStorage.getItem(key)||'{}');
    return {risk:p.risk!==false, review:p.review!==false, escalation:p.escalation!==false, device:p.device===true};
  } catch { return defaults; }
}
function category(row:Row) {
  if (/escalat/i.test(row.alert_type+' '+row.title)) return 'escalation';
  if (/review/i.test(row.alert_type+' '+row.title)) return 'review';
  if (/^(high|critical)$/i.test(row.severity)||/high[_ -]risk/i.test(row.alert_type)) return 'risk';
  return null;
}
function prefKey(id:number){return 'kaval.alerts.v1.'+id;}
function message(ta:boolean){return ta?'புதிய அறிவிப்பு உள்ளது. KAVAL AI செயலியைத் திறக்கவும்.':'New alert available. Open KAVAL AI to review.';}
export function useAlertNotice(){
  const {user}=useAuth();
  const {isTamil}=useI18n();
  const {notify}=useToast();
  const last=useRef<{uid:number; high:number}|null>(null);
  const uid=user?.id;
  useEffect(()=>{
    if(uid==null){last.current=null;return;}
    const handle=(event:Event)=>{
      const rows=(event as CustomEvent<Row[]>).detail;
      if(!Array.isArray(rows)) return;
      const prev=last.current;
      const high=rows.reduce((m,r)=>Math.max(m,Number(r.id)||0),0);
      last.current={uid,high:prev?.uid===uid?Math.max(prev.high,high):high};
      if(!prev||prev.uid!==uid||document.hidden)return;
      const p=read(prefKey(uid));
      if(!rows.some(r=>{const c=category(r);return r.id>prev.high&&!r.read&&c!==null&&p[c]}))return;
      const body=message(isTamil);
      notify('info',body);
      if(p.device && 'Notification' in window && Notification.permission==='granted' && 'serviceWorker' in navigator){
        void navigator.serviceWorker.getRegistration().then(reg=>{
          if(reg?.active && !document.hidden && read(prefKey(uid)).device)
            return reg.showNotification('KAVAL AI',{body,tag:'kaval-new',icon:'/kaval-192.png'});
        }).catch(()=>notify('error',isTamil?'சாதன அறிவிப்பு தோல்வியடைந்தது.':'Device notification failed. Check browser permissions.'));
      }
    };
    window.addEventListener('kaval-alert-data',handle);
    return ()=>window.removeEventListener('kaval-alert-data',handle);
  },[uid,notify,isTamil]);
}
export function AlertPreferences(){
  const {user}=useAuth();
  const {isTamil:ta}=useI18n();
  const key=prefKey(user?.id??0);
  const [p,set]=useState(()=>read(key));
  const [note,say]=useState('');
  const [busy,wait]=useState(false);
  useEffect(()=>{set(read(key));say('');},[key]);
  const copy=(en:string,tamil:string)=>ta?tamil:en;
  if(!user)return null;
  function save(next:Prefs){
    try{localStorage.setItem(key,JSON.stringify(next));set(next);say(copy('Saved on this device.','இந்தச் சாதனத்தில் சேமிக்கப்பட்டது.'));}
    catch{say(copy('Could not save preferences.','சேமிக்க முடியவில்லை.'));}
  }
  async function enable(){
    wait(true);
    try{
      if(!window.isSecureContext || !('serviceWorker' in navigator) || !('Notification' in window)) throw Error(copy('Use a supported browser with HTTPS or localhost.','HTTPS அல்லது localhost பயன்படுத்தவும்.'));
      if(await Notification.requestPermission()!=='granted')throw Error(copy('Allow notifications in browser settings.','உலாவியில் அறிவிப்புகளை அனுமதிக்கவும்.'));
      const reg=await navigator.serviceWorker.getRegistration();
      if(!reg?.active)throw Error(copy('Open the production preview and reload once.','செயலியை மீண்டும் ஏற்றவும்.'));
      await reg.showNotification('KAVAL AI',{body:copy('Test notification from this device.','சோதனை அறிவிப்பு.'),icon:'/kaval-192.png',tag:'kaval-test'});
      save({...p,device:true});
    }catch(e){say(e instanceof Error?e.message:'Unavailable');}
    finally{wait(false);}
  }
  return <section style={{border:'1px solid var(--line)',borderRadius:14,padding:16}}>
    <h2>{copy('Notification preferences','அறிவிப்பு விருப்பங்கள்')}</h2>
    <p style={{fontSize:13,marginBlock:8}}>{copy('For new alerts while this app is open and visible. Your history stays unchanged.','செயலி திறந்திருக்கும் போது புதிய அறிவிப்புகளுக்கு மட்டும். வரலாறு மாறாது.')}</p>
    <div style={{display:'flex',gap:14,flexWrap:'wrap'}}>
      {(['risk','review','escalation'] as const).map((k,i)=><label key={k} style={{display:'flex',alignItems:'center',gap:7,minHeight:44}}>
        <input type="checkbox" disabled={busy} checked={p[k]} onChange={()=>save({...p,[k]:!p[k]})}/>
        {(ta?['அதிக ஆபத்து','அதிகாரி ஆய்வு','மேல் நடவடிக்கை']:['High risk','Officer review','Escalation'])[i]}</label>)}
    </div>
    <button type="button" disabled={busy} style={{background:'#74102e',color:'#fff',borderRadius:9,padding:'11px 15px',marginTop:8,minHeight:44}}
       onClick={()=>p.device?save({...p,device:false}):void enable()}>
       {p.device?copy('Turn off device alerts','சாதன அறிவிப்புகளை நிறுத்தவும்'):copy('Enable & test device alerts','அறிவிப்புகளை இயக்கி சோதிக்கவும்')}
    </button>
    <p role="status" style={{marginTop:6,fontSize:13}}>{note}</p>
    <BackgroundAlerts ta={ta} categories={(['risk','review','escalation'] as const).filter(k=>p[k])} disableLocal={()=>save({...p,device:false})}/>
  </section>;
}
