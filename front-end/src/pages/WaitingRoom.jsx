import React from 'react';
import Workspace from '../components/ContractWorkspace';
const f=(key,type='text',optional=false)=>({key,type,optional});
const a=(label,permission,path,fields=[],when,body,method)=>({label,permission,path,fields,when,body,method});
const sections=[{key:'queue',title:'Queue',permission:'waiting.read',path:'/waiting/queue',query:'station',id:'appointmentId',columns:['appointmentId','patientName','doctorName','department','queueStation','status','queueEnteredAtUtc','calledAtUtc'],actions:[a('Enter queue','waiting.manage',r=>`/waiting/appointments/${r.appointmentId}/enter`,[f('station')],r=>r.status==='CheckedIn'),a('Call patient','waiting.manage',r=>`/waiting/appointments/${r.appointmentId}/call`,[],r=>['CheckedIn','InQueue'].includes(r.status))]}];
export default function WaitingRoom(){return <Workspace title="Waiting Room" description="Live checked-in patient queue" notice="Patients must first check in through Appointments. Historical heatmaps and analytics are not available." sections={sections}/>}
