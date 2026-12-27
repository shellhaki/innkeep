// The API tokens and both sides of the password change stay inside the machine.
// A retry after the POST must prove the saved password works before claiming success.
const umami = `const post = (path, body, token) => fetch("http://127.0.0.1:3000/api/"+path, {
  method:"POST", headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
  body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(4000)
})
const login = password => post("auth/login",{username:"admin",password})
const rejected = async r => r.status===401 && (await r.json()).error?.code==="incorrect-username-password"
`
export const initialize = `if ! test -f rotated; then
  for attempt in $(seq 1 90); do
    if sed -n 's/^ADMIN_PASSWORD=//p' .env | docker compose exec -T umami node --input-type=module -e '
${umami}
const password = (await import("node:fs")).readFileSync(0,"utf8").trim()
const first = await login("umami")
if(first.ok) {
  const {token} = await first.json()
  if(!(await post("me/password",{currentPassword:"umami",newPassword:password},token)).ok) process.exit(1)
}
if(!(await login(password)).ok || !await rejected(await login("umami"))) process.exit(1)
' >/dev/null 2>&1; then touch rotated; break; fi
    sleep 2
  done
  test -f rotated
fi`

export const probe = `test -f rotated && docker compose exec -T umami node --input-type=module -e '
${umami}
if (!await rejected(await login("umami"))) process.exit(1)
' >/dev/null 2>&1`
