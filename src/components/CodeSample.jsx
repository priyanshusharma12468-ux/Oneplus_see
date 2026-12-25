import {useState} from 'react';

// Highlight as text nodes. Download as text, even for executable languages.
const tokens=/(\/\/.*|#.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:const|var|let|function|return|class|if|else|async|await|for|while|import|from|def|in|try|catch|except|new|public|static|void|int|export|true|false|null|select|where|join)\b|\b\d+(?:\.\d+)?\b)/gi;
function highlight(line){
  if(line.length>500)return line;
  return line.split(tokens).map((part,i)=>i%2
    ?<span key={i} className={/^[/#]/.test(part)?'comment':/^['"\d]/.test(part)?'literal':'keyword'}>{part}</span>
    :part);
}
export function CodeSample({text,info}){
  const [status,setStatus]=useState('');
  const [language,file]=info.split(/\s+/,2);
  const name=/^[\w.-]{1,64}$/.test(file||'')?file:'';
  function download(){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));
    link.download=(name||'snippet')+'.txt';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  return <details open className="response-code">
    <summary>{language.slice(0,24)||'Code'} {name}</summary>
    <div>
      <button onClick={async()=>{try{await navigator.clipboard.writeText(text);setStatus('Copied');}catch{setStatus('Select the code to copy it.');}}}>Copy code</button>
      <button onClick={download}>Download</button><small role="status">{status}</small>
    </div>
    <pre tabIndex={0} dir="ltr"><code>{text.split('\n').map((line,i)=>
      <span key={i} className="code-row"><span aria-hidden="true">{i+1}</span>{i<180?highlight(line):line}{'\n'}</span>)}</code></pre>
  </details>;
}
