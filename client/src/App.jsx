import { Activity, AlertTriangle, CalendarDays, Camera, CheckCircle2, ChevronRight, Download, LogOut, Pill, Plus, Search, ShieldCheck, Trash2, X, ScanLine } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useState, useRef } from 'react';
import Tesseract from 'tesseract.js';

const API=import.meta.env.VITE_API_URL||'http://localhost:5000/api';
const today=new Date();const dateText=d=>new Date(d).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
const statusOf=d=>{const n=Math.ceil((new Date(d).setHours(0,0,0,0)-new Date().setHours(0,0,0,0))/86400000);return n<0?'Expired':n<=30?'Expiring Soon':'Safe'};



const MONTHS = {
  JAN: 1, JANUARY: 1, FEB: 2, FEBRUARY: 2,
  MAR: 3, MARCH: 3, APR: 4, APRIL: 4,
  MAY: 5, JUN: 6, JUNE: 6, JUL: 7, JULY: 7,
  AUG: 8, AUGUST: 8, SEP: 9, SEPT: 9,
  OCT: 10, OCTOBER: 10, NOV: 11, NOVEMBER: 11,
  DEC: 12, DECEMBER: 12
};

function makeExpiryDate(month, year) {
  let y = Number(year);
  const m = Number(month);

  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || y < 2000 || y > 2099) return null;

  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();

  return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}


function findMedicineDates(ocrText) {
  const text = (ocrText || '').toUpperCase();

  const pattern =
    /\b(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:TEMBER)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)\.?\s*[-/.]?\s*(20\d{2}|\d{2})\b|\b(0?[1-9]|1[0-2])\s*[-/.]\s*(20\d{2}|\d{2})\b/g;

  const dates = [];
  let match;

  while ((match = pattern.exec(text)) !== null) {
    const month = match[1]
      ? MONTHS[match[1].slice(0, 3)]
      : Number(match[3]);

    const year = match[1] ? match[2] : match[4];
    const date = makeExpiryDate(month, year);

    if (!date) continue;

    dates.push({
      date,
      raw: match[0],
      type: 'Unknown',
      position: match.index
    });
  }

  const mfgLabels = [...text.matchAll(
    /\b(?:MFG|MFD|MANUFACTURED|MANUFACTURING)\s*\.?\s*(?:DATE)?\b/g
  )];

  const expLabels = [...text.matchAll(
    /\b(?:EXP|EXPIRY|EXPDATE|EXPIRYDATE|USE\s*BEFORE|BEST\s*BEFORE|BBE)\s*\.?\s*(?:DATE)?\b/g
  )];

  // If MFG and EXP labels appear before the dates,
  // assign dates in the same order as the labels.
  const labels = [
    ...mfgLabels.map(m => ({ position: m.index, type: 'MFG' })),
    ...expLabels.map(m => ({ position: m.index, type: 'EXP' }))
  ].sort((a, b) => a.position - b.position);

  if (
    labels.length === dates.length &&
    labels.every(label => label.position < dates[0]?.position)
  ) {
    dates.forEach((item, index) => {
      item.type = labels[index].type;
    });
  } else {
    dates.forEach(item => {
      const before = text.slice(
        Math.max(0, item.position - 65),
        item.position
      );

      const mfg = before.lastIndexOf('MFG');
      const mfd = before.lastIndexOf('MFD');
      const exp = Math.max(
        before.lastIndexOf('EXP'),
        before.lastIndexOf('USE BEFORE'),
        before.lastIndexOf('BEST BEFORE')
      );

      if (exp !== -1 && exp > Math.max(mfg, mfd)) {
        item.type = 'EXP';
      } else if (Math.max(mfg, mfd) !== -1) {
        item.type = 'MFG';
      }
    });
  }

  const mfgDate = dates.find(d => d.type === 'MFG');
  const expiryDates = dates.filter(d => d.type === 'EXP');

  return {
    mfg: mfgDate?.date || '',
    expiry: expiryDates.length === 1 ? expiryDates[0].date : '',
    expiryCandidates: expiryDates.map(({ date, raw }) => ({
      date,
      raw
    }))
  };
}


function findMedicineBatch(ocrText) {
  const text = (ocrText || '').toUpperCase();

  const patterns = [
    /\b(?:BATCH\s*(?:NO|NUMBER)?|LOT\s*NO|B\.?\s*NO)\s*[:#.-]?\s*([A-Z0-9/-]{3,20})\b/
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1];
  }

  return '';
}

function App(){
const ocrWorkerRef = useRef(null);
const [token,setToken]=useState(localStorage.getItem('cs_token')||'');const [user,setUser]=useState(localStorage.getItem('cs_user')||'');const [authMode,setAuthMode]=useState('login');
const [page,setPage]=useState('overview');
const [ocrText,setOcrText]=useState('');
const [ocrExpiry,setOcrExpiry]=useState('');
const [ocrBatch,setOcrBatch]=useState('');
const [ocrMfg,setOcrMfg]=useState('');
const [ocrFileName,setOcrFileName]=useState('');
const [ocrCandidates,setOcrCandidates]=useState([]);
const [ocrConfidence,setOcrConfidence]=useState(0);
  const [medicines,setMedicines]=useState([]);
  const [publicMedicine, setPublicMedicine] = useState(null);
const [publicLoading, setPublicLoading] = useState(false);
const [publicError, setPublicError] = useState('');

const publicId = new URLSearchParams(window.location.search).get('medicine');

useEffect(() => {
  if (!publicId) return;

  async function fetchPublicMedicine() {
    setPublicLoading(true);

    try {
      const response = await fetch(
        `${API}/medicines/public/${publicId}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Medicine not found');
      }

      setPublicMedicine(data.medicine);
    } catch (error) {
      setPublicError(error.message);
    } finally {
      setPublicLoading(false);
    }
  }

  fetchPublicMedicine();
}, [publicId]);
  const [query,setQuery]=useState('');const [filter,setFilter]=useState('All');const [modal,setModal]=useState(false);const [selected,setSelected]=useState(null);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const [form,setForm]=useState({
  name:'',
  batch:'',
  mfg:'',
  expiry:'',
  quantity:1,
  notes:''
});;const [auth,setAuth]=useState({name:'',email:'',password:''});
 const headers={'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})};
 async function request(path,opts={}){const r=await fetch(API+path,{...opts,headers:{...headers,...opts.headers}});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.message||'Something went wrong');return data;}
 async function load(){try{const d=await request('/medicines');setMedicines(d.medicines||[]);}catch(e){setError(e.message);}}
 useEffect(()=>{if(token)load();},[token]);
 async function authenticate(e){e.preventDefault();setError('');try{const d=await request(`/auth/${authMode}`,{method:'POST',body:JSON.stringify(auth)});setToken(d.token);setUser(d.user.name);localStorage.setItem('cs_token',d.token);localStorage.setItem('cs_user',d.user.name);}catch(e){setError(e.message);}}
 function logout(){localStorage.removeItem('cs_token');localStorage.removeItem('cs_user');setToken('');setUser('');setMedicines([]);}
 const stats=useMemo(()=>({total:medicines.length,expired:medicines.filter(m=>statusOf(m.expiry)==='Expired').length,soon:medicines.filter(m=>statusOf(m.expiry)==='Expiring Soon').length,safe:medicines.filter(m=>statusOf(m.expiry)==='Safe').length}),[medicines]);
 const shown=medicines.filter(m=>(filter==='All'||statusOf(m.expiry)===filter)&&`${m.name} ${m.batch||''}`.toLowerCase().includes(query.toLowerCase()));
 function openAdd(){
  setForm({
    name:'',
    batch:ocrBatch || '',
    mfg:ocrMfg || '',
    expiry:ocrExpiry || '',
    quantity:1,
    notes:''
  });
  setSelected(null);
  setModal(true);
}
 function openEdit(m){
  setForm({
    name:m.name,
    batch:m.batch || '',
    mfg:m.mfg ? m.mfg.slice(0,10) : '',
    expiry:m.expiry.slice(0,10),
    quantity:m.quantity || 1,
    notes:m.notes || ''
  });
  setSelected(m);
  setModal(true);
}
 async function saveMedicine(e){e.preventDefault();setBusy(true);setError('');try{await request(selected?`/medicines/${selected._id}`:'/medicines',{method:selected?'PUT':'POST',body:JSON.stringify(form)});setModal(false);await load();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function remove(id){if(!confirm('Delete this medicine record?'))return;try{await request(`/medicines/${id}`,{method:'DELETE'});setSelected(null);load();}catch(e){setError(e.message);}}
 
 async function resizeOCRImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      const maxWidth = 1600;
      const scale = Math.min(1, maxWidth / img.width);

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);

      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      URL.revokeObjectURL(url);

      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('Image resize failed'));
      }, 'image/jpeg', 0.85);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image could not load'));
    };

    img.src = url;
  });
}

async function scanImage(file) {
  if (!file) return;

  setBusy(true);
  setError('');
  setOcrFileName(file.name);
  setOcrText('');
  setOcrExpiry('');
  setOcrMfg('');
  setOcrBatch('');
  setOcrCandidates([]);
  setOcrConfidence(0);

  try {
    if (!ocrWorkerRef.current) {
      ocrWorkerRef.current = await Tesseract.createWorker('eng', 1, {
        logger: info => {
          if (info.status === 'recognizing text') {
            console.log(
              `OCR Progress: ${Math.round(info.progress * 100)}%`
            );
          }
        }
      });
    }

   const optimizedImage = await resizeOCRImage(file);
const { data } = await ocrWorkerRef.current.recognize(optimizedImage);

    const text = data.text || '';
    const confidence = Math.round(data.confidence || 0);

    setOcrText(text);
    setOcrConfidence(confidence);

    const result = findMedicineDates(text);
    console.log('RAW OCR TEXT:', JSON.stringify(text));
console.log(
  'DATE AREA:',
  text.slice(
    Math.max(0, text.indexOf('02') - 100),
    text.indexOf('02') + 150
  )
);
    const batch = findMedicineBatch(text);
setOcrBatch(batch);

    setOcrMfg(result.mfg);

    const candidates = result.expiryCandidates.map(item => ({
      date: item.date,
      raw: item.raw
    }));

    setOcrCandidates(candidates);

    // Automatically select only when exactly one EXP date is identified.
    if (candidates.length === 1) {
      setOcrExpiry(candidates[0].date);
      setError(
        'One possible expiry date detected. Verify it on the original package.'
      );
    } else if (candidates.length > 1) {
      setOcrExpiry('');
      setError('Multiple expiry dates detected. Please select the correct EXP date.');
    } else {
      setOcrExpiry('');
      setError('Expiry date not detected confidently. Please enter it manually.');
    }

  } catch (err) {
    console.error('OCR Error:', err);
    setError('Could not read image. Please upload a clearer medicine photo.');
  } finally {
    setBusy(false);
  }
}


 useEffect(()=>{if(!token)return;const exp=medicines.filter(m=>statusOf(m.expiry)==='Expiring Soon');if(exp.length&&'Notification'in window&&Notification.permission==='default')Notification.requestPermission();if('Notification'in window&&Notification.permission==='granted'){exp.forEach(m=>{const days=Math.ceil((new Date(m.expiry)-new Date())/86400000);if(days===30)new Notification(`${m.name} expires in 30 days`,{body:'Please verify the expiry date on the package.'});});}},[medicines,token]);
 if (publicId) {
  if (publicLoading) {
    return <div className="auth-wrap">Loading medicine details...</div>;
  }

  if (publicError) {
    return <div className="auth-wrap">
      <div className="auth-card">
        <h2>Medicine not found</h2>
        <p>{publicError}</p>
      </div>
    </div>;
  }

  if (publicMedicine) {
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <div className="brand-mark"><Pill /></div>
          <p className="eyebrow">CUTSTRIP MEDICINE DETAILS</p>
          <h1>{publicMedicine.name}</h1>

          <div className="detail-grid">
            <div>
              <small>Manufacturing Date</small>
              <b>{publicMedicine.mfg ? dateText(publicMedicine.mfg) : 'Not entered'}</b>
            </div>

            <div>
              <small>Expiry Date</small>
              <b>{dateText(publicMedicine.expiry)}</b>
            </div>

            <div>
              <small>Batch Number</small>
              <b>{publicMedicine.batch || 'Not entered'}</b>
            </div>

            <div>
              <small>Quantity</small>
              <b>{publicMedicine.quantity || 1}</b>
            </div>

            <div>
              <small>Status</small>
              <b>{statusOf(publicMedicine.expiry)}</b>
            </div>
          </div>

          <p className="tiny">
            Always verify the expiry date on the original medicine packaging.
          </p>
        </div>
      </div>
    );
  }
}
 if(!token)return <div className="auth-wrap"><div className="auth-card"><div className="brand-mark"><Pill/></div><p className="eyebrow">MEDICINE SAFETY, SIMPLIFIED</p><h1>Welcome to <span>CutStrip</span></h1><p className="muted">Keep track of every medicine strip before it expires.</p><form onSubmit={authenticate} className="auth-form">{authMode==='register'&&<label>Full name<input required value={auth.name} onChange={e=>setAuth({...auth,name:e.target.value})} placeholder="Your name"/></label>}<label>Email address<input type="email" required value={auth.email} onChange={e=>setAuth({...auth,email:e.target.value})} placeholder="you@example.com"/></label><label>Password<input type="password" minLength="6" required value={auth.password} onChange={e=>setAuth({...auth,password:e.target.value})} placeholder="At least 6 characters"/></label>{error&&<p className="error">{error}</p>}<button className="primary full" type="submit">{authMode==='login'?'Sign in':'Create account'}</button></form><p className="switch">{authMode==='login'?"New to CutStrip?":"Already have an account?"} <button onClick={()=>{setAuthMode(authMode==='login'?'register':'login');setError('')}}>{authMode==='login'?'Create account':'Sign in'}</button></p><p className="tiny">Your medicine records are private to your account.</p></div></div>;
 return <div className="app-shell"><aside className="sidebar"><div className="logo"><span className="logo-icon"><Pill size={21}/></span><b>CutStrip</b></div><div className="side-label">WORKSPACE</div><button className={`nav ${page==='overview'?'active':''}`} onClick={()=>setPage('overview')}><Activity size={18}/> Overview</button><button className="nav" onClick={()=>{setPage('overview');setFilter('All');setTimeout(()=>document.getElementById('inventory')?.scrollIntoView({behavior:'smooth'}),0)}}><Pill size={18}/> My medicines</button><button className={`nav ${page==='ocr'?'active':''}`} onClick={()=>setPage('ocr')}><ScanLine size={18}/> OCR Scanner</button><div className="side-bottom"><div className="profile"><div className="avatar">{(user||'U')[0].toUpperCase()}</div><div><b>{user}</b><small>Personal account</small></div><button className="icon-btn" onClick={logout} title="Sign out"><LogOut size={17}/></button></div></div></aside>
 <main className="main"><header className="topbar"><div><p className="eyebrow">YOUR HEALTH ORGANIZER</p><h2>Medicine overview</h2></div><div className="top-actions"><span className="date-chip"><CalendarDays size={16}/>{today.toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</span><button className="primary" onClick={openAdd}><Plus size={18}/> Add medicine</button></div></header>
 {error&&<div className="notice" onClick={()=>setError('')}>{error}<X size={15}/></div>}
 {page==='overview'&&<><section className="welcome"><div><span className="welcome-tag"><ShieldCheck size={14}/> STAY A STEP AHEAD</span><h1>Hello, {user.split(' ')[0]} 👋</h1><p>Here’s the latest status of your medicine cabinet.</p></div><div className="welcome-art"><div className="art-circle"><Pill size={54}/></div><span className="art-dot dot-one"></span><span className="art-dot dot-two"></span></div></section>
 <section className="stats-grid"><Stat icon={<Pill/>} label="Total medicines" value={stats.total} tone="blue" sub="In your inventory"/><Stat icon={<AlertTriangle/>} label="Expiring soon" value={stats.soon} tone="amber" sub="Within 30 days"/><Stat icon={<X/>} label="Expired" value={stats.expired} tone="red" sub="Needs attention"/><Stat icon={<CheckCircle2/>} label="Safe to use" value={stats.safe} tone="green" sub="More than 30 days"/></section>
 <section className="inventory" id="inventory"><div className="section-head"><div><h3>Medicine inventory</h3><p>Manage and monitor your saved medicine strips.</p></div><button className="outline" onClick={openAdd}><Plus size={16}/> Add new</button></div>
 <div className="toolbar"><div className="search"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search medicine or batch…"/></div><div className="filters">{['All','Safe','Expiring Soon','Expired'].map(x=><button key={x} className={filter===x?'selected':''} onClick={()=>setFilter(x)}>{x}</button>)}</div></div>
 <div className="table-wrap"><table><thead><tr><th>MEDICINE</th><th>BATCH NUMBER</th><th>EXPIRY DATE</th><th>QUANTITY</th><th>STATUS</th><th></th></tr></thead><tbody>{shown.map(m=><tr key={m._id} onClick={()=>setSelected(m)}><td><div className="med-cell"><span className="med-icon"><Pill size={18}/></span><b>{m.name}</b></div></td><td>{m.batch||'—'}</td><td>{dateText(m.expiry)}</td><td>{m.quantity||1}</td><td><Status value={statusOf(m.expiry)}/></td><td><button className="row-action" onClick={e=>{e.stopPropagation();openEdit(m)}}>Edit <ChevronRight size={15}/></button></td></tr>)}</tbody></table>{shown.length===0&&<div className="empty"><div className="empty-icon"><Pill/></div><b>No medicines found</b><p>{medicines.length?'Try another search or filter.':'Add your first medicine to start tracking expiry dates.'}</p>{!medicines.length&&<button className="primary" onClick={openAdd}><Plus size={17}/> Add medicine</button>}</div>}</div></section>
 <footer> <span>© {today.getFullYear()} CutStrip</span><span><ShieldCheck size={14}/> Medicine details stay under your account</span></footer></>}
  {page==='ocr'&&<section className="ocr-page">
    <div className="ocr-heading"><div><p className="eyebrow">SMART TEXT RECOGNITION</p><h2>Medicine OCR Scanner</h2><p>Upload or capture a medicine-strip photo to read its printed text and look for an expiry date.</p></div></div>
    <div className="ocr-card">
      <div className="ocr-upload-icon"><Camera size={28}/></div>
      <h3>Upload medicine strip photo</h3>
      <p>For best results, use a clear, well-lit close-up where the EXP text and date are readable.</p>
     <div className="ocr-upload-options">

  {/* Gallery Upload */}
  <label className="ocr-file-button">
    <Camera size={17} />
    Choose from Gallery
    <input
      type="file"
      accept="image/*"
      onChange={e => {
        const file = e.target.files?.[0];
        if (file) scanImage(file);
        e.target.value = '';
      }}
    />
  </label>

  {/* Camera Capture */}
  <label className="ocr-file-button">
    <Camera size={17} />
    Open Camera
    <input
      type="file"
      accept="image/*"
      capture="environment"
      onChange={e => {
        const file = e.target.files?.[0];
        if (file) scanImage(file);
        e.target.value = '';
      }}
    />
  </label>

</div>
      {ocrFileName&&<p className="ocr-filename">Selected: {ocrFileName}</p>}
      {busy&&<p className="ocr-progress">Reading image… please wait.</p>}
      {error&&<p className="ocr-message">{error}</p>}
      {ocrText&&<div className="ocr-result"><h4>Recognized text</h4><pre>{ocrText}</pre></div>}

{ocrText && (
  <div className="ocr-result">
    <h4>Scan Quality</h4>
    <strong>{ocrConfidence}%</strong>
    <p>
      {ocrConfidence >= 80
        ? 'Clear scan. Please verify the detected dates.'
        : 'Scan quality is low. Please check the dates carefully.'}
    </p>
  </div>
)}

{ocrCandidates.length > 0 && (
  <div className="ocr-result">
    <h4>Select correct expiry date</h4>

    {ocrCandidates.map((candidate, index) => (
      <label key={index} style={{ display: 'block', margin: '10px 0' }}>
        <input
          type="radio"
          name="ocrExpiry"
          checked={ocrExpiry === candidate.date}
          onChange={() => setOcrExpiry(candidate.date)}
        />
        {' '}
        {dateText(candidate.date)}
        <small> ({candidate.raw})</small>
      </label>
    ))}
  </div>
)}
{ocrBatch && (
  <div className="ocr-date-result">
    <span>Detected Batch Number</span>
    <strong>{ocrBatch}</strong>
    <small>Please verify this number on the original packaging.</small>
  </div>
)}

{ocrExpiry && (
  <div className="ocr-date-result">
    <span>Possible expiry date</span>
    <strong>{dateText(ocrExpiry)}</strong>
    <small>Check this date against the original packaging before saving.</small>
    <button className="primary" onClick={()=>{setPage('overview');setTimeout(()=>openAdd(),0)}}>
      <Plus size={17}/> Add medicine with this date
    </button>
  </div>
)}
    </div>
    <p className="ocr-safety">
      <ShieldCheck size={16}/> OCR can misread printed text. It does not identify a medicine or confirm that it is safe to use. Always verify the expiry date on the original package.
    </p>
  </section>}
  </main>
 {modal&&<div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&setModal(false)}><div className="modal"><div className="modal-head"><div><p className="eyebrow">INVENTORY DETAILS</p><h3>{selected?'Edit medicine':'Add a medicine'}</h3></div><button className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><form onSubmit={saveMedicine} className="medicine-form"><label>Medicine name *<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Paracetamol 500mg"/></label><label>Batch number<input value={form.batch} onChange={e=>setForm({...form,batch:e.target.value})} placeholder="Optional"/></label>
 <label>Manufacturing date (MFG)
  <input
    type="date"
    value={form.mfg}
    onChange={e=>setForm({...form,mfg:e.target.value})}
  />
</label>
<label>Expiry date *<input required type="date" value={form.expiry} onChange={e=>setForm({...form,expiry:e.target.value})}/></label><label>Quantity<input type="number" min="1" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></label><label className="wide">Notes<textarea rows="3" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Optional notes"/></label><div className="modal-actions wide">{selected&&<button type="button" className="danger-btn" onClick={()=>remove(selected._id)}><Trash2 size={16}/> Delete</button>}<button type="button" className="outline" onClick={()=>setModal(false)}>Cancel</button><button disabled={busy} className="primary" type="submit">{busy?'Please wait…':selected?'Save changes':'Save medicine'}</button></div></form></div></div>}
 {selected&&!modal&&<div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&setSelected(null)}><div className="modal detail-modal"><div className="modal-head"><div><p className="eyebrow">MEDICINE DETAILS</p><h3>{selected.name}</h3></div><button className="icon-btn" onClick={()=>setSelected(null)}><X/></button></div><Status value={statusOf(selected.expiry)}/>
 <div className="detail-grid">
  <div>
    <small>Manufacturing date</small>
    <b>{selected.mfg ? dateText(selected.mfg) : 'Not entered'}</b>
  </div>
  <div>
    <small>Expiry date</small>
    <b>{dateText(selected.expiry)}</b>
  </div>
  <div>
    <small>Batch number</small>
    <b>{selected.batch || 'Not entered'}</b>
  </div>
  <div>
    <small>Quantity</small>
    <b>{selected.quantity || 1}</b>
  </div>
  <div>
    <small>Days remaining</small>
    <b>{Math.ceil((new Date(selected.expiry)-new Date())/86400000)}</b>
  </div>
</div>
 <div className="qr-box"><QRCodeSVG
  value={`http://10.134.250.190:5173/?medicine=${selected._id}`}
  size={150}
/><small>CutStrip medicine QR code</small></div><div className="modal-actions"><button className="outline" onClick={()=>{const svg=document.querySelector('.qr-box svg');const blob=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='cutstrip-qr.svg';a.click()}}><Download size={16}/> Download QR</button><button className="primary" onClick={()=>openEdit(selected)}>Edit medicine</button></div></div></div>}
 </div>;
}
function Stat({icon,label,value,tone,sub}){return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-sub">{sub}</div></div>}
function Status({value}){return <span className={`status ${value==='Safe'?'safe':value==='Expired'?'expired':'soon'}`}><i/>{value}</span>}
export default App;


