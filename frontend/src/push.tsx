import {apiFetch} from './api';
import {useState,useEffect} from 'react';

export function BackgroundAlerts({categories,ta,disableLocal}:{categories:string[],ta:boolean,disableLocal:()=>void}){
 const [note,setNote]=useState('');
 const [busy,setBusy]=useState(false);
 const [enabled,setEnabled]=useState(false);
 const t=(en:string,taText:string)=>ta?taText:en;
 useEffect(()=>{
   navigator.serviceWorker?.getRegistration().then(r=>r?.pushManager?.getSubscription()).then(s=>setEnabled(Boolean(s))).catch(()=>{});
 },[]);
 async function change(off:boolean){
  setBusy(true);
  try{
   if(!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw Error(t('Open in Chrome on HTTPS or localhost.','HTTPS அல்லது localhost பயன்படுத்தவும்.'));
   if(!off && await Notification.requestPermission()!=='granted')throw Error(t('Allow notifications in browser settings.','அறிவிப்புகளை அனுமதிக்கவும்.'));
   const reg=await navigator.serviceWorker.getRegistration();
   if(!reg?.active || reg.waiting)throw Error(t('Close all KAVAL tabs and reopen the app.','அனைத்து சாளரங்களையும் மூடி மீண்டும் திறக்கவும்.'));
   let s=await reg.pushManager.getSubscription();
   if(off){
    if(s){
     const endpoint=s.endpoint;
     if(!await s.unsubscribe())throw Error('Check browser notification settings.');
     setEnabled(false);
     await apiFetch('/api/notifications/remove',{method:'POST',body:JSON.stringify({endpoint,categories:[]})});
    }
    setEnabled(false);
    setNote(t('Background alerts off.','பின்னணி அறிவிப்புகள் நிறுத்தப்பட்டன.'));
   }else{
    if(!categories.length)throw Error(t('Select an alert category first.','ஒரு வகையைத் தேர்ந்தெடுக்கவும்.'));
    const {key}=await apiFetch<{key:string}>('/api/notifications/key');
    const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));
    if(s && s.options.applicationServerKey && new Uint8Array(s.options.applicationServerKey).join()!==bytes.join()){
      throw Error(t('Turn off background alerts first, then enable again.','நிறுத்தி மீண்டும் இயக்கவும்.'));
    }
    s=s||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
    setEnabled(true);
    await apiFetch('/api/notifications/device',{method:'POST',body:JSON.stringify({endpoint:s.endpoint,categories,test:true})});
    disableLocal();
    setNote(t('Test queued. Check your notification tray.','சோதனை அனுப்ப வரிசையில் உள்ளது.'));
   }
  }catch(e){setNote(e instanceof Error?e.message:'Unavailable');}
  finally{setBusy(false);}
 }
 return <div style={{marginTop:16,borderTop:'1px solid #ccc',paddingTop:12}}>
 <strong>{t('Background notifications','பின்னணி அறிவிப்புகள்')}</strong>
 <p style={{fontSize:13}}>{t('Save after changing categories or signing in again. Delivery requires an active session.','வகைகளை மாற்றியபின் அல்லது மீண்டும் உள்நுழைந்தபின் சேமிக்கவும்.')}</p>
 <button type="button" disabled={busy} style={{padding:12,background:'#74102e',color:'white',borderRadius:9,marginTop:8}} onClick={()=>void change(false)}>{t('Save & test background alerts','சேமித்து சோதிக்கவும்')}</button>
 {enabled && <button type="button" style={{padding:12}} disabled={busy} onClick={()=>void change(true)}>{t('Unsubscribe','நிறுத்து')}</button>}
 <p role="status">{note}</p></div>;
}
