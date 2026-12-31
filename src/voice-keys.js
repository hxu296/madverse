// G already starts or stops route following, and M opens the campus map.
// Keep the mic toggle on the backquote key left of 1.
export const MIC_CODE='Backquote';
export const MIC_LABEL='`';

export function toggleMicKey(event,voice){
  if(event.code!==MIC_CODE||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.isComposing||
    event.target?.tagName==='INPUT'||event.target?.tagName==='TEXTAREA'||
    event.target?.tagName==='SELECT'||event.target?.isContentEditable)return false;
  if(!voice?.active||(voice.room?.public&&voice.room.voiceSupported===false))return false;
  event.preventDefault();
  if(!event.repeat)voice.toggle?.();
  return true
}
