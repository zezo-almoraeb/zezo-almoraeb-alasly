const { default: makeWASocket, useMultiFileAuthState } = require("@whiskeysockets/baileys");
const pino = require("pino");
const qrcode = require("qrcode-terminal");
const http = require("http");
http.createServer((req,res)=>res.end("زيزو المرعب الاصلي شغال")).listen(process.env.PORT||3000);
const warnings = {}, sessions = {};
let welcome = false;

async function handle(sock, msg) {
  if (!msg.message) return;
  const from = msg.key.remoteJid;
  const text = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || "";
  if (!text.startsWith(".")) return;
  const command = text.slice(1).trim();
  const args = command.split(/\s+/).slice(1).join(" ");
  const sender = msg.key.participant || from;
  const send = (t,m) => sock.sendMessage(from,{text:t,mentions:m});
  const ctx = msg.message.extendedTextMessage?.contextInfo;
  const target = ctx?.mentionedJid?.[0] || ctx?.participant;
  try {
    if (command === "تنصيب") {
      const number = sender.split("@")[0].replace(/[^0-9]/g,"");
      if (!number) return send("مش عارف أجيب رقمك، جرب من الجروب");
      if (sessions[number]) return send("انت متنصب قبل كده");
      await send("جاري التنصيب ليك يا @" + number + " ...", [sender]);
      startSession(number, async (code) => {
        await send("كود ربطك يا @" + number + ":\n*" + code + "*\nحطه في واتسابك: الأجهزة المرتبطة > ربط جهاز > الربط برقم الهاتف بدلًا من ذلك", [sender]);
      }, async () => {
        await send("تم تنصيبك يا @" + number + " ✅ اكتب .اوامر", [sender]);
      });
      return;
    }
    if (command === "اوامر") return send(`*Hello —— زيزو المرعب الاصلي*
.تنصيب
◈ الجروبات (مالك)
.زرف .فنش .بوم .طرد_الكل .نزلهم
.تدمير زيزو المرعب الاصلي
◈ أدوات الجروبات
.حاله .تصويت .ترحيب .منشن .مخفي .منشن-ادمن
.طرد .اضافة .ضبط-الوصف .ضبط-الصورة .خلفيه
.الرابط .تحديث-الرابط .رفع-مشرف .تنزيل-مشرف
.ايدي .جروب .طلبات .تثبيت .بروفايل
◈ الحماية والتحذيرات
.الاعدادات .حذر .الغاء_تحذير .تحذيرات .مسح_التحذيرات`);
    if (command.startsWith("بروفايل")) {
      const who = target || sender;
      let pic=null, bio="مفيش بايو";
      try { pic = await sock.profilePictureUrl(who,"image"); } catch {}
      try { bio = (await sock.fetchStatus(who))?.status || bio; } catch {}
      const caption = `👤 بروفايل\nالرقم: ${who.split("@")[0]}\nالبايو: ${bio}`;
      if (pic) return sock.sendMessage(from,{image:{url:pic},caption,mentions:[who]});
      return send(caption+"\nمفيش صورة بروفايل",[who]);
    }
    if (!from.endsWith("@g.us")) return send("الأوامر دي للجروبات بس، و.تنصيب شغالة هنا برضه");
    const metadata = await sock.groupMetadata(from);
    const participants = metadata.participants;
    const botNumber = sock.user.id.split(":")[0]+"@s.whatsapp.net";
    const isAdmin = participants.find(p=>p.id===sender)?.admin || msg.key.fromMe;
    if (command==="ايدي") return send(from);
    if (command==="الاعدادات") return send(`⚙️ إعدادات الحماية\nالترحيب: ${welcome?"شغال":"مقفول"}\nالتحذيرات: 3 = طرد`);
    if (command.startsWith("حاله")) return send(args || "رد على صورة/فيديو واكتب .حاله");
    if (command.startsWith("تصويت")) {
      const parts=args.split("|").map(x=>x.trim()).filter(Boolean);
      if (parts.length<3) return send("اكتب: .تصويت السؤال | اختيار1 | اختيار2");
      return sock.sendMessage(from,{poll:{name:parts[0],values:parts.slice(1),selectableCount:1}});
    }
    if (command.startsWith("جروب")) {
      const code=args.split("/").pop();
      if (!code) return send("اكتب: .جروب رابط الجروب");
      const info=await sock.groupGetInviteInfo(code);
      return send(`اسم الجروب: ${info.subject}\nالأعضاء: ${info.size}\nالوصف: ${info.desc||"مفيش"}`);
    }
    if (command==="منشن"||command==="مخفي") {
      const ids=participants.map(p=>p.id);
      return send(command==="مخفي"?(args||"👀"):ids.map(id=>"@"+id.split("@")[0]).join("\n"),ids);
    }
    if (command==="منشن-ادمن") {
      const a=participants.filter(p=>p.admin).map(p=>p.id);
      return send(a.map(id=>"@"+id.split("@")[0]).join("\n"),a);
    }
    if (!isAdmin) return send("الأمر ده للمشرفين بس");
    if (command==="ترحيب") { welcome=!welcome; return send("الترحيب: "+(welcome?"شغال":"مقفول")); }
    if (command==="طلبات") {
      const reqs=await sock.groupRequestParticipantsList(from);
      return send(reqs.length?reqs.map(r=>r.jid.split("@")[0]).join("\n"):"مفيش طلبات انضمام");
    }
    if (command==="تثبيت") {
      if (!ctx?.stanzaId) return send("رد على الرسالة واكتب .تثبيت");
      await sock.sendMessage(from,{pin:{type:1,time:86400,key:{remoteJid:from,id:ctx.stanzaId,participant:ctx.participant}}});
      return send("تم التثبيت");
    }
    if (["ضبط-الصورة","خلفيه"].includes(command)) return send("رد على صورة واكتب ."+command);
    if (command.startsWith("طرد")&&command!=="طرد_الكل") {
      if (!target) return send("اعمل منشن أو رد واكتب .طرد");
      await sock.groupParticipantsUpdate(from,[target],"remove");
      return send("تم الطرد");
    }
    if (command.startsWith("اضافة")||command.startsWith("إضافة")) {
      const n=command.replace(/[^0-9]/g,"");
      if (!n) return send("اكتب: .اضافة 2010xxxxxxxxx");
      await sock.groupParticipantsUpdate(from,[n+"@s.whatsapp.net"],"add");
      return send("تمت الإضافة");
    }
    if (["تدمير زيزو المرعب الاصلي","طرد_الكل","فنش","بوم","زرف"].includes(command)) {
      await send("بدأ التدمير...");
      for (const p of participants) {
        if (p.id===botNumber||p.id===sender) continue;
        try { await sock.groupParticipantsUpdate(from,[p.id],"remove"); } catch {}
        await new Promise(r=>setTimeout(r,1000));
      }
      return send("خلص التدمير");
    }
    if (command==="نزلهم") {
      for (const p of participants) {
        if (!p.admin||p.id===botNumber||p.id===sender) continue;
        try { await sock.groupParticipantsUpdate(from,[p.id],"demote"); } catch {}
      }
      return send("تم تنزيل المشرفين");
    }
    if (command==="الرابط") return send("https://chat.whatsapp.com/"+await sock.groupInviteCode(from));
    if (command==="تحديث-الرابط") { await sock.groupRevokeInvite(from); return send("https://chat.whatsapp.com/"+await sock.groupInviteCode(from)); }
    if (command==="رفع-مشرف"&&target) { await sock.groupParticipantsUpdate(from,[target],"promote"); return send("تم رفعه مشرف"); }
    if (command==="تنزيل-مشرف"&&target) { await sock.groupParticipantsUpdate(from,[target],"demote"); return send("تم تنزيله"); }
    if (command.startsWith("ضبط-الوصف")) { await sock.groupUpdateDescription(from,args); return send("تم تغيير الوصف"); }
    if (command==="حذر"&&target) {
      warnings[target]=(warnings[target]||0)+1;
      if (warnings[target]>=3) { await sock.groupParticipantsUpdate(from,[target],"remove"); delete warnings[target]; return send("اتطرد بعد 3 تحذيرات"); }
      return send("تحذير "+warnings[target]+"/3");
    }
    if (command==="تحذيرات"&&target) return send("تحذيراته: "+(warnings[target]||0));
    if (command==="الغاء_تحذير"&&target) { delete warnings[target]; return send("تم الإلغاء"); }
    if (command==="مسح_التحذيرات") { Object.keys(warnings).forEach(k=>delete warnings[k]); return send("تم المسح"); }
  } catch(e) { await send("حصلت مشكلة، جرب تاني"); }
}

async function startSession(number, onCode, onOpen) {
  const folder = number ? "sessions/"+number : "auth";
  const { state, saveCreds } = await useMultiFileAuthState(folder);
  const sock = makeWASocket({ auth: state, logger: pino({level:"silent"}) });
  if (number) sessions[number]=sock;
  sock.ev.on("creds.update", saveCreds);
  sock.ev.on("connection.update", async ({connection,qr}) => {
    if (qr && !number) qrcode.generate(qr,{small:true});
    if (connection==="open") { console.log("اشتغل: "+(number||"الأساسي")); if(onOpen) onOpen(); }
    if (connection==="close") { if(number) delete sessions[number]; startSession(number,onCode,onOpen); }
  });
  sock.ev.on("group-participants.update", async ({id,participants,action}) => {
    if (welcome && action==="add")
      for (const p of participants)
        await sock.sendMessage(id,{text:`أهلًا @${p.split("@")[0]} في الجروب`,mentions:[p]});
  });
  sock.ev.on("messages.upsert", async ({messages}) => handle(sock,messages[0]));
  if (number && !sock.authState.creds.registered) {
    await new Promise(r=>setTimeout(r,3000));
    try { const code=await sock.requestPairingCode(number); if(onCode) onCode(code); } catch(e){ console.log(e); }
  }
  return sock;
}
startSession(process.env.BOT_NUMBER || null, (code)=>console.log("كود ربط البوت الأساسي: "+code));
