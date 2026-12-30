export type QuestionImage={blob:Blob,preview:string,name:string};
export async function prepareQuestionImage(file:File):Promise<QuestionImage>{
 if(!file.type.startsWith("image/"))throw new Error("Valitse kuvatiedosto (esim. JPG, PNG tai WebP).");
 if(file.size>35*1024*1024)throw new Error("Kuvatiedosto on liian suuri (enintään 35 Mt).");
 const source=URL.createObjectURL(file);
 try{
  const img=new Image();
  img.src=source;
  await img.decode().catch(()=>{throw new Error("Kuvaa ei voitu avata. Kokeile JPG-, PNG- tai WebP-tiedostoa.")});
  if(!img.naturalWidth||!img.naturalHeight)throw new Error("Kuva on tyhjä.");
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Kuvan käsittely ei onnistu tässä selaimessa.");
  for(const [max,quality] of [[1600,.86],[1450,.75],[1150,.72],[900,.66],[700,.6]]){
   const ratio=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));
   canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
   ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
   if(blob&&blob.type==="image/jpeg"&&blob.size<=400_000)return {blob,preview:URL.createObjectURL(blob),name:file.name};
  }
  throw new Error("Kuvaa ei voitu pienentää riittävästi.");
 }finally{URL.revokeObjectURL(source)}
}
