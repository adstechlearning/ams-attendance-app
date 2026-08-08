const DEFAULT_MENTORS={
"TTS2125":"Dr. S. Alex David","TTS3792":"Dr. B. Prabhu Shankar",
"TTS3794":"Dr. R. Madonna Arieth","TTS3708":"Dr. P. P. Devi",
"TTS3789":"Dr. M. Misba","TTS3769":"Dr. Peer Mohamed Appa M. A. Y.",
"TTS3829":"Dr. B. Sakthi Karthi Durai","TTS3709":"Dr. M. S. Saranya",
"TTS3697":"Dr. Jayanthi"
};
let mentorMap=JSON.parse(localStorage.getItem("mentorMap")||"null")||DEFAULT_MENTORS;
let studentMaster={};
let rows=[], dateCols=[], headers=[], currentReport=[], currentTitle="Attendance Report";

async function loadStudentMaster(){
  try{
    const res=await fetch("student_master.json");
    if(!res.ok)throw new Error("Student master could not be loaded");
    studentMaster=await res.json();
    const el=$("masterStatus");
    if(el)el.textContent=`Integrated student master: ${Object.keys(studentMaster).length.toLocaleString()} current students.`;
  }catch(err){
    const el=$("masterStatus");
    if(el)el.textContent="Student master unavailable; attendance-file mentor mapping will be used.";
  }
}
function normVTU(v){return String(v||"").trim().toUpperCase()}
function studentInfo(r){return studentMaster[normVTU(r["VTU Number"])]||null}
function resolvedMentor(r){
  const s=studentInfo(r);
  const id=(s?.mentorId||r["Mentor ID"]||"").trim();
  const name=mentorMap[id]||s?.mentorName||mentorMap[(r["Mentor ID"]||"").trim()]||"Mentor name not mapped";
  return {id,name,matched:!!s,student:s};
}

const $=id=>document.getElementById(id);
function parseCSV(text){
  const start=text.indexOf("S.No,");
  if(start>=0) text=text.slice(start);
  const out=[]; let row=[], field="", q=false;
  for(let i=0;i<text.length;i++){
    const c=text[i], n=text[i+1];
    if(c=='"'){
      if(q&&n=='"'){field+='"';i++;} else q=!q;
    }else if(c==','&&!q){row.push(field);field="";}
    else if((c=='\n'||c=='\r')&&!q){
      if(c=='\r'&&n=='\n')i++;
      row.push(field);field="";
      if(row.some(x=>x.trim()!==""))out.push(row);
      row=[];
    }else field+=c;
  }
  if(field||row.length){row.push(field);out.push(row)}
  return out;
}
function loadData(text){
  const matrix=parseCSV(text);
  if(matrix.length<2) throw new Error("No attendance rows found.");
  headers=matrix[0].map(x=>x.trim());
  dateCols=headers.filter(h=>/^\d{2}\/\d{2}\/\d{4}/.test(h));
  rows=matrix.slice(1).map(r=>{
    const o={}; headers.forEach((h,i)=>o[h]=(r[i]||"").trim()); return o;
  }).filter(o=>o["VTU Number"]);
  fillSelectors();
  const matched=rows.filter(r=>studentInfo(r)).length;
  $("fileStatus").textContent=`Loaded ${rows.length} students and ${dateCols.length} attendance dates. Student-master matches: ${matched}/${rows.length}.`;
}
function fillSelectors(){
  ["singleDate","startDate","endDate"].forEach(id=>{
    $(id).innerHTML=dateCols.map(d=>`<option value="${esc(d)}">${esc(d)}</option>`).join("");
  });
  if(dateCols.length)$("endDate").value=dateCols[dateCols.length-1];
  const batches=[...new Set(rows.map(r=>r.Batch).filter(Boolean))].sort();
  $("batchFilter").innerHTML='<option value="">All batches</option>'+batches.map(b=>`<option>${esc(b)}</option>`).join("");
}
function scheduledTokens(value){return String(value||"").trim().split(/\s+/).filter(t=>t&&t!=="N")}
function fullDay(value){const t=scheduledTokens(value);return t.length>0&&t.every(x=>x==="A")}
function halfDay(value){
  const t=scheduledTokens(value); if(t.length<2||t.every(x=>x==="A"))return "";
  const cut=Math.ceil(t.length/2), am=t.slice(0,cut), pm=t.slice(cut);
  const amAbsent=am.length&&am.every(x=>x==="A"), pmAbsent=pm.length&&pm.every(x=>x==="A");
  if(amAbsent&&pmAbsent)return "Full day";
  if(amAbsent)return "Morning half";
  if(pmAbsent)return "Afternoon half";
  return "";
}
function esc(s){return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]))}
function filteredRows(){const b=$("batchFilter").value;return b?rows.filter(r=>r.Batch===b):rows}
function mentorName(id){return mentorMap[id]||"Mentor name not mapped"}
function dateOnly(d){return d.split(" (")[0]}
function generate(){
  const type=$("reportType").value, data=filteredRows(); currentReport=[];
  let title="";
  if(type==="full"){
    const d=$("singleDate").value; title=`Full-Day Absentees – ${d}`;
    currentReport=data.filter(r=>fullDay(r[d])).map(r=>({...r,Finding:"Full day absent",Dates:dateOnly(d)}));
  }else if(type==="half"){
    const d=$("singleDate").value; title=`Half-Day Absentees – ${d}`;
    currentReport=data.map(r=>({...r,Finding:halfDay(r[d]),Dates:dateOnly(d)})).filter(r=>r.Finding);
  }else if(type==="continuous"){
    let a=dateCols.indexOf($("startDate").value), b=dateCols.indexOf($("endDate").value);
    if(a>b)[a,b]=[b,a]; const selected=dateCols.slice(a,b+1);
    title=`Continuous Full-Day Absentees – ${dateOnly(selected[0]||"")} to ${dateOnly(selected.at(-1)||"")}`;
    currentReport=data.filter(r=>selected.length&&selected.every(d=>fullDay(r[d])))
      .map(r=>({...r,Finding:`Absent continuously for ${selected.length} day(s)`,Dates:selected.map(dateOnly).join(", ")}));
  }else if(type==="weekly"){
    const endIdx=dateCols.indexOf($("singleDate").value);
    const startIdx=Math.max(0,endIdx-4);
    const selected=dateCols.slice(startIdx,endIdx+1);
    title=`Weekly 3-Day Continuous Absence Report – ${dateOnly(selected[0]||"")} to ${dateOnly(selected.at(-1)||"")}`;
    currentReport=data.map(r=>{
      const flags=selected.map(d=>fullDay(r[d]));
      let bestStart=-1,bestEnd=-1,curStart=-1;
      for(let i=0;i<=flags.length;i++){
        if(i<flags.length&&flags[i]){ if(curStart<0)curStart=i; }
        else if(curStart>=0){
          const runEnd=i-1, runLen=runEnd-curStart+1;
          if(runLen>=3 && (bestStart<0 || runLen>(bestEnd-bestStart+1))){bestStart=curStart;bestEnd=runEnd;}
          curStart=-1;
        }
      }
      if(bestStart<0)return null;
      const runDates=selected.slice(bestStart,bestEnd+1);
      const totalAbsent=flags.filter(Boolean).length;
      return {...r,Finding:`${runDates.length} consecutive full-day absences within last ${selected.length} dates`,Dates:runDates.map(dateOnly).join(" to "),WeeklyAbsentCount:totalAbsent,ReviewedDates:selected.map(dateOnly).join(", ")};
    }).filter(Boolean);
  }
  currentReport=currentReport.map(r=>{
    const m=resolvedMentor(r), s=m.student;
    return {...r,
      "Mentor ID":m.id, MentorName:m.name, MasterMatched:m.matched,
      MasterRegNo:s?.regNo||"", MasterYear:s?.year||"", MasterBranch:s?.branch||"",
      StudentNameResolved:s?.name||r["Student Name"]||""
    };
  });
  render(title);
}
function render(title){
  currentTitle=title||"Attendance Report";
  const count=currentReport.length;
  const mentors=new Set(currentReport.map(r=>r["Mentor ID"])).size;
  const masterMatches=currentReport.filter(r=>r.MasterMatched).length;
  $("metrics").innerHTML=`
    <div class="metric"><span>Students identified</span><b>${count}</b></div>
    <div class="metric"><span>Mentors involved</span><b>${mentors}</b></div>
    <div class="metric"><span>Master-mapped students</span><b>${masterMatches}</b></div>`;
  const cols=["S.No","VTU Number","StudentNameResolved","Batch","MasterYear","Finding","Mentor ID","MentorName"];
  const labels=["S.No.","VTU Number","Student Name","Batch","Year","Absence Type","Mentor ID","Mentor Name"];
  $("previewTable").innerHTML="<thead><tr>"+labels.map(x=>`<th>${x}</th>`).join("")+"</tr></thead><tbody>"+
    currentReport.map((r,i)=>"<tr>"+cols.map(c=>`<td>${esc(c==="S.No"?i+1:r[c])}</td>`).join("")+"</tr>").join("")+"</tbody>";
  let text=`${title}\n\n`;
  if(!count) text+="Nil – no students identified under the selected criterion.";
  else{
    text+=currentReport.map((r,i)=>`${i+1}. ${r["VTU Number"]} – ${r.StudentNameResolved} – ${r.Batch}${r.MasterYear?` – Year ${r.MasterYear}`:""} – ${r.Finding}${r.Dates?` – Continuous dates: ${r.Dates}`:""} – Mentor: ${r.MentorName} (${r["Mentor ID"]})`).join("\n");
    const grouped={};
    currentReport.forEach(r=>{const k=`${r.MentorName} (${r["Mentor ID"]})`; (grouped[k]??=[]).push(r)});
    text+="\n\nMENTOR-WISE LIST\n";
    Object.entries(grouped).forEach(([m,list])=>{
      text+=`\n${m} – ${list.length} student(s)\n`;
      text+=list.map((r,i)=>`${i+1}. ${r["VTU Number"]} – ${r.StudentNameResolved} – ${r.Finding}${r.Dates?` – ${r.Dates}`:""}`).join("\n")+"\n";
    });
  }
  $("reportText").value=text;
}


// ----- Native .docx export (dependency-free ZIP/OOXML writer) -----
function xmlEscape(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&apos;"}[c]))}
function safeFileName(v){return String(v||"Attendance_Report").replace(/[\\/:*?"<>|]+/g,"_").replace(/\s+/g,"_").slice(0,90)}
function u16(n){return [n&255,(n>>>8)&255]}
function u32(n){return [n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255]}
const CRC_TABLE=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);t[n]=c>>>0}return t})();
function crc32(bytes){let c=0xFFFFFFFF;for(const b of bytes)c=CRC_TABLE[(c^b)&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function dosDateTime(d=new Date()){
  const year=Math.max(1980,d.getFullYear());
  return {time:((d.getHours()&31)<<11)|((d.getMinutes()&63)<<5)|((Math.floor(d.getSeconds()/2))&31), date:(((year-1980)&127)<<9)|(((d.getMonth()+1)&15)<<5)|(d.getDate()&31)};
}
function makeZip(files){
  const enc=new TextEncoder(), chunks=[], central=[]; let offset=0; const dt=dosDateTime();
  for(const f of files){
    const name=enc.encode(f.name), data=typeof f.data==="string"?enc.encode(f.data):f.data, crc=crc32(data);
    const local=new Uint8Array([80,75,3,4,...u16(20),...u16(0x0800),...u16(0),...u16(dt.time),...u16(dt.date),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...name]);
    chunks.push(local,data);
    const cent=new Uint8Array([80,75,1,2,...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(dt.time),...u16(dt.date),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset),...name]);
    central.push(cent); offset+=local.length+data.length;
  }
  const centralSize=central.reduce((a,b)=>a+b.length,0), centralOffset=offset;
  const end=new Uint8Array([80,75,5,6,...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(centralSize),...u32(centralOffset),...u16(0)]);
  const total=chunks.reduce((a,b)=>a+b.length,0)+centralSize+end.length, out=new Uint8Array(total); let pos=0;
  for(const c of [...chunks,...central,end]){out.set(c,pos);pos+=c.length} return out;
}
function wText(text,bold=false,size=20){
  return `<w:r><w:rPr>${bold?'<w:b/>':''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`;
}
function wPara(text,bold=false,size=20,center=false){return `<w:p><w:pPr>${center?'<w:jc w:val="center"/>':''}</w:pPr>${wText(text,bold,size)}</w:p>`}
function wCell(text,bold=false){return `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/><w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>${wPara(text,bold,18,false)}</w:tc>`}
function buildDocxDocument(){
  const count=currentReport.length, mentorGroups={};
  currentReport.forEach(r=>{const k=`${r.MentorName} (${r["Mentor ID"]})`; (mentorGroups[k]??=[]).push(r)});
  const header=["S.No.","VTU Number","Student Name","Batch","Year","Absence Type / Dates","Mentor ID","Mentor Name"];
  const tableRows=[`<w:tr>${header.map(h=>wCell(h,true)).join("")}</w:tr>`];
  currentReport.forEach((r,i)=>{
    const absence=`${r.Finding||""}${r.Dates?` – ${r.Dates}`:""}`;
    const vals=[i+1,r["VTU Number"]||"",r.StudentNameResolved||r["Student Name"]||"",r.Batch||"",r.MasterYear||"",absence,r["Mentor ID"]||"",r.MentorName||""];
    tableRows.push(`<w:tr>${vals.map(v=>wCell(v,false)).join("")}</w:tr>`);
  });
  let body=wPara("DEPARTMENT OF ARTIFICIAL INTELLIGENCE AND MACHINE LEARNING",true,24,true)+wPara(currentTitle,true,28,true)+wPara(`Students identified: ${count}    |    Mentors involved: ${Object.keys(mentorGroups).length}`,true,20,false);
  if(count){
    body+=`<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="B7C9E2"/><w:left w:val="single" w:sz="4" w:color="B7C9E2"/><w:bottom w:val="single" w:sz="4" w:color="B7C9E2"/><w:right w:val="single" w:sz="4" w:color="B7C9E2"/><w:insideH w:val="single" w:sz="4" w:color="D9E2F3"/><w:insideV w:val="single" w:sz="4" w:color="D9E2F3"/></w:tblBorders></w:tblPr>${tableRows.join("")}</w:tbl>`;
    body+=wPara("Mentor-wise Summary",true,24,false);
    Object.entries(mentorGroups).forEach(([mentor,list])=>{
      body+=wPara(`${mentor} – ${list.length} student(s)`,true,20,false);
      list.forEach((r,i)=>body+=wPara(`${i+1}. ${r["VTU Number"]} – ${r.StudentNameResolved||r["Student Name"]||""} – ${r.Finding||""}${r.Dates?` – ${r.Dates}`:""}`,false,18,false));
    });
  }else body+=wPara("Nil – no students identified under the selected criterion.",false,20,false);
  body+='<w:sectPr><w:pgSz w:w="16840" w:h="11900" w:orient="landscape"/><w:pgMar w:top="720" w:right="540" w:bottom="720" w:left="540" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
}
async function downloadWord(){
  if(!$('reportText').value)return alert('Generate a report first.');
  try{
    const files=[
      {name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'},
      {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'},
      {name:'word/document.xml',data:buildDocxDocument()},
      {name:'docProps/core.xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEscape(currentTitle)}</dc:title><dc:creator>AIML Attendance Report Generator</dc:creator><cp:lastModifiedBy>AIML Attendance Report Generator</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created></cp:coreProperties>`}
    ];
    const zip=makeZip(files), blob=new Blob([zip],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`${safeFileName(currentTitle)}.docx`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }catch(err){console.error(err);alert('Could not create the Word file: '+err.message)}
}

async function copyReport(){
  const t=$("reportText").value;if(!t)return alert("Generate a report first.");
  await navigator.clipboard.writeText(t); alert("Report copied.");
}
async function shareReport(){
  const t=$("reportText").value;if(!t)return alert("Generate a report first.");
  if(navigator.share) await navigator.share({title:"Attendance Report",text:t});
  else copyReport();
}
function renderMentors(){
  $("mentorList").innerHTML="";
  Object.entries(mentorMap).sort().forEach(([id,name])=>addMentorRow(id,name));
}
function addMentorRow(id="",name=""){
  const div=document.createElement("div");div.className="mentor-row";
  div.innerHTML=`<input class="mid" placeholder="Mentor ID" value="${esc(id)}"><input class="mname" placeholder="Mentor name" value="${esc(name)}"><button class="danger">Remove</button>`;
  div.querySelector("button").onclick=()=>div.remove();$("mentorList").appendChild(div);
}
function saveMentors(){
  const map={};
  document.querySelectorAll(".mentor-row").forEach(r=>{
    const id=r.querySelector(".mid").value.trim(), n=r.querySelector(".mname").value.trim();
    if(id)map[id]=n||"Mentor name not mapped";
  });
  mentorMap=map;localStorage.setItem("mentorMap",JSON.stringify(map));alert("Mentor mapping saved.");
}
$("fileInput").addEventListener("change",async e=>{
  try{loadData(await e.target.files[0].text());generate()}catch(err){$("fileStatus").textContent="Error: "+err.message}
});
$("reportType").addEventListener("change",()=>{
  const t=$("reportType").value, c=t==="continuous", w=t==="weekly";
  $("singleDate").parentElement.style.display=c?"none":"block";
  $("singleDateLabel").textContent=w?"Week ending / latest attendance date":"Date";
  $("startWrap").style.display=c?"block":"none";$("endWrap").style.display=c?"block":"none";
});
$("generateBtn").onclick=generate;$("copyBtn").onclick=copyReport;$("shareBtn").onclick=shareReport;$("wordBtn").onclick=downloadWord;
$("addMentor").onclick=()=>addMentorRow();$("saveMentors").onclick=saveMentors;
loadStudentMaster();
renderMentors();
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js");
