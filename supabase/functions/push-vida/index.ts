// Chamadas exclusivas do cron. A RPC consome um bilhete aleatório antes de liberar destinos.
import { importPKCS8, SignJWT } from "npm:jose@5.10.0";
const project = "suiri-vida-em-equilibrio-f5ab5";
const oauth = "https://oauth2.googleapis.com/token";
const endpoint = "https://fcm.googleapis.com/v1/projects/" + project + "/messages:send";
type Target = {token:string; vinculo:string; tipo:string; ate:string};
let cached: {value:string; until:number} | undefined;

async function call(method:string, body:object) {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const response = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/suiri_push_" + method, {
    method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify(body),signal:AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("rpc");
  return response;
}
async function rpc(method:string, body:object) {
  const response = await call(method,body);
  return method === "lote" ? await response.json() as Target[] : [];
}
async function credentials():Promise<string> {
  const value=await (await call("config",{})).json();
  return value || Deno.env.get("SUIRI_FCM_SERVICE_ACCOUNT") || "";
}
async function access(config:string) {
  if (cached && cached.until>Date.now()) return cached.value;
  const sa=JSON.parse(config);
  if(sa.type!=="service_account" || sa.project_id!==project ||
      !sa.client_email?.endsWith("@"+project+".iam.gserviceaccount.com")) throw new Error("config");
  const key=await importPKCS8(sa.private_key,"RS256");
  const jwt=await new SignJWT({scope:"https://www.googleapis.com/auth/firebase.messaging"})
    .setProtectedHeader({alg:"RS256",typ:"JWT"}).setIssuedAt().setExpirationTime("10m")
    .setIssuer(sa.client_email).setAudience(oauth).sign(key);
  const response=await fetch(oauth,{method:"POST",body:new URLSearchParams({
    grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:jwt
  }),signal:AbortSignal.timeout(8000)});
  if(!response.ok) throw new Error("oauth");
  const result=await response.json();
  if(!result.access_token) throw new Error("oauth");
  cached={value:result.access_token,until:Date.now()+3000000};
  return cached.value;
}
async function send(row:Target, bearer:string) {
  const response=await fetch(endpoint,{method:"POST",
    headers:{Authorization:"Bearer "+bearer,"Content-Type":"application/json"},
    body:JSON.stringify({message:{token:row.token,data:{binding:row.vinculo,tipo:row.tipo},
      android:{priority:"high",ttl:"900s",collapse_key:"vida"}}}),signal:AbortSignal.timeout(7000)});
  const result=await response.json();
  const invalid=response.status===404 && result.error?.details?.some((e:{errorCode?:string})=>e.errorCode==="UNREGISTERED");
  if(!response.ok&&!invalid) {
    if(response.status===401) cached=undefined;
    throw new Error("fcm");
  }
  await rpc("retorno",{p_vinculo:row.vinculo,p_ate:row.ate,p_invalido:!!invalid});
}
Deno.serve(async req=>{
  const ticket=req.headers.get("X-Suiri-Job");
  if(req.method!=="POST"||!ticket||!/^[0-9a-f-]{36}$/.test(ticket)) return new Response(null,{status:403});
  let rows:Target[];
  try { rows=await rpc("lote",{p_chamada:ticket}); }
  catch {return new Response(null,{status:403});}
  if(!rows.length)return new Response(null,{status:204});
  const config=await credentials().catch(()=>"");
  if(!config)return new Response("Envio pendente de configuração",{status:503});
  try {
    const bearer=await access(config);
    const results=await Promise.allSettled(rows.map(r=>send(r,bearer)));
    const failed=results.filter(r=>r.status==="rejected").length;
    return Response.json({total:rows.length,failed},{status:failed?502:200});
  } catch {return new Response("Falha na autorização FCM",{status:502});}
});
