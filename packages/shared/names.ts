import { helpers } from "./catalog"

export function reserved(name: string) {
  return (
    helpers.includes(name) ||
    /^(new|localhost|localhost6|ip6-[a-z]+|docker|gateway|host|innkeep|boxd|host-gateway|dockerhost|gateway-docker-internal|host-docker-internal|ikapp\d+(-.*)?|[0-9]+|0x[0-9a-f]+|[0-9a-f]{12})$/.test(
      name,
    )
  )
}

/** Addresses that need no escaping in a shell file, JSON or TOML. Others get the app's default account. */
export const plainEmail = /^[a-z0-9][a-z0-9._+-]{0,63}@(?:[a-z0-9-]{1,63}\.){1,4}[a-z]{2,24}$/
