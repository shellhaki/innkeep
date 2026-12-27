import { z } from "zod"
import { catalog } from "../../../packages/shared/catalog"

export const serviceKind = z.enum(Object.keys(catalog) as (keyof typeof catalog)[])
