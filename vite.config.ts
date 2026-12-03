import { defineConfig, type Plugin } from 'vite'

const FORBIDDEN = 'deprecated_do_not_ship'

/** 硬性规则 2：废弃素材目录禁止被引用或打包，一旦有模块解析到该目录就让构建失败 */
function forbidDeprecatedAssets(): Plugin {
  return {
    name: 'forbid-deprecated-assets',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      if (resolved && resolved.id.includes(FORBIDDEN)) {
        this.error(`禁止引用 assets/${FORBIDDEN}/ 下的文件（来自 ${importer ?? '入口'}）`)
      }
      return null
    },
  }
}

export default defineConfig({
  plugins: [forbidDeprecatedAssets()],
  publicDir: 'public',
  server: {
    // 开发服务器也不提供废弃目录
    fs: { deny: ['.env', '.env.*', `**/${FORBIDDEN}/**`] },
    // WebSocket 转发到联机服务（server/index.ts）
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } },
  },
  build: {
    assetsInlineLimit: 0,
    target: 'es2022',
  },
})
