import { useState, useRef, useCallback } from "react";

const MISTRAL_API_KEY = "YOUR_MISTRAL_API_KEY_HERE"; // 🔑 Replace with your key

const SUPPORTED = ["pdf","ppt","pptx","jpg","jpeg","png","bmp","gif","webp","tiff","tif"];

const TYPE_META = {
  pdf:  { label:"PDF",  color:"#A32D2D", bg:"#FCEBEB", icon:"📄" },
  ppt:  { label:"PPT",  color:"#854F0B", bg:"#FAEEDA", icon:"📊" },
  pptx: { label:"PPTX", color:"#854F0B", bg:"#FAEEDA", icon:"📊" },
  jpg:  { label:"IMG",  color:"#0F6E56", bg:"#E1F5EE", icon:"🖼️" },
  jpeg: { label:"IMG",  color:"#0F6E56", bg:"#E1F5EE", icon:"🖼️" },
  png:  { label:"IMG",  color:"#0F6E56", bg:"#E1F5EE", icon:"🖼️" },
  bmp:  { label:"IMG",  color:"#0F6E56", bg:"#E1F5EE", icon:"🖼️" },
  gif:  { label:"IMG",  color:"#0F6E56", bg:"#E1F5EE", icon:"🖼️" },
  webp: { label:"IMG",  color:"#0F6E56", bg:"#E1F5EE", icon:"🖼️" },
  tiff: { label:"IMG",  color:"#0F6E56", bg:"#E1F5EE", icon:"🖼️" },
  tif:  { label:"IMG",  color:"#0F6E56", bg:"#E1F5EE", icon:"🖼️" },
};

function getExt(name) { return name.split(".").pop().toLowerCase(); }
function fmtSize(b) {
  if (b < 1024) return b + " B";
  if (b < 1024*1024) return (b/1024).toFixed(1)+" KB";
  return (b/(1024*1024)).toFixed(1)+" MB";
}

// Convert file to base64
function toBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(",")[1]);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

// Convert image file to base64 data URL for preview
function toDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

async function analyzeWithMistral(file) {
  const ext = getExt(file.name);
  const isImage = ["jpg","jpeg","png","bmp","gif","webp"].includes(ext);

  let messages;

  if (isImage) {
    const b64 = await toBase64(file);
    const mimeMap = { jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", gif:"image/gif", webp:"image/webp", bmp:"image/bmp" };
    const mime = mimeMap[ext] || "image/jpeg";
    messages = [{
      role: "user",
      content: [
        {
          type: "image_url",
          image_url: { url: `data:${mime};base64,${b64}` }
        },
        {
          type: "text",
          text: `This is a screenshot or photo of a student's notes or academic material. 
Please respond with ONLY a JSON object (no markdown, no backticks):
{
  "smartName": "short 3-6 word title describing the subject/topic",
  "subject": "subject area (e.g. Physics, Math, CS, Biology...)",
  "summary": "1-2 sentence description of the content",
  "topics": ["topic1", "topic2", "topic3"]
}`
        }
      ]
    }];
  } else {
    // For PDF/PPT we can't send binary, so just use filename heuristic + ask Mistral to guess
    messages = [{
      role: "user",
      content: `I have a student notes file named: "${file.name}" (${fmtSize(file.size)}, type: ${ext.toUpperCase()}).
Based on the filename, please guess the subject/topic and respond with ONLY a JSON object (no markdown, no backticks):
{
  "smartName": "short 3-6 word title describing the subject/topic",
  "subject": "subject area (e.g. Physics, Math, CS, Biology...)",
  "summary": "1-2 sentence description based on filename clues",
  "topics": ["topic1", "topic2"]
}`
    }];
  }

  const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${MISTRAL_API_KEY}`
    },
    body: JSON.stringify({
      model: isImage ? "pixtral-12b-2409" : "mistral-small-latest",
      max_tokens: 300,
      messages
    })
  });

  if (!res.ok) throw new Error(`Mistral API error: ${res.status}`);
  const data = await res.json();
  const text = data.choices[0].message.content.trim();
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

export default function NotesMerger() {
  const [files, setFiles] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [dragIdx, setDragIdx] = useState(null);
  const [overIdx, setOverIdx] = useState(null);
  const [mergeStatus, setMergeStatus] = useState(null);
  const fileInput = useRef();

  const addFiles = useCallback(async (newFiles) => {
    const valid = [...newFiles].filter(f => SUPPORTED.includes(getExt(f.name)));
    const invalid = [...newFiles].filter(f => !SUPPORTED.includes(getExt(f.name)));
    if (invalid.length) setMergeStatus({ type:"warn", msg:`Skipped ${invalid.length} unsupported file(s).` });

    const entries = await Promise.all(valid.map(async (f) => {
      let preview = null;
      const ext = getExt(f.name);
      if (["jpg","jpeg","png","gif","webp","bmp"].includes(ext)) {
        preview = await toDataURL(f);
      }
      return {
        id: Math.random().toString(36).slice(2),
        file: f,
        ext,
        preview,
        status: "idle", // idle | analyzing | done | error
        analysis: null,
        error: null,
      };
    }));

    setFiles(prev => [...prev, ...entries]);
  }, []);

  const analyzeFile = async (id) => {
    setFiles(prev => prev.map(f => f.id===id ? {...f, status:"analyzing"} : f));
    const entry = files.find(f => f.id===id);
    if (!entry) return;
    try {
      const analysis = await analyzeWithMistral(entry.file);
      setFiles(prev => prev.map(f => f.id===id ? {...f, status:"done", analysis} : f));
    } catch(e) {
      setFiles(prev => prev.map(f => f.id===id ? {...f, status:"error", error:e.message} : f));
    }
  };

  const analyzeAll = async () => {
    const toAnalyze = files.filter(f => f.status==="idle");
    for (const f of toAnalyze) await analyzeFile(f.id);
  };

  const removeFile = (id) => setFiles(prev => prev.filter(f => f.id!==id));

  const moveUp = (idx) => {
    if (idx===0) return;
    setFiles(prev => { const a=[...prev]; [a[idx-1],a[idx]]=[a[idx],a[idx-1]]; return a; });
  };
  const moveDown = (idx) => {
    setFiles(prev => { if(idx===prev.length-1)return prev; const a=[...prev]; [a[idx],a[idx+1]]=[a[idx+1],a[idx]]; return a; });
  };

  const onDrop = (e) => {
    e.preventDefault(); setDragOver(false);
    addFiles(e.dataTransfer.files);
  };

  const handleMergeInfo = () => {
    const list = files.map((f,i) => {
      const name = f.analysis?.smartName || f.file.name;
      return `${i+1}. ${name} (${f.ext.toUpperCase()})`;
    }).join("\n");
    setMergeStatus({
      type:"info",
      msg:`Ready to merge ${files.length} file(s):\n${list}\n\nTo actually merge, run merge_to_pdf.py with these files in order.`
    });
  };

  const totalAnalyzed = files.filter(f=>f.status==="done").length;
  const allAnalyzed = files.length>0 && totalAnalyzed===files.length;

  return (
    <div style={{fontFamily:"system-ui,sans-serif", maxWidth:740, margin:"0 auto", padding:"1.5rem 1rem", minHeight:"100vh", background:"#FAFAF9"}}>

      {/* Header */}
      <div style={{marginBottom:"1.5rem"}}>
        <h1 style={{fontSize:22, fontWeight:600, margin:"0 0 4px", color:"#1a1a18"}}>📚 Smart Notes Merger</h1>
        <p style={{fontSize:14, color:"#888780", margin:0}}>Upload PDFs, PPTs & screenshots — Mistral AI identifies topics, then merge into one PDF</p>
      </div>

      {/* Drop Zone */}
      <div
        onClick={() => fileInput.current.click()}
        onDragOver={e=>{e.preventDefault();setDragOver(true)}}
        onDragLeave={()=>setDragOver(false)}
        onDrop={onDrop}
        style={{
          border: `2px dashed ${dragOver?"#378ADD":"#B4B2A9"}`,
          borderRadius:12, padding:"2rem 1rem", textAlign:"center",
          cursor:"pointer", background: dragOver?"#E6F1FB":"#fff",
          transition:"all 0.15s", marginBottom:"1.25rem"
        }}
      >
        <div style={{fontSize:32, marginBottom:8}}>⬆️</div>
        <p style={{margin:"0 0 4px", fontWeight:500, fontSize:15, color:"#2C2C2A"}}>Drop files here or click to browse</p>
        <p style={{margin:0, fontSize:12, color:"#888780"}}>PDF · PPT · PPTX · JPG · PNG · WEBP · TIFF</p>
        <input ref={fileInput} type="file" multiple style={{display:"none"}}
          accept=".pdf,.ppt,.pptx,.jpg,.jpeg,.png,.bmp,.gif,.webp,.tiff,.tif"
          onChange={e=>{ addFiles(e.target.files); e.target.value=""; }} />
      </div>

      {/* File List */}
      {files.length > 0 && (
        <>
          <div style={{display:"flex", alignItems:"center", gap:10, marginBottom:10}}>
            <span style={{fontSize:14, color:"#444441", fontWeight:500}}>{files.length} file{files.length!==1?"s":""}</span>
            {totalAnalyzed > 0 && <span style={{fontSize:12, color:"#0F6E56", background:"#E1F5EE", padding:"2px 10px", borderRadius:99}}>{totalAnalyzed} analyzed</span>}
            <div style={{marginLeft:"auto", display:"flex", gap:8}}>
              {files.some(f=>f.status==="idle") && (
                <button onClick={analyzeAll} style={{
                  background:"#185FA5", color:"#fff", border:"none", borderRadius:8,
                  padding:"7px 16px", fontSize:13, fontWeight:500, cursor:"pointer"
                }}>✨ Analyze All with Mistral</button>
              )}
              <button onClick={handleMergeInfo} style={{
                background:"#fff", border:"1px solid #B4B2A9", borderRadius:8,
                padding:"7px 16px", fontSize:13, fontWeight:500, cursor:"pointer", color:"#2C2C2A"
              }}>🗂️ Merge Order</button>
              <button onClick={()=>setFiles([])} style={{
                background:"none", border:"1px solid #D3D1C7", borderRadius:8,
                padding:"7px 12px", fontSize:13, cursor:"pointer", color:"#888780"
              }}>Clear</button>
            </div>
          </div>

          <div style={{display:"flex", flexDirection:"column", gap:8}}>
            {files.map((entry, idx) => {
              const meta = TYPE_META[entry.ext] || TYPE_META.jpg;
              return (
                <div key={entry.id} style={{
                  background:"#fff", border:"0.5px solid #D3D1C7", borderRadius:10,
                  overflow:"hidden", transition:"box-shadow 0.15s",
                }}>
                  <div style={{display:"flex", alignItems:"center", gap:12, padding:"10px 14px"}}>
                    {/* Preview or icon */}
                    {entry.preview ? (
                      <img src={entry.preview} alt="" style={{width:44, height:44, objectFit:"cover", borderRadius:6, border:"0.5px solid #D3D1C7", flexShrink:0}} />
                    ) : (
                      <div style={{width:44, height:44, borderRadius:6, background:meta.bg, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, flexShrink:0}}>
                        {meta.icon}
                      </div>
                    )}

                    {/* File info */}
                    <div style={{flex:1, minWidth:0}}>
                      <div style={{display:"flex", alignItems:"center", gap:6, marginBottom:2}}>
                        <span style={{fontSize:11, fontWeight:600, padding:"1px 7px", borderRadius:99, background:meta.bg, color:meta.color}}>{meta.label}</span>
                        {entry.status==="done" && entry.analysis && (
                          <span style={{fontSize:13, fontWeight:500, color:"#2C2C2A", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap"}}>
                            {entry.analysis.smartName}
                          </span>
                        )}
                        {(entry.status==="idle"||entry.status==="analyzing") && (
                          <span style={{fontSize:13, color:"#888780", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap"}}>
                            {entry.file.name}
                          </span>
                        )}
                        {entry.status==="error" && (
                          <span style={{fontSize:12, color:"#A32D2D"}}>Analysis failed</span>
                        )}
                      </div>
                      <div style={{display:"flex", alignItems:"center", gap:8}}>
                        <span style={{fontSize:11, color:"#B4B2A9"}}>{fmtSize(entry.file.size)}</span>
                        {entry.status==="done" && entry.analysis && (
                          <>
                            <span style={{fontSize:11, color:"#B4B2A9"}}>·</span>
                            <span style={{fontSize:11, color:"#185FA5"}}>{entry.analysis.subject}</span>
                            {entry.analysis.topics?.slice(0,2).map(t=>(
                              <span key={t} style={{fontSize:11, background:"#E6F1FB", color:"#185FA5", padding:"1px 6px", borderRadius:99}}>{t}</span>
                            ))}
                          </>
                        )}
                        {entry.status==="analyzing" && (
                          <span style={{fontSize:11, color:"#BA7517", fontStyle:"italic"}}>⏳ Analyzing...</span>
                        )}
                      </div>
                      {entry.status==="done" && entry.analysis?.summary && (
                        <p style={{margin:"4px 0 0", fontSize:12, color:"#5F5E5A", lineHeight:1.5}}>{entry.analysis.summary}</p>
                      )}
                    </div>

                    {/* Actions */}
                    <div style={{display:"flex", flexDirection:"column", gap:3, flexShrink:0}}>
                      <button onClick={()=>moveUp(idx)} disabled={idx===0} style={{background:"none",border:"0.5px solid #D3D1C7",borderRadius:5,width:26,height:22,cursor:"pointer",fontSize:12,color:"#888780",opacity:idx===0?0.3:1}}>↑</button>
                      <button onClick={()=>moveDown(idx)} disabled={idx===files.length-1} style={{background:"none",border:"0.5px solid #D3D1C7",borderRadius:5,width:26,height:22,cursor:"pointer",fontSize:12,color:"#888780",opacity:idx===files.length-1?0.3:1}}>↓</button>
                    </div>
                    {entry.status==="idle" && (
                      <button onClick={()=>analyzeFile(entry.id)} style={{
                        background:"none", border:"0.5px solid #B5D4F4", borderRadius:7,
                        padding:"4px 10px", fontSize:12, color:"#185FA5", cursor:"pointer", flexShrink:0
                      }}>✨ Analyze</button>
                    )}
                    <button onClick={()=>removeFile(entry.id)} style={{
                      background:"none",border:"none",cursor:"pointer",color:"#B4B2A9",fontSize:18,padding:"0 2px",lineHeight:1,flexShrink:0
                    }}>×</button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Merge button */}
          <div style={{marginTop:"1.25rem", display:"flex", justifyContent:"center"}}>
            <button onClick={handleMergeInfo} style={{
              background:"#2C2C2A", color:"#fff", border:"none", borderRadius:10,
              padding:"11px 32px", fontSize:15, fontWeight:600, cursor:"pointer",
              display:"flex", alignItems:"center", gap:8
            }}>
              🗂️ Generate Merge Command ({files.length} files)
            </button>
          </div>
        </>
      )}

      {/* Status / output */}
      {mergeStatus && (
        <div style={{
          marginTop:"1.25rem", borderRadius:10, padding:"14px 16px",
          background: mergeStatus.type==="info"?"#E6F1FB": mergeStatus.type==="warn"?"#FAEEDA":"#FCEBEB",
          color: mergeStatus.type==="info"?"#185FA5": mergeStatus.type==="warn"?"#854F0B":"#A32D2D",
          fontSize:13, lineHeight:1.7, whiteSpace:"pre-wrap", fontFamily:"monospace"
        }}>
          {mergeStatus.msg}
        </div>
      )}

      {/* Empty state */}
      {files.length===0 && (
        <div style={{textAlign:"center", padding:"2rem 0", color:"#B4B2A9"}}>
          <div style={{fontSize:40, marginBottom:12}}>📂</div>
          <p style={{fontSize:14, margin:0}}>No files yet — upload your notes above</p>
        </div>
      )}

      {/* Footer tip */}
      <div style={{marginTop:"2rem", padding:"12px 16px", background:"#F1EFE8", borderRadius:10, fontSize:12, color:"#5F5E5A"}}>
        💡 <strong>How it works:</strong> Upload → click "Analyze All with Mistral" to get smart names & summaries → reorder with ↑↓ → click Merge to get the command for <code>merge_to_pdf.py</code>
      </div>
    </div>
  );
}
