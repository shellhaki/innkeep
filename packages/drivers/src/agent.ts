import {Boxd} from "@boxd-sh/sdk/web"
import { agents, type AgentKind } from "../../shared/agents"
import type {Access} from "../../shared/agent-state"
import { builds } from "./builds"
import {setup, launcher, sshConfig, sshUnit, ttyUnit, firewall, isolationUnit} from "./agent-scripts"
import {serviceDriver} from "./service"

export function agentDriver(apiKey:string, host:string, id:string, kind:AgentKind) {
  if(!Object.hasOwn(builds,kind) || !agents[kind].enabled) throw new Error("Unknown agent")
  const {machines}=new Boxd({apiKey})
  const owned=()=>serviceDriver(apiKey,host).owned(id)
  const dir="/home/boxd/ika-"+kind
  const project="ika-"+kind
  const {dockerfile,commands,compose}=builds[kind]
  const {runtime}=agents[kind]
  const run=async(command:string)=>{
    const result=await machines.exec(id,{command:"set -e\n"+command})
    if(!result.success) throw new Error("Not ready")
    return result.stdout.trim()
  }
  const upload=(name:string,value:string)=>machines.files.upload(id,dir+"/"+name,value)
  async function route(create=false){
    const list=()=>machines.proxies.list(id)
    let routes=await list()
    if(create && !routes.some(r=>r.name==="ik-terminal")){
      await machines.proxies.create(id,"ik-terminal",7681,{auth:"on"})
      routes=await list()
    }
    const proxy=routes.find(r=>r.name==="ik-terminal")
    if(!proxy || proxy.isDefault || proxy.port!==7681 || proxy.machineId!==id ||
      !/^ik-terminal\.[a-z0-9.-]+\.boxd\.sh$/.test(proxy.domain) ||
      routes.some(r=>r.port===7681 && (!r.auth || r.authSetting!=="on")) ||
      (await machines.ports.list(id)).some(p=>p.machinePort===7681)) throw new Error("Unsafe terminal")
    return "https://"+proxy.domain
  }
  return {
    async socket(action:"start"|"onboard"|"shell",session:number){
      await owned()
      const url=new URL("/ws",await route())
      for(const value of [kind,action,String(session)]) url.searchParams.append("arg",value)
      const response=await fetch(url,{redirect:"manual",headers:{Upgrade:"websocket","Sec-WebSocket-Protocol":"tty", Authorization:"Bearer "+apiKey}})
      if(!response.webSocket || response.headers.get("Sec-WebSocket-Protocol")!=="tty") throw new Error("Unavailable")
      return response.webSocket
    },
    async launch(revision:string){
      await owned()
      await route(true)
      if(!/^[a-f0-9-]{36}$/.test(revision)) throw new Error("Invalid revision")
      await run(`mkdir -p ${dir}/build`)
      const service={...Object.values(compose.services)[0],runtime,container_name:project,
        build:{context:"./build",dockerfile:"Dockerfile"}}
      const files:Record<string,string>={"build/Dockerfile":dockerfile,
        "compose.yaml":JSON.stringify({...compose,name:project,services:{[kind]:service}}),
        launcher,setup,"ik-ttyd.service":ttyUnit,"filter.nft":firewall,"ik-isolation.service":isolationUnit}
      for(const [name,value] of Object.entries(files)) await upload(name,value)
      await run(`cd ${dir}
(
  flock -n 9 || exit 0
  test ! -f done-${revision} || exit 0
  sudo install -d -m755 /etc/ik-agent
  sudo install -m644 launcher setup filter.nft ik-*.service /etc/ik-agent/
  echo 'Preparing terminal and isolation' > progress
  sudo bash /etc/ik-agent/setup ${runtime}
  echo 'Building ${project}' >> progress
  docker compose --progress plain build >> progress 2>&1
  echo 'Starting container' >> progress
  docker compose up -d --no-build --force-recreate
  touch done-${revision}
  echo 'Container started' >> progress
) 9>lock </dev/null >/dev/null 2>&1 &`)
    },
    async logs(){
      if((await owned()).status!=="running") return {state:"asleep"}
      return {state:"ready",text:await run(`tail -n 300 ${dir}/progress 2>/dev/null || true`)}
    },
    async health(revision?:string){
      await owned()
      if(revision && !/^[a-f0-9-]{36}$/.test(revision)) throw new Error("Invalid revision")
      await run(`cd ${dir}
${revision?"test -f done-"+revision:""}
systemctl is-active --quiet ik-ttyd
docker exec ${project} tmux -V
docker exec ${project} ${commands.health}`)
    },
    async control(op:"start"|"stop"|"restart"|"remove"){
      await owned()
      if(op==="remove"){
        await run(`if test -d ${dir}; then
  cd ${dir}
  exec 8>lock; flock -n 8
  if test -s compose.yaml; then docker compose down -v; fi
  cd /
  rm -rf ${dir}
fi`)
      }else await run(`cd ${dir} && docker compose ${op}`)
    },
    async keys(access:Access){
      await owned()
      const keys=access.keys.map(({line})=>{
        if(!/^[\w@.-]+ [A-Za-z0-9+/]+=*$/.test(line)) throw new Error("Invalid key")
        return 'restrict,pty,command="/usr/local/bin/ik-agent" '+line+"\n"
      }).join("")
      if(!keys){
        await run("sudo systemctl disable --now ik-sshd.service\nsudo rm -f /etc/ik-agent/authorized_keys")
        if((await machines.ports.list(id)).some(p=>p.machinePort===2222)) await machines.ports.unexpose(id,2222)
        return
      }
      await upload("keys",keys)
      await upload("sshd_config",sshConfig)
      await upload("ik-sshd.service",sshUnit)
      const fingerprint=await run(`cd ${dir}
test -x /usr/sbin/sshd || sudo apt-get install -y openssh-server >/dev/null
sudo install -m644 sshd_config /etc/ik-agent/
sudo install -m644 ik-sshd.service /etc/systemd/system/
sudo test -s /etc/ik-agent/host || sudo ssh-keygen -q -t ed25519 -N '' -f /etc/ik-agent/host
sudo install -m644 keys /etc/ik-agent/next
sudo mv /etc/ik-agent/next /etc/ik-agent/authorized_keys
sudo systemctl daemon-reload
sudo systemctl reenable ik-sshd.service
sudo systemctl restart ik-sshd.service
sudo ssh-keygen -lf /etc/ik-agent/host.pub | awk '{print $2}'`)
      if(!/^SHA256:[\w+/]{43}$/.test(fingerprint)) throw new Error("Invalid host")
      const port=await machines.ports.expose(id,2222,{protocol:"tcp"})
      if(port.machineId!==id || !/^[a-z0-9.-]+\.boxd\.sh$/.test(port.dns)) throw new Error("Invalid port")
      return {fingerprint,dns:port.dns,port:port.publicPort}
    }
  }
}
