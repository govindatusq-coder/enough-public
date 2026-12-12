// One sentence broken over several lines ("List of ideas of things⏎For Christmas that⏎I can then send to me wife"): a return
// pressed mid-sentence, or a phone wrapping dictation. Joined back into one before anything reads it. A line that ends a
// thought ("Milk, eggs, bread⏎Call the dentist") or a bulleted list is left alone.
const DANGLING=/\b(?:that|which|who|to|for|of|and|or|but|so|the|a|an|my|me|our|i|can|could|will|would|should|with|then|if|when|about|on|in|at|from|by|is|are|was|need|needs|want|wants|some|any|this|these|those|his|her|their)$/i;
const CARRY_ON=/^(?:for|that|which|who|to|and|or|but|so|then|with|because|about|of|from|by|i can|i could|i will|i’ll|i'll)\b/i;
const BULLET=/^\s*(?:[-–—•*·>]|\(?\d{1,2}[.)])\s*/;
export function joinBrokenLines(text:string):string{
 const lines=text.split(/\n/);if(lines.length<2)return text;
 const out:string[]=[];
 for(const raw of lines){const l=raw.trim();const prev=out.length?out[out.length-1]:null;
  if(prev!==null&&l&&prev.trim()&&!BULLET.test(l)&&!BULLET.test(prev)&&!/[.!?:;,]$/.test(prev.trim())&&!/[,;]/.test(prev)&&!/[,;]/.test(l)
   &&(DANGLING.test(prev.trim())||CARRY_ON.test(l))){
   // Only a joining word loses the capital the phone gave it ("For Christmas" -> "for Christmas"); names and "I" keep theirs.
   out[out.length-1]=`${prev.trim()} ${CARRY_ON.test(l)&&!/^I\b/.test(l)?l.charAt(0).toLowerCase()+l.slice(1):l}`;continue;}
  out.push(raw);
 }
 return out.join('\n');
}
