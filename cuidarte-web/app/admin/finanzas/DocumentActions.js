'use client';
import { useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import Button from '@/components/Button';
import { downloadDocument, fetchDocument } from '@/lib/api';

export default function DocumentActions({path,query='',name,print=false,excel=true,document:report=false}) {
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  async function run(kind) {
    if (busy) return;
    const ext=kind==='print'?'pdf':kind;
    const endpoint=path+'/'+(report?'documento':ext)+query;
    setBusy(kind);setError('');
    try {
      if (kind!=='print') return await downloadDocument(endpoint,name+'.'+ext);
      const response=await fetchDocument(endpoint);
      const url=URL.createObjectURL(await response.blob());
      const frame=document.createElement('iframe');
      frame.title='Imprimir documento';
      frame.style.cssText='position:fixed;width:1px;height:1px;opacity:0;bottom:0;border:0';
      frame.onload=()=>{try {frame.contentWindow.focus();frame.contentWindow.print();}catch {setError('Descargá el PDF para imprimirlo.');}};
      frame.src=url;
      document.body.append(frame);
      window.setTimeout(()=>{frame.remove();URL.revokeObjectURL(url);},120000);
    } catch(e){setError(e.message);} finally {setBusy('');}
  }
  return <>
    <Button icon={FileText} variant="document" appearance="soft" size="sm" busy={busy==='pdf'} onClick={()=>run('pdf')}>PDF</Button>
    {excel && <Button icon={FileSpreadsheet} variant="success" appearance="soft" size="sm" busy={busy==='xlsx'} onClick={()=>run('xlsx')}>Excel</Button>}
    {print && <Button icon={Printer} variant="document" appearance="soft" size="sm" busy={busy==='print'} onClick={()=>run('print')}>Imprimir</Button>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </>;
}
