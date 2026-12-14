import { withPayload } from "@payloadcms/next/withPayload"
import type { NextConfig } from "next"

const config: NextConfig = {
  trailingSlash: true,
  images: { unoptimized: true },
  experimental: {
    reactCompiler: false,
  },
}

export default withPayload(config)
