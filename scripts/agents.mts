import {execFileSync} from "node:child_process"
import {mkdtempSync,writeFileSync,rmSync,statfsSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {agents,type AgentKind} from "../packages/shared/agents"
import {builds} from "../packages/drivers/src/builds"
import assert from "node:assert/strict"

const requested = process.argv[2]
assert(!requested || Object.hasOwn(agents,requested))
for(const kind of Object.keys(agents) as AgentKind[]){
 if(requested ? requested!==kind : !agents[kind].enabled) continue
 const dir=mkdtempSync(join(tmpdir(),"ik-agent-"))
 const id="ikatest"+crypto.randomUUID().replaceAll("-","")
 const checkSpace=()=>{const disk=statfsSync(dir);assert(disk.bavail*disk.bsize>6*1024**3,"Less than 6 GiB available")}
 const docker=(...args:string[])=>execFileSync("docker",args,{cwd:dir,env:{...process.env,DOCKER_DEFAULT_PLATFORM:"linux/amd64"},stdio:["ignore","pipe","inherit"],encoding:"utf8",timeout:900000}).trim()
 const compose=(...args:string[])=>docker("compose","-p",id,...args)
 const inside=(command:string)=>compose("exec","-T",kind,"sh","-ec",command)
 const {compose:project,dockerfile,commands}=builds[kind]
 writeFileSync(join(dir,"compose.yaml"),JSON.stringify({...project,services:{[kind]:{...Object.values(project.services)[0],image:id}}}))
 writeFileSync(join(dir,"Dockerfile"),dockerfile)
 let built=false
 try{
 checkSpace()
 console.log("Building",kind)
 compose("build");built=true;checkSpace()
 compose("up","-d","--no-build")
 console.log(inside(commands.health))
 inside('test "$(id -u)" = 1000; test ! -e /var/run/docker.sock; test ! -e /home/boxd; test ! -e /root/.ssh; ! env | grep BOXD; touch /home/agent/keep /workspace/keep; tmux new -ds probe; tmux setenv -t probe PROBE saved')
 for(let i=0;i<2;i++){
 inside(`(sleep 2; tmux detach-client -s probe) & TERM=xterm timeout 12 script -qec "tmux attach -t probe" /dev/null`)
 assert.equal(inside("tmux showenv -t probe PROBE"),"PROBE=saved")
 }
 compose("restart")
 inside("test -f /home/agent/keep; test -f /workspace/keep")
 checkSpace()
 compose("up","-d","--build","--force-recreate")
 inside("test -f /home/agent/keep; test -f /workspace/keep; "+commands.health)
 console.log(kind,"passed")
 } finally {
 compose("down","-v","--timeout","3")
 if(built) docker("image","rm",id)
 assert.equal(docker("volume","ls","-q","--filter","label=com.docker.compose.project="+id),"")
 rmSync(dir,{recursive:true})
 }
}
