// The export serves every workspace path from one page. public/_redirects does the same on Pages.
const paths = ["/machines/:path+", "/activity", "/settings"]

export default {
  devIndicators: false,
  ...(process.env.NODE_ENV === "development"
    ? { rewrites: async () => paths.map((source) => ({ source, destination: "/machines" })) }
    : { output: "export" }),
}
