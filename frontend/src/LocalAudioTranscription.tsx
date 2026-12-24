import React, {useState} from 'react';
import {apiFetch} from './api';
export default function LocalAudioTranscription(){
 const [file,setFile]=useState<File|null>(null);
 const [language,setLanguage]=useState('auto');
 const [busy,setBusy]=useState(false);
 const [result,setResult]=useState('');
 // KAVAL_TRANSCRIPTION_STOP_FIX
 const active=React.useRef<AbortController|null>(null);
 const stop=()=>{active.current?.abort();active.current=null;setBusy(false);setResult('Transcription request cancelled.');};
 React.useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
 const run=async()=>{if(!file||active.current)return;const controller=new AbortController();active.current=controller;setBusy(true);setResult('');try{const body=new FormData();body.append('file',file);body.append('language',language);const r=await apiFetch<{text:string}>('/api/advanced/voice/transcribe',{method:'POST',body,signal:controller.signal});if(active.current===controller)setResult(r.text);}catch(e){if(active.current===controller)setResult(e instanceof Error?e.message:'Transcription failed');}finally{if(active.current===controller){active.current=null;setBusy(false);}}};
 return <section className='rounded-xl border border-line p-5 space-y-4 mt-4'><h2 className='text-lg font-bold'>Local AI Audio Transcription</h2><p>English and Tamil. Officer verification required.</p><input type='file' accept='.wav,.mp3,.webm,.m4a,.ogg' onChange={e=>setFile(e.target.files?.[0]??null)}/><select value={language} onChange={e=>setLanguage(e.target.value)}><option value='auto'>Automatic</option><option value='en'>English</option><option value='ta'>Tamil</option></select><button className='rounded-lg bg-[#590014] text-[#FFD700] px-4 py-2' disabled={busy||!file} onClick={run}>{busy?'Transcribing...':'Transcribe Audio'}</button><button type="button" onClick={stop} disabled={!busy} className="ml-2 rounded-lg border border-line px-4 py-2 disabled:opacity-50">Stop Transcription</button><pre className='whitespace-pre-wrap'>{result}</pre></section>;
}
