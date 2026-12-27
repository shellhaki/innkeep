import { builds } from "./builds"

// Both transports end here. Generate literal case arms from reviewed catalog commands.
// The terminal and all tmux bindings live on the far side of docker exec.
export const launcher = `#!/bin/sh
set -eu
export PATH=/usr/bin:/bin
if [ -n "\${SSH_CONNECTION:-}" ]; then
  [ "$#" = 0 ] && [ -t 0 ] || exit 64
  set -- "\${SSH_ORIGINAL_COMMAND:-}" start 1
fi
[ "$#" = 3 ] || exit 64
case "$3" in [1-6]) ;; *) exit 64;; esac
case "$1" in
${Object.entries(builds).map(([name,{commands}])=>`  ${name})
    container=ika-${name}
    case "$2" in
      start) cmd='${commands.start}' ;;
      onboard) cmd='${commands.onboard}' ;;
      shell) cmd=bash ;;
      *) exit 64 ;;
    esac ;;`).join("\n")}
  *) exit 64 ;;
esac
exec docker exec -it -u 1000:1000 -w /workspace -e TERM=xterm-256color -e COLORTERM=truecolor "$container" \\
  tmux -u start-server \\; set -g history-limit 20000 \\; set -g mouse on \\; set -g status off \\; \\
  set -sg escape-time 10 \\; set -s set-clipboard on \\; set -s extended-keys on \\; set -g default-terminal tmux-256color \\; \\
  set -ga terminal-features ",xterm-256color:RGB" \\; \\
  new-session -A -s "$2-$3" "$cmd; exec bash"
`

export const sshConfig = `Port 2222
HostKey /etc/ik-agent/host
PidFile /run/ik-sshd.pid
AuthorizedKeysFile /etc/ik-agent/authorized_keys
AllowUsers agent
AuthenticationMethods publickey
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
PermitUserRC no
PermitUserEnvironment no
DisableForwarding yes
PermitTunnel no
ForceCommand /usr/local/bin/ik-agent
`

// Boxd starts Docker after multi-user.target. A unit wanted by that target that also waits for Docker
// is a loop, and systemd then skips it at boot. Docker starts these units instead.
export const sshUnit = `[Unit]
After=docker.service
[Service]
ExecStartPre=/usr/bin/install -d -m 0755 /run/sshd
ExecStart=/usr/sbin/sshd -D -f /etc/ik-agent/sshd_config
KillMode=control-group
Restart=on-failure
[Install]
WantedBy=docker.service
`

export const ttyUnit = `[Unit]
After=docker.service ik-isolation.service
Requires=ik-isolation.service
[Service]
User=agent
Group=docker
ExecStart=/usr/local/bin/ik-ttyd -W -a -p 7681 /usr/local/bin/ik-agent
Restart=always
StandardOutput=null
StandardError=null
[Install]
WantedBy=docker.service
`

// Load before Docker restores containers. Drop bridged peer traffic as well as routed
// access to the host, metadata and other Docker subnets. Leave public DNS available.
export const firewall = `table bridge ik_agent
flush table bridge ik_agent
table bridge ik_agent {
 chain peers {
  type filter hook forward priority -200; policy accept;
  meta ibrname "docker0" drop
 }
}
table inet ik_agent
flush table inet ik_agent
table inet ik_agent {
 chain host {
  type filter hook input priority -200; policy accept;
  iifname "docker0" drop
  iifname "br-*" tcp dport { 7681, 2222 } drop
 }
 chain routed {
  type filter hook forward priority -200; policy accept;
  iifname "docker0" oifname "br-*" drop
  iifname "docker0" ip daddr 169.254.0.0/16 drop
  iifname "docker0" ip6 daddr { fe80::/10, fc00::/7 } drop
 }
}
`

export const isolationUnit = `[Unit]
Before=docker.service
After=nftables.service
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/sbin/nft -f /etc/ik-agent/filter.nft
[Install]
RequiredBy=docker.service
`

export const setup = `#!/bin/bash
set -euo pipefail
cd /etc/ik-agent
if ! command -v nft || ! command -v zstd; then
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y nftables zstd
fi
if [ "$1" = runsc ] && ! test -e runsc-20261226.0; then
  curl -fsSL https://storage.googleapis.com/gvisor/releases/release/20261226.0/x86_64/gvisor.tar.zstd -o gvisor.tar.zstd
  echo 'e6dac9fa577727c787cdbc8bfa720e186acd1e2a3f5c7772bacff555d5b92c1ebda102de45f68f252341e80b04f6086ae5a8ec2a8d5da84763628f833738850c  gvisor.tar.zstd' | sha512sum -c -
  tar --zstd -xf gvisor.tar.zstd -C /usr/local/bin
  rm gvisor.tar.zstd
  touch runsc-20261226.0
fi
# By default gVisor keeps its scratch file inside the container's own files. A machine that restarts
# without a clean stop leaves it there, and the container then never starts again.
if [ "$1" = runsc ] && ! grep -q overlay2 /etc/docker/daemon.json; then
  install -d -m700 /var/lib/ik-gvisor
  /usr/local/bin/runsc install -- --overlay2=root:dir=/var/lib/ik-gvisor
  systemctl reload docker
fi
if ! echo '8a217c968aba172e0dbf3f34447218dc015bc4d5e59bf51db2f2cd12b7be4f55  /usr/local/bin/ik-ttyd' | sha256sum -c -; then
  curl -fsSL https://github.com/tsl0922/ttyd/releases/download/1.7.7/ttyd.x86_64 -o ttyd
  echo '8a217c968aba172e0dbf3f34447218dc015bc4d5e59bf51db2f2cd12b7be4f55  ttyd' | sha256sum -c -
  install -m755 ttyd /usr/local/bin/ik-ttyd
fi
if ! id agent >/dev/null 2>&1; then useradd -M -d /var/empty -s /bin/sh -p '*' -G docker agent; fi
install -d -m755 /var/empty
install -m755 launcher /usr/local/bin/ik-agent
install -m644 ik-*.service /etc/systemd/system/
systemctl daemon-reload
systemctl reenable ik-isolation.service ik-ttyd.service
systemctl start ik-isolation.service ik-ttyd.service
`
