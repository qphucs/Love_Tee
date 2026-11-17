// Small Markdown renderer for the conventions of the API documentation: headings, paragraphs, lists, tables,
// fenced code, `code` and **bold**. It builds React elements (no innerHTML), so the text is never run as HTML.

const inline = (text, keyPrefix) => {
  const parts = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0;
  let match;
  let index = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    parts.push(token.startsWith('`')
      ? <code key={`${keyPrefix}-${index++}`} className="px-1 py-0.5 rounded bg-gray-100 text-pink-700 font-mono text-[0.85em] break-words">{token.slice(1, -1)}</code>
      : <strong key={`${keyPrefix}-${index++}`} className="font-semibold text-gray-900">{token.slice(2, -2)}</strong>);
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
};

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());

const Markdown = ({ text }) => {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${i}`;
    if (!line.trim()) { i++; continue; }
    if (line.startsWith('```')) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      i++;
      blocks.push(<pre key={key} className="bg-gray-900 text-gray-100 rounded-xl p-3 overflow-x-auto text-xs font-mono">{code.join('\n')}</pre>);
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const Tag = heading[1].length === 1 ? 'h3' : 'h4';
      blocks.push(<Tag key={key} className="text-sm font-bold text-gray-900 mt-2">{inline(heading[2], key)}</Tag>);
      i++;
      continue;
    }
    if (line.trim().startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(lines[i++]);
      const [head, , ...body] = rows;
      blocks.push(
        <div key={key} className="overflow-x-auto border border-gray-100 rounded-xl">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 text-gray-500"><tr>{cells(head).map((cell, c) => <th key={c} className="text-left px-3 py-2 font-semibold">{inline(cell, `${key}h${c}`)}</th>)}</tr></thead>
            <tbody>{body.map((row, r) => <tr key={r} className="border-t border-gray-100">{cells(row).map((cell, c) => <td key={c} className="px-3 py-2 align-top text-gray-600">{inline(cell, `${key}${r}${c}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*-\s+/.test(line)) {
      const items = [];
      while (i < lines.length && (/^\s*-\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (/^\s*-\s+/.test(lines[i])) items.push(lines[i].replace(/^\s*-\s+/, ''));
        else items[items.length - 1] += ` ${lines[i].trim()}`;
        i++;
      }
      blocks.push(<ul key={key} className="list-disc pl-5 space-y-1 text-sm text-gray-600">{items.map((item, n) => <li key={n}>{inline(item, `${key}-${n}`)}</li>)}</ul>);
      continue;
    }
    const paragraph = [];
    while (i < lines.length && lines[i].trim() && !/^(```|#{1,3}\s|\s*-\s|\s*\|)/.test(lines[i])) paragraph.push(lines[i++].trim());
    blocks.push(<p key={key} className="text-sm text-gray-600">{inline(paragraph.join(' '), key)}</p>);
  }
  return <div className="space-y-3 min-w-0">{blocks}</div>;
};

export default Markdown;
