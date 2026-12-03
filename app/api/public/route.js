import {NextResponse} from "next/server";
export const runtime="nodejs";

export async function GET(){
  const base=(process.env.NEXT_PUBLIC_SUPABASE_URL||"").trim().replace(/\/+$/,"");
  const key=process.env.SUPABASE_SECRET_KEY||"";
  if(!base||!key)return NextResponse.json({error:"Public content service is not configured."},{status:503});
  try{
    const headers={apikey:key,Authorization:"Bearer "+key};
    const [settingsRes,linksRes]=await Promise.all([
      fetch(base+"/rest/v1/site_settings?select=display_name,bio,profile_image_url,background_type,background_url&id=eq.1&limit=1",{headers,cache:"no-store"}),
      fetch(base+"/rest/v1/links?select=id,title,destination_url,thumbnail_url,section,sort_order,is_active&is_active=eq.true&order=sort_order.asc",{headers,cache:"no-store"})
    ]);
    if(!settingsRes.ok||!linksRes.ok){
      const [a,b]=await Promise.all([settingsRes.text(),linksRes.text()]);
      return NextResponse.json({error:"Could not load public content from the database.",details:{settings:a.slice(0,400),links:b.slice(0,400)}},{status:502});
    }
    const [settings,links]=await Promise.all([settingsRes.json(),linksRes.json()]);
    return NextResponse.json({settings:settings[0]||null,links:Array.isArray(links)?links:[]},{headers:{"Cache-Control":"no-store"}});
  }catch(e){
    return NextResponse.json({error:"Database connection failed.",details:e?.cause?.code||e?.message||"Network request failed."},{status:502});
  }
}
