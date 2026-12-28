import {z} from "zod"
import { agents, type AgentKind } from "../../../packages/shared/agents"
import type { Host } from "@innkeep/db"
import { wholeMachine } from "../../../packages/shared/catalog"

export const agentKind = z.enum(Object.keys(agents) as AgentKind[]).refine(k=>agents[k].enabled)
const invalid = () => { throw new Error("Invalid public key") }

export async function publicKey(line:string) {
  const match = /^([\w@.-]+) +([A-Za-z0-9+/]+={0,2})(?: +[ -~]*)?$/.exec(line)
  if(!match || line.length>1800) return invalid()
  const data = atob(match[2]!)
  if(btoa(data)!==match[2]) return invalid()
  const bytes = Uint8Array.from(data, c=>c.charCodeAt(0))
  let pos=0
  const field=()=>{
    const length=new DataView(bytes.buffer).getUint32(pos)
    pos+=4
    if(!length || pos+length>data.length) return invalid()
    const start=pos
    pos+=length
    return data.slice(start,pos)
  }
  const type=field()
  if(type!==match[1]) return invalid()
  if(type==="ssh-ed25519" || type==="sk-ssh-ed25519@openssh.com"){
    if(field().length!==32) return invalid()
    if(type.startsWith("sk-") && !/^ssh:[ -~]*$/.test(field())) return invalid()
  }else if(type==="ecdsa-sha2-nistp256"){
    if(field()!=="nistp256") return invalid()
    const point=field()
    if(point.length!==65 || point.charCodeAt(0)!==4) return invalid()
    await crypto.subtle.importKey("raw",bytes.slice(pos-65,pos),{name:"ECDSA",namedCurve:"P-256"},false,["verify"])
  }else if(type==="ssh-rsa"){
    const integer=()=>{
      const value=field()
      if(value.charCodeAt(0)>=128 || (value[0]==="\0" && !(value.charCodeAt(1)>=128)) || !(value.charCodeAt(value.length-1)&1)) return invalid()
      return value.replace(/^\0/,"")
    }
    const exponent=integer(), modulus=integer()
    if(exponent.length>4 || exponent==="\x01" || modulus.length<384 || (modulus.length===384 && modulus.charCodeAt(0)<128)) return invalid()
  }else return invalid()
  if(pos!==data.length) return invalid()
  const hash=await crypto.subtle.digest("SHA-256",bytes)
  return {line:type+" "+btoa(data), fingerprint:"SHA256:"+btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/=+$/,"")}
}

export const agentInput=z.strictObject({
  machine:z.string(), revision:z.uuid(),action:z.literal("agent"),agent:agentKind,
  op:z.enum(["install","start","stop","restart","update","remove","finish","keys"]),
  confirm:z.string().optional(),add:z.string().optional(),remove:z.string().optional(),
})
export async function reserveAgent(h:Host,input:z.infer<typeof agentInput>){
  const {agent,op,confirm,add,remove}=input
  if(h.memory || !h.remote || h.name!==input.machine || h.revision!==input.revision) return false
  if(h.job && !(h.job.failed && (h.job.action==="resize" ||
    (h.job.agent===agent && op==="remove" && h.job.op!=="keys")))) return false
  const list=h.agents??=[]
  const current=list.find(a=>a.kind===agent)
  if(op==="install"){
    if(current || h.services.some(s=>wholeMachine.includes(s.kind))) return false
    list.push({kind:agent,version:agents[agent].version,phase:"Starting",configured:false})
  }else if(!current) return false
  else if(op==="keys"){
    const access=h.access??={keys:[]}
    if(add && !remove){
      const key=await publicKey(add).catch(()=>null)
      if(!key || access.keys.length>=10 || access.keys.some(k=>k.line===key.line)) return false
      access.keys.push(key)
    }else if(remove && !add && access.keys.some(k=>k.fingerprint===remove)){
      access.keys=access.keys.filter(k=>k.fingerprint!==remove)
    }else return false
  }else if(op==="remove"){
    if(confirm!==agent) return false
  }else if(op==="start" ? current.phase!=="Stopped" : current.phase!=="Running") return false
  h.job={action:"agent",agent,op}
  h.revision=crypto.randomUUID()
  return true
}
