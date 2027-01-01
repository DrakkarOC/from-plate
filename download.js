(() => {
  const b=document.getElementById("download"), status=document.getElementById("status"), version=document.getElementById("version"), notes=document.getElementById("notes"), p=document.getElementById("progress"), feed=document.getElementById("feed");
  const url=new URL(feed.dataset.path,document.baseURI);
  const feedStatus=document.getElementById("feed-status");
  feed.addEventListener("click",async()=>{
    try {
      await navigator.clipboard.writeText(url.href);
      feedStatus.textContent="Адрес обновлений скопирован.";
    } catch {
      feedStatus.textContent="Браузер не разрешил копирование.";
    }
  });
  let m;
  async function get(url, kind) {
    const r=await fetch(url,{redirect:"error",credentials:"omit",cache:kind==="json"?"no-store":"default"});
    if(!r.ok) throw new Error("Сервер вернул "+r.status+".");
    return kind==="json"?r.json():r.arrayBuffer();
  }
  async function digest(buffer) {
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer)), b=>b.toString(16).padStart(2,"0")).join("");
  }
  function partName(index){return "fp-"+m.version+"-"+String(index).padStart(2,"0")+".part";}
  get(url,"json").then(x=>{
    if(x.schema!==1 || x.product!=="From Plate" || !/^\d{1,4}\.\d{1,4}(?:\.\d{1,4})?$/.test(x.version) ||
       !Number.isInteger(x.archiveBytes) || x.archiveBytes<65536 || x.archiveBytes>209715200 ||
       x.parts!==Math.ceil(x.archiveBytes/12582912) || !/^[a-f0-9]{64}$/i.test(x.archiveSha256))
      throw new Error("Некорректный манифест выпуска.");
    m=x; version.textContent="Версия "+m.version+" · "+(m.archiveBytes/1048576).toFixed(1)+" МБ";
    notes.textContent=m.notes; status.textContent="Готово к загрузке."; b.disabled=false;
  }).catch(e=>{status.textContent="Не удалось проверить выпуск. "+e.message;});
  b.addEventListener("click", async()=>{
    if(!m)return;
    const all=new Uint8Array(m.archiveBytes); let offset=0;
    b.disabled=true; p.value=0; p.hidden=false;
    try {
      for(let j=1;j<=m.parts;j++) {
        status.textContent="Загружаем часть "+j+" из "+m.parts+"…";
        const data = await get(new URL(partName(j),url),"part");
        const expected=Math.min(12582912,all.length-offset);
        if(data.byteLength!==expected)throw new Error("Часть скачалась не полностью.");
        all.set(new Uint8Array(data),offset); offset+=expected; p.value=offset/all.length;
      }
      status.textContent="Проверяем архив…";
      if(await digest(all)!==m.archiveSha256.toLowerCase())throw new Error("Контрольная сумма не совпала.");
      const link=document.createElement("a");
      link.href=URL.createObjectURL(new Blob([all],{type:"application/zip"}));
      link.download="From-Plate-"+m.version+"-Windows.zip";
      link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      status.textContent="Проверенный архив передан браузеру.";
    } catch(e) {status.textContent="Загрузка не завершилась. "+e.message;}
    finally {b.disabled=false; p.hidden=true;}
  });
})();
