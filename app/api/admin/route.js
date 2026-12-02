import {NextResponse} from "next/server";
import {createHmac,timingSafeEqual,randomUUID} from "node:crypto";

export const runtime="nodejs";
const base=(process.env.NEXT_PUBLIC_SUPABASE_URL||"").trim().replace(/\/+$/,"");
const key=process.env.SUPABASE_SECRET_KEY;
const code=process.env.GENTLE_LINK_ADMIN_CODE;
const cookie="gentle_link_admin";
const bucket="gentle-link-media";

function token(){
  return code&&key?createHmac("sha256",code+":"+key).update("gentle-link-admin").digest("hex"):"";
}
function auth(req){
  const a=req.cookies.get(cookie)?.value||"",b=token();
  return !!b&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
}
const out=(v,s=200)=>NextResponse.json(v,{status:s});

async function db(path,opts={}){
  if(!base||!key)throw Error("Server setup is incomplete. Check the private Supabase settings in Vercel.");
  const r=await fetch(base+"/rest/v1/"+path,{
    ...opts,
    headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation",...(opts.headers||{})},
    cache:"no-store"
  });
  const t=await r.text();
  if(!r.ok)throw Error(t||"Database request failed.");
  return t?JSON.parse(t):[];
}

export async function GET(req){
  if(!auth(req))return out({error:"Admin sign-in required."},401);
  try{
    const [settings,links,events]=await Promise.all([
      db("site_settings?select=*&id=eq.1&limit=1"),
      db("links?select=*&order=sort_order.asc"),
      db("click_events?select=link_id,event_type,created_at&order=created_at.desc&limit=5000")
    ]);
    return out({settings:settings[0]||null,links,events});
  }catch(e){return out({error:e.message},500);}
}

export async function POST(req){
  let b;
  try{b=await req.json();}catch{return out({error:"Invalid request."},400);}
  if(b.action==="login"){
    if(!token())return out({error:"Admin setup is incomplete. Check the private environment settings in Vercel."},503);
    const a=String(b.code||""),v=String(code);
    if(a.length!==v.length||!timingSafeEqual(Buffer.from(a),Buffer.from(v)))return out({error:"Incorrect access code."},401);
    const r=out({ok:true});
    r.cookies.set(cookie,token(),{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:28800});
    return r;
  }
  if(!auth(req))return out({error:"Admin session expired. Sign in again."},401);

  try{
    if(b.action==="settings"){
      const s=b.settings||{};
      const record={
        id:1,
        display_name:String(s.display_name||"Gentle link").slice(0,80),
        bio:String(s.bio||"").slice(0,500),
        profile_image_url:s.profile_image_url||"",
        background_type:["starfield","video","youtube","image"].includes(s.background_type)?s.background_type:"starfield",
        background_url:s.background_url||""
      };
      let rows=await db("site_settings?id=eq.1",{method:"PATCH",body:JSON.stringify(record)});
      if(!rows.length)rows=await db("site_settings",{method:"POST",body:JSON.stringify(record)});
      return out({settings:rows[0]||record});
    }

    if(b.action==="create_upload"){
      const name=String(b.name||"upload").replace(/[^a-zA-Z0-9._-]/g,"-").slice(-80);
      const mime=String(b.contentType||"");
      const size=Number(b.size||0);
      if(!name||!((mime.startsWith("image/"))||(mime.startsWith("video/"))))return out({error:"Choose a valid image or video file."},400);
      if(!Number.isFinite(size)||size<=0||size>25*1024*1024)return out({error:"Files must be smaller than 25 MB. Please choose a shorter or smaller video."},413);
      const path="uploads/"+randomUUID()+"-"+name;
      const encodedPath=path.split("/").map(encodeURIComponent).join("/");
      const signed=await fetch(base+"/storage/v1/object/upload/sign/"+bucket+"/"+encodedPath,{
        method:"POST",
        headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
        body:JSON.stringify({})
      });
      const raw=await signed.text();
      let data={};
      try{data=raw?JSON.parse(raw):{};}catch{}
      if(!signed.ok)throw Error(data.message||data.error||raw||"Could not prepare secure upload.");
      const signedPath=data.signedURL||data.signedUrl||data.url||"";
      let uploadToken=data.token||"";
      if(!uploadToken&&signedPath){try{uploadToken=new URL(signedPath,base).searchParams.get("token")||"";}catch{}}
      if(!uploadToken)throw Error("Storage did not return a signed upload token.");
      const uploadUrl=base+"/storage/v1/object/upload/sign/"+bucket+"/"+encodedPath+"?token="+encodeURIComponent(uploadToken);
      const publicUrl=base+"/storage/v1/object/public/"+bucket+"/"+encodedPath;
      return out({uploadUrl,publicUrl,path,token:uploadToken});
    }

    if(["create_link","update_link"].includes(b.action)){
      const x=b.link||{};
      const record={
        title:String(x.title||"").trim().slice(0,120),
        destination_url:String(x.destination_url||"").trim(),
        thumbnail_url:x.thumbnail_url||null,
        section:x.section==="shop"?"shop":"links",
        sort_order:Number.isFinite(Number(x.sort_order))?Number(x.sort_order):0,
        is_active:x.is_active!==false
      };
      if(!record.title||!/^https?:\/\//i.test(record.destination_url))return out({error:"Enter a title and a valid http(s) destination URL."},400);
      if(b.action==="update_link"&&!x.id)return out({error:"The link to update could not be identified. Refresh the dashboard and try again."},400);
      const path=b.action==="update_link"?"links?id=eq."+encodeURIComponent(x.id):"links";
      const rows=await db(path,{method:b.action==="update_link"?"PATCH":"POST",body:JSON.stringify(record)});
      if(b.action==="update_link"&&!rows.length)return out({error:"The link was not found, so no changes were saved."},404);
      return out({link:rows[0]||null});
    }
    return out({error:"Unknown admin action."},400);
  }catch(e){return out({error:e.message||"The request failed."},500);}
}

export async function DELETE(req){
  if(!auth(req))return out({error:"Admin sign-in required."},401);
  try{
    const {id}=await req.json();
    if(!id)return out({error:"Missing link ID."},400);
    const rows=await db("links?id=eq."+encodeURIComponent(id),{method:"DELETE"});
    return out({ok:true,deleted:rows.length});
  }catch(e){return out({error:e.message},500);}
}
