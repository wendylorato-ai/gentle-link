import {NextResponse} from "next/server";
export const runtime="nodejs";
export async function GET(){
  const base=(process.env.NEXT_PUBLIC_SUPABASE_URL||"").trim().replace(/\/+$/,"");
  const key=process.env.SUPABASE_SECRET_KEY||"";
  let host=null;try{host=base?new URL(base).hostname:null;}catch{}\n  const checks={supabaseUrlConfigured:!!base,supabaseUrlHost:host,supabaseSecretConfigured:!!key,adminCodeConfigured:!!process.env.GENTLE_LINK_ADMIN_CODE};
  if(!base||!key)return NextResponse.json({ok:false,checks,supabase:{reachable:false,error:"Missing server environment variable."}},{status:503});
  try{
    const r=await fetch(base+"/rest/v1/site_settings?select=id&limit=1",{headers:{apikey:key},cache:"no-store"});
    const body=await r.text();
    return NextResponse.json({ok:r.ok,checks,supabase:{reachable:true,status:r.status,error:r.ok?null:body.slice(0,500)}},{status:r.ok?200:502});
  }catch(e){
    return NextResponse.json({ok:false,checks,supabase:{reachable:false,error:e?.cause?.code||e?.message||"Network request failed."}},{status:502});
  }
}
