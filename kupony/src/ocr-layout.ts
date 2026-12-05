interface Box { x0: number; y0: number; x1: number; y1: number }
export interface TextLine { text: string; bbox: Box }
interface TextBlock { paragraphs: { lines: TextLine[] }[] }

/** Sparse OCR can emit right-hand fragments before the left-hand half of a line. */
export function orderedOcrText(blocks: TextBlock[] | null, fallback: string): string {
  const lines = (blocks || []).flatMap(block => block.paragraphs.flatMap(p => p.lines))
    .filter(line => line.text.trim() && line.bbox.y1 > line.bbox.y0 && line.bbox.x1 > line.bbox.x0)
    .sort((a,b) => a.bbox.y0-b.bbox.y0 || a.bbox.x0-b.bbox.x0);
  if (!lines.length) return fallback;
  const groups: {parts: TextLine[]; middle: number; height: number}[] = [];
  for (const line of lines) {
    const {bbox} = line, height=bbox.y1-bbox.y0, middle=(bbox.y0+bbox.y1)/2;
    const group = groups.find(g => {
      if (height/g.height > 2 || g.height/height > 2) return false;
      const overlap = Math.min(bbox.y1,g.middle+g.height/2)-Math.max(bbox.y0,g.middle-g.height/2);
      if (overlap < Math.min(height,g.height)*.65) return false;
      return g.parts.every(p => Math.min(p.bbox.x1,bbox.x1)-Math.max(p.bbox.x0,bbox.x0) <= 0);
    });
    if (!group) groups.push({parts:[line],middle,height});
    else {
      const n=group.parts.length;
      group.middle=(group.middle*n+middle)/(n+1); group.height=(group.height*n+height)/(n+1);
      group.parts.push(line);
    }
  }
  return groups.sort((a,b) => a.middle-b.middle).map(g => g.parts.sort((a,b) => a.bbox.x0-b.bbox.x0).map(p => p.text.trim().replace(/\s+/g,' ')).join(' ')).join('\n');
}
