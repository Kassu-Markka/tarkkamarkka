export type ImportedQuestion={title:string,answer:number,unit:string};
export function parseQuestionFile(text:string):ImportedQuestion[]{
 let data:unknown;
 try{data=JSON.parse(text.replace(/^\uFEFF/,""))}catch{throw new Error("Tiedosto ei ole kelvollista JSON-muotoa.");}
 if(!Array.isArray(data)||data.length<1||data.length>100)throw new Error("Tiedostossa täytyy olla 1–100 kysymystä.");
 return data.map((item,i)=>{
  if(item===null||typeof item!=="object"||Array.isArray(item))throw new Error("Virhe kysymyksessä "+(i+1)+".");
  const {title,answer,unit}=item as Record<string,unknown>;
  if(typeof title!=="string"||!title.trim()||title.trim().length>180||typeof answer!=="number"||!Number.isFinite(answer)||Math.abs(answer)>1e15||typeof unit!=="string"||unit.trim().length>25)throw new Error("Tarkista kysymyksen "+(i+1)+" teksti, vastaus ja yksikkö.");
  return {title:title.trim(),answer,unit:unit.trim()};
 });
}
