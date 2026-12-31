// G already starts or stops route following. Keep voice on the key left of 1.
export const TALK_CODE='Backquote';
export const TALK_LABEL='`';

export function holdToTalk(event,voice){
  if(event.code!==TALK_CODE||!voice?.pttReady||event.isComposing||
    event.target.tagName==='INPUT'||event.target.tagName==='TEXTAREA'||
    event.target.isContentEditable)return false;
  event.preventDefault();
  if(!event.repeat)voice.setPtt(true);
  return true
}
