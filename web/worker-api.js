// SiapUjian API — Cloudflare Worker + D1
const J=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store'}});
const err=(m,s=400)=>J({error:m},s);
const uid=()=>crypto.randomUUID();
const now=()=>Date.now();
function code(n=6){const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';const a=new Uint8Array(n);crypto.getRandomValues(a);for(const x of a)s+=c[x%c.length];return s}
async function hash(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);const b=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},k,256);return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function auth(req,env){const t=(req.headers.get('authorization')||'').replace('Bearer ','');if(!t)return null;const r=await env.DB.prepare('SELECT s.token,t.* FROM sessions s JOIN teachers t ON t.id=s.teacher_id WHERE s.token=? AND s.exp>?').bind(t,now()).first();return r||null}
const parse=(s,d)=>{try{return JSON.parse(s)}catch{return d}};
function norm(s){return String(s||'').toLowerCase().trim().replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g,' ').replace(/[.,;:]$/,'')}
function essayScore(ans,guide,weight){if(!guide)return null;const a=norm(ans);if(!a)return 0;for(const g of String(guide).split('|')){const gg=norm(g);if(a===gg)return weight;const na=parseFloat(a.replace(',','.')),ng=parseFloat(gg.replace(',','.'));if(!isNaN(na)&&!isNaN(ng)&&Math.abs(na-ng)<1e-9)return weight}return 0}
async function examQuestions(env,examId){const r=await env.DB.prepare('SELECT q.* FROM exam_questions eq JOIN questions q ON q.id=eq.question_id WHERE eq.exam_id=? ORDER BY eq.ord').bind(examId).all();return r.results}
function shuffled(arr,seedStr){const a=[...arr];let seed=0;for(const c of seedStr)seed=(seed*31+c.charCodeAt(0))>>>0;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
async function grade(env,p){const qs=await examQuestions(env,p.exam_id);const ans=parse(p.answers,{});const manual=parse(p.manual,{});let pg=0,es=0,totW=0,pending=false;
 for(const q of qs){totW+=q.weight;const a=ans[q.id];
  if(q.type==='pg'){if(a!==undefined&&+a===parseFloat(q.answer_key))pg+=q.weight}
  else{const s=essayScore(a,q.guide,q.weight);if(s===null){if(manual[q.id]!==undefined)es+=Math.min(q.weight,Math.max(0,+manual[q.id]||0));else pending=true}else es+=s}}
 const total=totW?Math.round((pg+es)/totW*1000)/10:0;return{pg,es,total,pending,totW}}
async function ranking(env,examId){const r=await env.DB.prepare("SELECT p.id,p.score_total,s.name FROM participants p JOIN students s ON s.id=p.student_id WHERE p.exam_id=? AND p.status='submitted' ORDER BY p.score_total DESC,p.submitted ASC").bind(examId).all();return r.results.map((x,i)=>({rank:i+1,name:x.name,score:x.score_total,id:x.id}))}

export async function handleApi(req,env,url){
 const path=url.pathname;const m=req.method;
 let body={};if(m!=='GET'){try{body=await req.json()}catch{}}
 // --- auth guru ---
 if(path==='/api/register'&&m==='POST'){
  const{name,school,email,password}=body;if(!name||!school||!email||!password||password.length<8)return err('Data belum lengkap atau kata sandi kurang dari 8 karakter.');
  const em=String(email).toLowerCase().trim();
  if(await env.DB.prepare('SELECT id FROM teachers WHERE email=?').bind(em).first())return err('Email sudah terdaftar. Silakan masuk.');
  const salt=uid();let tc;do{tc='GURU-'+code(6)}while(await env.DB.prepare('SELECT id FROM teachers WHERE teacher_code=?').bind(tc).first());
  const id=uid();await env.DB.prepare('INSERT INTO teachers(id,name,school,email,pass_hash,salt,teacher_code,created) VALUES(?,?,?,?,?,?,?,?)').bind(id,name,school,em,await hash(password,salt),salt,tc,now()).run();
  const token=uid()+uid();await env.DB.prepare('INSERT INTO sessions(token,teacher_id,exp) VALUES(?,?,?)').bind(token,id,now()+30*864e5).run();
  return J({token,teacher:{id,name,school,email:em,teacher_code:tc}})}
 if(path==='/api/login'&&m==='POST'){
  const em=String(body.email||'').toLowerCase().trim();const t=await env.DB.prepare('SELECT * FROM teachers WHERE email=?').bind(em).first();
  if(!t||await hash(body.password||'',t.salt)!==t.pass_hash)return err('Email atau kata sandi tidak sesuai.',401);
  const token=uid()+uid();await env.DB.prepare('INSERT INTO sessions(token,teacher_id,exp) VALUES(?,?,?)').bind(token,t.id,now()+30*864e5).run();
  return J({token,teacher:{id:t.id,name:t.name,school:t.school,email:t.email,teacher_code:t.teacher_code}})}
 // --- siswa ---
 if(path==='/api/student/enter'&&m==='POST'){
  const t=await env.DB.prepare('SELECT * FROM teachers WHERE teacher_code=?').bind(String(body.teacher_code||'').trim().toUpperCase()).first();
  if(!t)return err('Kode Guru tidak ditemukan.',404);
  const p=await env.DB.prepare('SELECT p.*,s.name student_name,s.nis,c.name class_name,e.title,e.subject,e.duration,e.open_at,e.close_at,e.manual_open,e.show_score,e.shuffle_q,e.shuffle_o,e.teacher_id FROM participants p JOIN students s ON s.id=p.student_id JOIN classes c ON c.id=s.class_id JOIN exams e ON e.id=p.exam_id WHERE p.code=? AND e.teacher_id=?').bind(String(body.code||'').trim().toUpperCase(),t.id).first();
  if(!p)return err('Kode Ujian Pribadi tidak sesuai.',404);
  if(p.status==='submitted')return err('Anda telah mengumpulkan jawaban untuk ujian ini. Kode tidak dapat digunakan lagi.',409);
  const n=now();if(p.manual_open===0)return err('Ujian belum dibuka oleh guru.',403);
  if(p.open_at&&n<p.open_at)return err('Ujian belum dibuka. Silakan kembali pada jadwal yang telah ditentukan.',403);
  if(p.close_at&&n>p.close_at)return err('Ujian telah ditutup.',403);
  return J({participant_id:p.id,student:p.student_name,nis:p.nis,class_name:p.class_name,school:t.school,teacher:t.name,exam:{id:p.exam_id,title:p.title,subject:p.subject,duration:p.duration,show_score:!!p.show_score},started:p.started,status:p.status})}
 if(path==='/api/student/start'&&m==='POST'){
  const p=await env.DB.prepare('SELECT p.*,e.duration,e.shuffle_q,e.shuffle_o FROM participants p JOIN exams e ON e.id=p.exam_id WHERE p.id=?').bind(body.participant_id).first();
  if(!p)return err('Peserta tidak ditemukan.',404);if(p.status==='submitted')return err('Jawaban sudah dikumpulkan.',409);
  let started=p.started;if(!started){started=now();await env.DB.prepare("UPDATE participants SET started=?,status='doing' WHERE id=?").bind(started,p.id).run()}
  let qs=await examQuestions(env,p.exam_id);
  let order=parse(p.qorder,null);
  if(!order){order=qs.map(q=>q.id);if(p.shuffle_q)order=shuffled(order,p.id);await env.DB.prepare('UPDATE participants SET qorder=? WHERE id=?').bind(JSON.stringify(order),p.id).run()}
  const byId=Object.fromEntries(qs.map(q=>[q.id,q]));
  const out=order.map(id=>byId[id]).filter(Boolean).map(q=>{let opts=parse(q.options,[]);let idx=opts.map((_,i)=>i);if(p.shuffle_o&&q.type==='pg')idx=shuffled(idx,p.id+q.id);
   return{id:q.id,type:q.type,text:q.text,image:q.image||'',weight:q.weight,options:idx.map(i=>({i,text:opts[i]}))}});
  return J({questions:out,answers:parse(p.answers,{}),flags:parse(p.flags,[]),violations:p.violations,started,duration:p.duration})}
 if(path==='/api/student/save'&&m==='POST'){
  const p=await env.DB.prepare('SELECT * FROM participants WHERE id=?').bind(body.participant_id).first();
  if(!p||p.status==='submitted')return err('Tidak dapat menyimpan.',409);
  await env.DB.prepare('UPDATE participants SET answers=?,flags=?,violations=? WHERE id=?').bind(JSON.stringify(body.answers||{}),JSON.stringify(body.flags||[]),Math.max(p.violations,body.violations||0),p.id).run();
  return J({ok:true,saved:now()})}
 if(path==='/api/student/submit'&&m==='POST'){
  const p=await env.DB.prepare('SELECT p.*,e.show_score FROM participants p JOIN exams e ON e.id=p.exam_id WHERE p.id=?').bind(body.participant_id).first();
  if(!p)return err('Peserta tidak ditemukan.',404);if(p.status==='submitted')return err('Jawaban sudah dikumpulkan.',409);
  p.answers=JSON.stringify(body.answers||parse(p.answers,{}));p.violations=Math.max(p.violations,body.violations||0);
  const g=await grade(env,p);
  await env.DB.prepare("UPDATE participants SET answers=?,violations=?,status='submitted',submitted=?,score_pg=?,score_essay=?,score_total=? WHERE id=?").bind(p.answers,p.violations,now(),g.pg,g.es,g.total,p.id).run();
  let rank=null,board=null;if(p.show_score){board=await ranking(env,p.exam_id);const me=board.find(x=>x.id===p.id);rank=me?me.rank:null;board=board.slice(0,10).map(({rank,name,score})=>({rank,name,score}))}
  return J({ok:true,show_score:!!p.show_score,score:p.show_score?g.total:null,pending_essay:g.pending,rank,board})}
 // --- guru (auth) ---
 const me=await auth(req,env);if(!me)return err('Sesi berakhir. Silakan masuk kembali.',401);
 if(path==='/api/me')return J({teacher:{id:me.id,name:me.name,school:me.school,email:me.email,teacher_code:me.teacher_code}});
 if(path==='/api/logout'&&m==='POST'){await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(me.token).run();return J({ok:true})}
 if(path==='/api/settings'&&m==='POST'){
  if(body.school)await env.DB.prepare('UPDATE teachers SET school=? WHERE id=?').bind(body.school,me.id).run();
  if(body.name)await env.DB.prepare('UPDATE teachers SET name=? WHERE id=?').bind(body.name,me.id).run();
  if(body.teacher_code){const tc=String(body.teacher_code).trim().toUpperCase();if(tc.length<4)return err('Kode Guru minimal 4 karakter.');
   if(await env.DB.prepare('SELECT id FROM teachers WHERE teacher_code=? AND id<>?').bind(tc,me.id).first())return err('Kode Guru sudah dipakai guru lain.');
   await env.DB.prepare('UPDATE teachers SET teacher_code=? WHERE id=?').bind(tc,me.id).run()}
  if(body.random_code){let tc;do{tc='GURU-'+code(6)}while(await env.DB.prepare('SELECT id FROM teachers WHERE teacher_code=?').bind(tc).first());
   await env.DB.prepare('UPDATE teachers SET teacher_code=? WHERE id=?').bind(tc,me.id).run()}
  if(body.new_password){if(!body.current_password||await hash(body.current_password,me.salt)!==me.pass_hash)return err('Kata sandi saat ini tidak sesuai.');
   if(body.new_password.length<8)return err('Kata sandi baru minimal 8 karakter.');
   await env.DB.prepare('UPDATE teachers SET pass_hash=? WHERE id=?').bind(await hash(body.new_password,me.salt),me.id).run()}
  const t=await env.DB.prepare('SELECT id,name,school,email,teacher_code FROM teachers WHERE id=?').bind(me.id).first();return J({teacher:t})}
 if(path==='/api/dashboard'){
  const q=async(sql)=> (await env.DB.prepare(sql).bind(me.id).first()).n;
  return J({classes:await q('SELECT COUNT(*) n FROM classes WHERE teacher_id=?'),students:await q('SELECT COUNT(*) n FROM students WHERE teacher_id=?'),
   questions:await q('SELECT COUNT(*) n FROM questions WHERE teacher_id=?'),exams:await q('SELECT COUNT(*) n FROM exams WHERE teacher_id=?'),
   recent:(await env.DB.prepare('SELECT e.*,c.name class_name,(SELECT COUNT(*) FROM participants p WHERE p.exam_id=e.id AND p.status=\'submitted\') done,(SELECT COUNT(*) FROM participants p WHERE p.exam_id=e.id) total FROM exams e LEFT JOIN classes c ON c.id=e.class_id WHERE e.teacher_id=? ORDER BY e.created DESC LIMIT 5').bind(me.id).all()).results})}
 // kelas & siswa
 if(path==='/api/classes'&&m==='GET'){const r=await env.DB.prepare('SELECT c.*,(SELECT COUNT(*) FROM students s WHERE s.class_id=c.id) n FROM classes c WHERE c.teacher_id=? ORDER BY c.name').bind(me.id).all();return J({classes:r.results})}
 if(path==='/api/classes'&&m==='POST'){if(!body.name)return err('Nama kelas wajib diisi.');const id=uid();await env.DB.prepare('INSERT INTO classes(id,teacher_id,name) VALUES(?,?,?)').bind(id,me.id,body.name).run();return J({id})}
 if(path.startsWith('/api/classes/')&&m==='DELETE'){const id=path.split('/')[3];await env.DB.prepare('DELETE FROM students WHERE class_id=? AND teacher_id=?').bind(id,me.id).run();await env.DB.prepare('DELETE FROM classes WHERE id=? AND teacher_id=?').bind(id,me.id).run();return J({ok:true})}
 if(path==='/api/students'&&m==='GET'){const cid=url.searchParams.get('class_id');const r=await env.DB.prepare('SELECT * FROM students WHERE teacher_id=? AND class_id=? ORDER BY name').bind(me.id,cid).all();return J({students:r.results})}
 if(path==='/api/students'&&m==='POST'){ // {class_id, students:[{nis,name}]}
  const c=await env.DB.prepare('SELECT id FROM classes WHERE id=? AND teacher_id=?').bind(body.class_id,me.id).first();if(!c)return err('Kelas tidak ditemukan.',404);
  let n=0;for(const s of body.students||[]){if(!s.name)continue;await env.DB.prepare('INSERT INTO students(id,teacher_id,class_id,nis,name) VALUES(?,?,?,?,?)').bind(uid(),me.id,body.class_id,s.nis||'',s.name).run();n++}
  return J({added:n})}
 if(path.startsWith('/api/students/')&&m==='DELETE'){await env.DB.prepare('DELETE FROM students WHERE id=? AND teacher_id=?').bind(path.split('/')[3],me.id).run();return J({ok:true})}
 // bank soal
 if(path==='/api/questions'&&m==='GET'){const r=await env.DB.prepare('SELECT * FROM questions WHERE teacher_id=? ORDER BY subject,created').bind(me.id).all();
  return J({questions:r.results.map(q=>({...q,options:parse(q.options,[])}))})}
 if(path==='/api/questions'&&m==='POST'){let n=0;const ids=[];
  for(const q of body.questions||[]){if(!q.text)continue;const id=q.id&&await env.DB.prepare('SELECT id FROM questions WHERE id=? AND teacher_id=?').bind(q.id,me.id).first()?q.id:uid();
   await env.DB.prepare('INSERT OR REPLACE INTO questions(id,teacher_id,subject,type,text,options,answer_key,guide,weight,image,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id,me.id,q.subject||'Umum',q.type==='esai'?'esai':'pg',q.text,JSON.stringify(q.options||[]),String(q.answer_key??''),q.guide||'',+q.weight||1,(q.image||'').slice(0,900000),now()).run();n++;ids.push(id)}
  return J({saved:n,ids})}
 if(path==='/api/questions/delete'&&m==='POST'){for(const id of body.ids||[])await env.DB.prepare('DELETE FROM questions WHERE id=? AND teacher_id=?').bind(id,me.id).run();return J({ok:true})}
 // ujian
 if(path==='/api/exams'&&m==='GET'){const r=await env.DB.prepare('SELECT e.*,c.name class_name,(SELECT COUNT(*) FROM exam_questions eq WHERE eq.exam_id=e.id) qn,(SELECT COUNT(*) FROM participants p WHERE p.exam_id=e.id AND p.status=\'submitted\') done,(SELECT COUNT(*) FROM participants p WHERE p.exam_id=e.id) total FROM exams e LEFT JOIN classes c ON c.id=e.class_id WHERE e.teacher_id=? ORDER BY e.created DESC').bind(me.id).all();return J({exams:r.results})}
 if(path==='/api/exams'&&m==='POST'){
  if(!body.title||!body.class_id||!(body.question_ids||[]).length)return err('Judul, kelas, dan soal wajib diisi.');
  const c=await env.DB.prepare('SELECT id FROM classes WHERE id=? AND teacher_id=?').bind(body.class_id,me.id).first();if(!c)return err('Kelas tidak ditemukan.',404);
  const id=uid();await env.DB.prepare('INSERT INTO exams(id,teacher_id,title,subject,class_id,duration,open_at,close_at,manual_open,show_score,shuffle_q,shuffle_o,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
   .bind(id,me.id,body.title,body.subject||'Umum',body.class_id,+body.duration||60,body.open_at||null,body.close_at||null,body.manual_open===false?0:1,body.show_score?1:0,body.shuffle_q===false?0:1,body.shuffle_o===false?0:1,now()).run();
  let ord=0;for(const qid of body.question_ids){const q=await env.DB.prepare('SELECT id FROM questions WHERE id=? AND teacher_id=?').bind(qid,me.id).first();if(q)await env.DB.prepare('INSERT INTO exam_questions(exam_id,question_id,ord) VALUES(?,?,?)').bind(id,qid,ord++).run()}
  const studs=(await env.DB.prepare('SELECT * FROM students WHERE class_id=? AND teacher_id=? ORDER BY name').bind(body.class_id,me.id).all()).results;
  const parts=[];for(const s of studs){let cd;do{cd=code(8)}while(await env.DB.prepare('SELECT id FROM participants WHERE code=?').bind(cd).first());
   const pid=uid();await env.DB.prepare("INSERT INTO participants(id,exam_id,student_id,code,status,answers,flags,violations,manual) VALUES(?,?,?,?,'ready','{}','[]',0,'{}')").bind(pid,id,s.id,cd).run();
   parts.push({id:pid,name:s.name,nis:s.nis,code:cd})}
  return J({exam_id:id,participants:parts})}
 const exMatch=path.match(/^\/api\/exams\/([\w-]+)(\/(results|toggle|reset))?$/);
 if(exMatch){
  const e=await env.DB.prepare('SELECT * FROM exams WHERE id=? AND teacher_id=?').bind(exMatch[1],me.id).first();if(!e)return err('Ujian tidak ditemukan.',404);
  if(m==='DELETE'){await env.DB.prepare('DELETE FROM participants WHERE exam_id=?').bind(e.id).run();await env.DB.prepare('DELETE FROM exam_questions WHERE exam_id=?').bind(e.id).run();await env.DB.prepare('DELETE FROM exams WHERE id=?').bind(e.id).run();return J({ok:true})}
  if(exMatch[3]==='toggle'&&m==='POST'){await env.DB.prepare('UPDATE exams SET manual_open=? WHERE id=?').bind(e.manual_open?0:1,e.id).run();return J({manual_open:e.manual_open?0:1})}
  if(exMatch[3]==='reset'&&m==='POST'){const p=await env.DB.prepare('SELECT id FROM participants WHERE id=? AND exam_id=?').bind(body.participant_id,e.id).first();if(!p)return err('Peserta tidak ditemukan.',404);
   await env.DB.prepare("UPDATE participants SET status='ready',started=NULL,submitted=NULL,answers='{}',flags='[]',violations=0,manual='{}',qorder=NULL,score_pg=NULL,score_essay=NULL,score_total=NULL WHERE id=?").bind(p.id).run();return J({ok:true})}
  if(exMatch[3]==='results'){
   if(m==='POST'){ // nilai esai manual {participant_id, manual:{qid:score}}
    const p=await env.DB.prepare('SELECT * FROM participants WHERE id=? AND exam_id=?').bind(body.participant_id,e.id).first();if(!p)return err('Peserta tidak ditemukan.',404);
    p.manual=JSON.stringify(body.manual||{});const g=await grade(env,p);
    await env.DB.prepare('UPDATE participants SET manual=?,score_pg=?,score_essay=?,score_total=? WHERE id=?').bind(p.manual,g.pg,g.es,g.total,p.id).run();return J({ok:true,total:g.total})}
   const qs=await examQuestions(env,e.id);
   const parts=(await env.DB.prepare('SELECT p.*,s.name,s.nis FROM participants p JOIN students s ON s.id=p.student_id WHERE p.exam_id=? ORDER BY s.name').bind(e.id).all()).results;
   const board=await ranking(env,e.id);const rankOf=Object.fromEntries(board.map(b=>[b.id,b.rank]));
   return J({exam:e,questions:qs.map(q=>({...q,options:parse(q.options,[])})),
    participants:parts.map(p=>({id:p.id,name:p.name,nis:p.nis,code:p.code,status:p.status,violations:p.violations,score_pg:p.score_pg,score_essay:p.score_essay,score_total:p.score_total,rank:rankOf[p.id]||null,answers:parse(p.answers,{}),manual:parse(p.manual,{})}))})}}
 return err('Tidak ditemukan.',404);
}
