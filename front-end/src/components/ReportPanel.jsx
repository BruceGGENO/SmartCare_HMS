import React, {useEffect,useState} from 'react';
import api from '../services/api';
import ErrorState from './ui/ErrorState';
import {getApiErrorMessage} from '../utils/apiError';
export default function ReportPanel({endpoint,days,children}) {
 const [revision,setRevision]=useState(0);
 const [state,setState]=useState({loading:true});
 useEffect(()=>{const controller=new AbortController();setState({loading:true});
 api.get(endpoint,{signal:controller.signal,params:days===undefined?{}:{days}}).then(({data})=>{if(!controller.signal.aborted)setState({data,at:new Date()});}).catch(error=>{if(!controller.signal.aborted)setState({error:getApiErrorMessage(error)});});
 return ()=>controller.abort();},[endpoint,days,revision]);
 return <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"><div className="flex flex-wrap justify-between gap-2 text-sm text-slate-500"><span>{state.at?`Retrieved ${state.at.toLocaleString('en-RW',{timeZone:'Africa/Kigali'})} (Kigali)`:'Live API report'}</span><button type="button" className="text-brand-700 font-semibold" onClick={()=>setRevision(v=>v+1)}>Refresh</button></div>{state.loading?<p role="status">Loading report…</p>:state.error?<ErrorState message={state.error} onRetry={()=>setRevision(v=>v+1)}/>:children(state.data)}</section>;
}
export function downloadCsv(filename,rows){const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const text=rows.map(row=>row.map(cell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
