import { Fragment,lazy,Suspense } from 'react';
import {CodeSample} from './CodeSample.jsx';
const MathText=lazy(()=>import('../learning/MathText.jsx'));

function renderInline(text) {
  if (!text) return null;
  // Match **bold**, `code`, or *italic* cleanly without raw markdown leaking
  const tokens = [];
  const pattern = /(\$\$[^$\n]+\$\$|\\\([^\n]*?\\\)|\\\[[^\n]*?\\\]|\$(?!\s)[^$\n]*?[^\s$]\$|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(<Fragment key={key++}>{text.slice(lastIndex, match.index)}</Fragment>);
    }
    const token = match[0];
    if(token.startsWith('$')||token.startsWith('\\')){
      const paired=token.startsWith('$$')||token.startsWith('\\');
      const value=token.slice(paired?2:1,paired?-2:-1).trim();
      const display=token.startsWith('$$')||token.startsWith('\\[')||value.length>22&&/[=<>]|\\(?:frac|sum|int|implies|Rightarrow)/.test(value);
      if(display&&/^[.,]/.test(text.slice(pattern.lastIndex)))pattern.lastIndex++;
      tokens.push(<Suspense key={key++} fallback={token}><MathText value={value} display={display}/></Suspense>);
    }else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="ai-inline-bold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code key={key++} className="ai-inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(<em key={key++}>{token.slice(1, -1)}</em>);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(<Fragment key={key}>{text.slice(lastIndex)}</Fragment>);
  }
  return tokens;
}

export function MarkdownText({ content }) {
  if (!content || typeof content !== 'string') return null;

  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i += 1;
      continue;
    }

    if(line.startsWith('```')){
      const code=[];
      i++;
      while(i<lines.length&&!lines[i].trim().startsWith('```'))code.push(lines[i++]);
      i++;
      blocks.push({type:'code',info:line.slice(3).trim(),text:code.join('\n')});
      continue;
    }
    if(line.startsWith('|') && /^\|[ :|-]+\|/.test(lines[i+1]||'')){
      const rows=[];
      while(i<lines.length&&lines[i].trim().startsWith('|'))rows.push(lines[i++].trim().split('|').slice(1,-1));
      rows.splice(1,1);
      blocks.push({type:'table',rows});
      continue;
    }
    // Headings (### Title)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ type: 'heading', text: headingMatch[2] });
      i += 1;
      continue;
    }

    // Numbered list group (1. Step ...)
    if (/^\d+[.)]\s+/.test(line)) {
      const items = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const m = cur.match(/^(\d+)[.)]\s+(.+)$/);
        if (!m) break;
        items.push({ num: m[1], text: m[2] });
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Bulleted list group (- item or * item)
    if (/^[-•*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const m = cur.match(/^[-•*]\s+(.+)$/);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Paragraph (gather contiguous plain lines)
    const paraLines = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if ((paraLines.length && /^(\||```)/.test(cur)) || !cur || /^(#{1,3})\s+/.test(cur) || /^\d+[.)]\s+/.test(cur) || /^[-•*]\s+/.test(cur)) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    blocks.push({ type: 'p', text: paraLines.join('\n') });
  }

  return (
    <div className="ai-prose">
      {blocks.map((block, idx) => {
        if(block.type==='code')return <CodeSample key={idx} info={block.info} text={block.text}/>;
        if(block.type==='table')return <div className="learn-table" key={idx}><table><tbody>{block.rows.map((row,i)=>
          <tr key={i}>{row.map((value,j)=>i?<td key={j}>{renderInline(value)}</td>:<th key={j}>{value}</th>)}</tr>)}</tbody></table></div>;
        if (block.type === 'heading') {
          return (
            <h4 key={idx} className="ai-prose-heading">
              {renderInline(block.text)}
            </h4>
          );
        }
        if (block.type === 'ol') {
          return (
            <details key={idx} open><summary>Steps</summary><ol className="ai-prose-steps">
              {block.items.map((item, j) => (
                <li key={j} className="ai-prose-step">
                  <span className="ai-step-badge">{item.num}</span>
                  <div className="ai-step-body">{renderInline(item.text)}</div>
                </li>
              ))}
            </ol></details>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="ai-prose-list">
              {block.items.map((item, j) => (
                <li key={j} className="ai-prose-list-item">
                  <span className="ai-bullet-dot" aria-hidden="true" />
                  <div className="ai-step-body">{renderInline(item)}</div>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx} className="ai-prose-p">
            {block.text.split('\n').map((line,j)=><Fragment key={j}>{j>0&&<br/>}{renderInline(line)}</Fragment>)}
          </p>
        );
      })}
    </div>
  );
}
