import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const server = `http://127.0.0.1:${process.env.PORT ?? 8787}`

export default defineConfig({
  plugins: [react()],
  // 页面样式用了 CSS 嵌套做作用域隔离，构建时展开成普通选择器以兼容旧浏览器
  build: { cssTarget: ['chrome100', 'safari15', 'firefox100'] },
  server: {
    port: 5173,
    strictPort: true,
    // 接口、OAuth 跳转、上传文件和本机模拟服务都转给后端
    proxy: Object.fromEntries(['/api', '/auth', '/exchange', '/uploads', '/mock'].map((p) => [p, { target: server, changeOrigin: false }])),
  },
})
